// 401 单飞 refresh 拦截器回归（2026-11-24 refresh-token 链批 Task 8）。
//
// 注入真 axios adapter（axios.defaults.adapter 换自定义函数）——不是 mock axios
// 模块：拦截器链、headers、rules-dispatch baseURL 覆写、重放（axios.request(config)）
// 全走真 axios。六用例：Task 6 react 五用例 + rules 前缀重放保 baseURL。
//   1. 401 → refresh 成功 → 原请求新 Authorization 重放一次，resolve 原响应
//   2. 401 → refresh 失败 → onUnauthorized，原请求 reject
//   3. 并发双 401 → tryRefresh 单飞只调 1 次，两请求都重放成功
//   4. /api/auth/refresh 自身 401 → 不重入，直接 onUnauthorized
//   5. 非 401 → 不触发 refresh
//   6. rules 前缀命中 401 → 重放请求的 baseURL 仍是 rules base（直连不被同源 base 冲掉）
import axios, { AxiosError } from "axios";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import { env } from "@/api/env";
import { installHttpClient } from "@/api/http-client";

interface FakeRoute {
  match: (url: string) => boolean;
  respond: (config: InternalAxiosRequestConfig & { _retry?: boolean }) => {
    status: number;
    data?: unknown;
  };
}

function installFakeAdapter(routes: FakeRoute[]) {
  // 调用时快照：mock.calls 存 config 引用，handler 事后置 _retry 会把原始条目
  // 「染色」成 retry=true——这里在 adapter 入口拷贝一份不可变记录（react 同款指纹）。
  const log: Array<{
    url: string;
    auth: string | null;
    retry: boolean;
    baseURL: string | null;
  }> = [];
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    log.push({
      url: config.url ?? "",
      auth: (config.headers?.get?.("Authorization") as string | null) ?? null,
      retry: Boolean((config as { _retry?: boolean })._retry),
      baseURL: config.baseURL ?? null,
    });
    const url = config.url ?? "";
    const route = routes.find((r) => r.match(url));
    const out = route ? route.respond(config) : { status: 404, data: {} as unknown };
    if (out.status >= 200 && out.status < 300) {
      return {
        data: out.data ?? {},
        status: out.status,
        statusText: "OK",
        headers: {},
        config,
      };
    }
    throw new AxiosError(
      `status ${out.status}`,
      String(out.status),
      config,
      {},
      {
        data: out.data ?? {},
        status: out.status,
        statusText: "",
        headers: {},
        config,
      },
    );
  });
  const original = axios.defaults.adapter;
  axios.defaults.adapter = adapter as unknown as AxiosAdapter;
  return {
    adapter,
    calls: () => log,
    restore: () => {
      axios.defaults.adapter = original;
    },
  };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

afterEach(() => {
  // 无全局 restore：每用例自 restore；interceptors 只装一次（eject 单例），
  // installHttpClient 重复调用只换回调。
});

