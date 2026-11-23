import { afterEach, describe, expect, it, vi } from "vitest";
import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { installHttpClient } from "@/api/http-client";

// 跨源后端（aspnetcore/springboot/msw）的 SSO state cookie 依赖 withCredentials：
// 没有它，authorize 响应的 Set-Cookie 不被浏览器存储、callback 也不携带，
// lab-aspnetcore StateCookieManager 直接 "missing lab_sso_state cookie" → 500。
// 镜像 lab-react / lab-vue http-client 同款约束（后端 CORS 已 AllowCredentials）。
describe("installHttpClient", () => {
  const originalAdapter = axios.defaults.adapter;

  afterEach(() => {
    axios.defaults.adapter = originalAdapter;
  });

  it("request carries withCredentials=true for cross-origin SSO state cookie", async () => {
    let captured: InternalAxiosRequestConfig | undefined;
    axios.defaults.adapter = async (config) => {
      captured = config;
      return {
        data: {},
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      } as AxiosResponse;
    };

    installHttpClient(() => null);
    await axios.get("http://localhost:5204/api/auth/sso/authorize");

    expect(captured?.withCredentials).toBe(true);
  });

  it("repeated install replaces the interceptor instead of piling up", () => {
    axios.interceptors.request.clear();
    installHttpClient(() => null);
    installHttpClient(() => "newer-token");
    const active = (
      axios.interceptors.request.handlers as Array<{ fulfilled?: unknown } | null>
    ).filter((h) => h?.fulfilled);
    // 两个 token getter 只留一个拦截器：新 getter 生效，旧闭包不残留
    expect(active).toHaveLength(1);
  });
});

// rules 域直连分流（spec 2026-11-23 Task 4）：裸 fetch 的 apiRequest 与 axios
// 拦截器两条 transport 都要经 rules-dispatch 分流——migrated path 发 rules base，
// 其余维持现行同源 base。env 是模块顶层快照（env.ts 字面量访问），所以测试用
// vi.resetModules() + 动态 import 驱动 env 态（rules-dispatch.test.ts 同款手法）。
const RULES_KEY = "NEXT_PUBLIC_LAB_RULES_API_URL";

describe("apiRequest rules 域直连分流", () => {
  const savedRules = process.env[RULES_KEY];

  afterEach(() => {
    process.env[RULES_KEY] = savedRules;
    vi.unstubAllGlobals();
  });

  async function loadHttpModules() {
    vi.resetModules();
    const axiosMod = await import("axios");
    const hc = await import("@/api/http-client");
    return { ax: axiosMod.default, ...hc };
  }

  function stubFetch(): ReturnType<typeof vi.fn> {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({}),
    }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("migrated path 请求绝对 rules 地址", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { apiRequest } = await loadHttpModules();
    const fetchMock = stubFetch();

    await apiRequest("/api/calculation-methods");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:5214/api/calculation-methods",
    );
  });

  it("rules 域外的 path 维持现行同源 base", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { apiRequest } = await loadHttpModules();
    const fetchMock = stubFetch();

    await apiRequest("/api/samples");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    // 测试态 NEXT_PUBLIC_API_BASE_URL=""（同源），未命中分支拼出来仍是相对 path
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/samples");
  });

  it("rules env 空串（显式同源）时命中 path 保持相对形态", async () => {
    process.env[RULES_KEY] = "";
    const { apiRequest } = await loadHttpModules();
    const fetchMock = stubFetch();

    await apiRequest("/api/calc/evaluate");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/calc/evaluate");
  });
});

describe("axios 拦截器 rules 域覆写 baseURL", () => {
  const savedRules = process.env[RULES_KEY];

  afterEach(() => {
    process.env[RULES_KEY] = savedRules;
  });

  it("migrated path 覆写 baseURL 为 rules base，url 保留相对形态", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    vi.resetModules();
    const axiosMod = await import("axios");
    const { installHttpClient: installFresh } = await import("@/api/http-client");
    const ax = axiosMod.default;

    let captured: InternalAxiosRequestConfig | undefined;
    ax.defaults.adapter = async (config) => {
      captured = config;
      return {
        data: {},
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      } as AxiosResponse;
    };

    // axios 是外置单例（vi.resetModules() 不重置）：文件顶部静态 import 的
    // installHttpClient 在本文件更早的测试里已往同一实例装过拦截器，其闭包
    // 持有文件加载期的 env 快照；axios 拦截器 LIFO 执行，旧拦截器后跑会用
    // 过期快照覆写 baseURL。测试自身先清场再装，保证只有被测拦截器生效。
    ax.interceptors.request.clear();
    installFresh(() => null);
    await ax.get("/api/technical-requirements");

    expect(captured?.baseURL).toBe("http://localhost:5214");
    expect(captured?.url).toBe("/api/technical-requirements");
  });

  it("rules 域外的 path 不覆写（维持现行 baseURL 逻辑）", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    vi.resetModules();
    const axiosMod = await import("axios");
    const { installHttpClient: installFresh } = await import("@/api/http-client");
    const ax = axiosMod.default;

    let captured: InternalAxiosRequestConfig | undefined;
    ax.defaults.adapter = async (config) => {
      captured = config;
      return {
        data: {},
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      } as AxiosResponse;
    };

    // 同上：先清场（陈旧拦截器会拿过期 env 快照覆写 baseURL）
    ax.interceptors.request.clear();
    installFresh(() => null);
    await ax.get("/api/inspection/objects");

    // 测试态 API base 为空串：未命中不引入 rules base
    expect(captured?.baseURL).toBe("");
  });
});
