// Contracts 域随后端切换（2026-12-13 人裁：「/api/contracts 按后端切换方式处理」）。
//
// 背景：contracts.ts 的手写 hooks 恒同源 fetch /api/contracts（5201 nextjs route
// handler 自答直读 PG），切换器选 aspnetcore 后合同数据面仍落 nextjs——用户裁定
// 与其他域对齐：fetchJson 前置 getApiBaseUrl()，选 nextjs（""）时行为不变，
// 选跨源栈时打到对应后端并带 credentials: "include"（与 http-client withCredentials
// 同语义，跨源 SSO state cookie 往返必需）。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）；
// 切换器面不挂功能 ID（1.A⑯/1.B㉒ 人裁先例：dev 诊断工具）。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { useContracts } from "@/api/contracts";

const { ASPNETCORE_BASE, fetchMock } = vi.hoisted(() => ({
  ASPNETCORE_BASE: "http://localhost:5204",
  fetchMock: vi.fn(),
}));

// 有状态 backend-config mock：基址实时读 jsdom localStorage（与真仓语义同构）。
vi.mock("@/api/backend-config", () => ({
  getApiBaseUrl: () => {
    const sel = globalThis.localStorage?.getItem("lab.api.backend");
    return sel === "aspnetcore" ? ASPNETCORE_BASE : "";
  },
  getToken: () => globalThis.localStorage?.getItem("lab.token"),
}));
vi.mock("@/api/env", () => ({
  env: {
    NEXT_PUBLIC_API_MODE: "nextjs",
    NEXT_PUBLIC_API_BASE_URL: "",
  },
}));

function renderHook() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Probe() {
    useContracts({ page: 1, pageSize: 20 });
    return null;
  }
  return render(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
}

function stubFetchOk() {
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ items: [], page: 1, pageSize: 20, total: 0 }),
  });
}

describe("Contracts 域随后端切换", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    globalThis.localStorage?.clear();
  });

  it("选 aspnetcore 时合同请求打向 5204 并带 credentials 与 Bearer", async () => {
    stubFetchOk();
    globalThis.localStorage?.setItem("lab.api.backend", "aspnetcore");
    globalThis.localStorage?.setItem("lab.token", "tok-asp");

    renderHook();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url.startsWith(`${ASPNETCORE_BASE}/api/contracts`)).toBe(true);
    expect(init.credentials).toBe("include");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer tok-asp");
  });

  it("选 nextjs 时保持同源路径不变（回归钉）", async () => {
    stubFetchOk();
    globalThis.localStorage?.setItem("lab.token", "tok-next");

    renderHook();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url.startsWith("/api/contracts")).toBe(true);
    expect(init.credentials).toBe("include");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer tok-next");
  });
});