describe("http-client 401 单飞 refresh 拦截器", () => {
  it("401 → refresh 成功 → 新 Authorization 重放一次，resolve 原响应", async () => {
    const fake = installFakeAdapter([
      {
        match: (u) => u.endsWith("/me"),
        respond: (cfg) =>
          cfg._retry
            ? { status: 200, data: { names: ["r1"] } }
            : { status: 401, data: {} },
      },
    ]);
    const onUnauthorized = vi.fn();
    installHttpClient(
      () => "old-token",
      onUnauthorized,
      vi.fn(async () => "new-token"),
    );

    const res = await axios.get("/api/me");
    expect(res.status).toBe(200);
    expect(res.data).toEqual({ names: ["r1"] });
    expect(onUnauthorized).not.toHaveBeenCalled();
    // 两次出站：原始 401 + 重放（新 token）
    const calls = fake.calls();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.retry).toBe(true);
    expect(calls[1]!.auth).toBe("Bearer new-token");
    fake.restore();
  });

  it("401 → refresh 失败 → onUnauthorized 调用，原请求 reject", async () => {
    installFakeAdapter([
      { match: (u) => u.endsWith("/me"), respond: () => ({ status: 401, data: {} }) },
    ]);
    const onUnauthorized = vi.fn();
    installHttpClient(
      () => "old-token",
      onUnauthorized,
      vi.fn(async () => null),
    );

    await expect(axios.get("/api/me")).rejects.toThrow();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("并发双 401 → tryRefresh 单飞只调 1 次，两请求都重放成功", async () => {
    const fake = installFakeAdapter([
      // endsWith 非 includes："/api/b" 也以 "/a" 开头（"/a"pi…），includes 会串路由
      {
        match: (u) => u.endsWith("/a"),
        respond: (cfg) =>
          cfg._retry ? { status: 200, data: { a: 1 } } : { status: 401, data: {} },
      },
      {
        match: (u) => u.endsWith("/b"),
        respond: (cfg) =>
          cfg._retry ? { status: 200, data: { b: 2 } } : { status: 401, data: {} },
      },
    ]);
    const tryRefresh = vi.fn(async () => {
      // 留一个 tick 的窗口，保证两个 401 都先到再共享同一把 inflight
      await tick();
      return "shared-token";
    });
    installHttpClient(() => "old-token", vi.fn(), tryRefresh);

    const [ra, rb] = await Promise.all([axios.get("/api/a"), axios.get("/api/b")]);
    expect(ra.data).toEqual({ a: 1 });
    expect(rb.data).toEqual({ b: 2 });
    // 单飞：两次 401 只触发一次 refresh
    expect(tryRefresh).toHaveBeenCalledTimes(1);
    // 两请求各自重放一次
    expect(fake.calls().filter((c) => c.retry)).toHaveLength(2);
    fake.restore();
  });

  it("/api/auth/refresh 自身 401 → 不重入，直接 onUnauthorized", async () => {
    installFakeAdapter([
      {
        match: (u) => u.includes("/api/auth/refresh"),
        respond: () => ({ status: 401, data: {} }),
      },
    ]);
    const tryRefresh = vi.fn(async () => "should-not-happen");
    const onUnauthorized = vi.fn();
    installHttpClient(() => "old-token", onUnauthorized, tryRefresh);

    await expect(
      axios.post("/api/auth/refresh", { refreshToken: "x" }),
    ).rejects.toThrow();
    expect(tryRefresh).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("非 401 错误 → 不触发 refresh 也不触发 onUnauthorized", async () => {
    installFakeAdapter([
      { match: (u) => u.includes("/boom"), respond: () => ({ status: 500, data: {} }) },
    ]);
    const tryRefresh = vi.fn(async () => "new-token");
    const onUnauthorized = vi.fn();
    installHttpClient(() => "old-token", onUnauthorized, tryRefresh);

    await expect(axios.get("/api/boom")).rejects.toThrow();
    expect(tryRefresh).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("rules 前缀命中 401 → refresh → 重放 baseURL 仍是 rules base", async () => {
    // env 态自管（不依赖 setup.ts seed / .env.test 同源空串——gate 注入 "" 时
    // 依赖环境会假红）：直接设 env 快照属性（resolveRulesDispatch 每请求读），
    // 用后恢复；rules-dispatch.test.ts 三态语义里「绝对 URL」态。
    // /api/report-names 命中 rules 前缀 → 请求拦截器覆写 baseURL。
    // 重放走 axios.request(config)，拦截器重跑仍命中 rules 前缀——断言直连不被冲掉。
    const envMut = env as { NEXT_PUBLIC_LAB_RULES_API_URL: string };
    const savedRulesBase = envMut.NEXT_PUBLIC_LAB_RULES_API_URL;
    envMut.NEXT_PUBLIC_LAB_RULES_API_URL = "http://localhost:5214";
    const fake = installFakeAdapter([
      {
        match: (u) => u.includes("/report-names"),
        respond: (cfg) =>
          cfg._retry
            ? { status: 200, data: { names: ["r1"] } }
            : { status: 401, data: {} },
      },
    ]);
    const onUnauthorized = vi.fn();
    installHttpClient(
      () => "old-token",
      onUnauthorized,
      vi.fn(async () => "new-token"),
    );

    const res = await axios.get("/api/report-names");
    expect(res.status).toBe(200);
    const calls = fake.calls();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.retry).toBe(true);
    expect(calls[1]!.baseURL).toBe("http://localhost:5214");
    fake.restore();
    envMut.NEXT_PUBLIC_LAB_RULES_API_URL = savedRulesBase;
  });
});
