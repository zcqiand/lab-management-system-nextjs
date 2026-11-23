// legacy-client rules 域直连分流（spec 2026-11-23 Task 4）——TDD 先红。
//
// 契约：apiClient 请求拦截器命中 rules 域前缀时覆写 baseURL 为 rules base
// （url 保留相对 path 交 axios 拼）；rules 域外的 path 维持现行 baseURL 逻辑；
// identityClient 是 auth 面、留 nextjs，不接分流——即使 path 撞上前缀也不覆写。
//
// 测试法：axios per-request 自定义 adapter 捕获拦截器处理后的 config（零网络，
// legacy-client-token.dom.test.ts 同款）；env 是模块顶层快照，用 vi.resetModules()
// + 动态 import 驱动 env 态（rules-dispatch.test.ts 同款手法）。
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

const RULES_KEY = "NEXT_PUBLIC_LAB_RULES_API_URL";

function captureAdapter(): {
  adapter: AxiosAdapter;
  seen: () => InternalAxiosRequestConfig | undefined;
} {
  let captured: InternalAxiosRequestConfig | undefined;
  const adapter: AxiosAdapter = async (config) => {
    captured = config;
    return {
      data: {},
      status: 200,
      statusText: "OK",
      headers: new AxiosHeaders(),
      config,
    } as unknown as AxiosResponse;
  };
  return { adapter, seen: () => captured };
}

async function loadLegacy() {
  vi.resetModules();
  return await import("@/api/legacy-client");
}

describe("apiClient rules 域覆写 baseURL", () => {
  const savedRules = process.env[RULES_KEY];

  afterEach(() => {
    process.env[RULES_KEY] = savedRules;
  });

  it("migrated path 覆写 baseURL 为 rules base，url 保留相对形态", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { apiClient } = await loadLegacy();
    const cap = captureAdapter();

    await apiClient.get("/api/catalog/models", { adapter: cap.adapter });

    expect(cap.seen()?.baseURL).toBe("http://localhost:5214");
    expect(cap.seen()?.url).toBe("/api/catalog/models");
  });

  it("rules 域外的 path 不覆写（维持现行 baseURL 逻辑）", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { apiClient } = await loadLegacy();
    const cap = captureAdapter();

    await apiClient.get("/api/inspection/objects", { adapter: cap.adapter });

    // 测试态 API base 为空串：未命中不引入 rules base
    expect(cap.seen()?.baseURL).toBe("");
  });

  it("rules env 空串（显式同源）时命中 path 保持相对形态", async () => {
    process.env[RULES_KEY] = "";
    const { apiClient } = await loadLegacy();
    const cap = captureAdapter();

    await apiClient.get("/api/catalog/models", { adapter: cap.adapter });

    // 覆写为 "" 与现行同源行为等价：msw 相对 handler 照常命中
    expect(cap.seen()?.baseURL).toBe("");
    expect(cap.seen()?.url).toBe("/api/catalog/models");
  });
});

describe("identityClient 不接 rules 分流", () => {
  const savedRules = process.env[RULES_KEY];

  afterEach(() => {
    process.env[RULES_KEY] = savedRules;
  });

  it("path 撞上 rules 前缀也不覆写 baseURL（auth 面留同源）", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { identityClient } = await loadLegacy();
    const cap = captureAdapter();

    await identityClient.get("/api/calc/evaluate", { adapter: cap.adapter });

    // identityClient baseURL 仍是实例默认的 IDENTITY_BASE_URL（测试态 "/api"）
    expect(cap.seen()?.baseURL).toBe("/api");
  });
});
