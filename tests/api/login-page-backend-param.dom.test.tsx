// LoginPage SSO 回跳 backend 参数接收端（2026-12-13 人裁：回传 backend 参数接线）。
//
// 背景（用户 2026-12-13 报告「选了 aspnetcore 登录后实际还是访问 nextjs 后端」）：
// lab 登录页是 SSO orchestrator，挂载即跳 saas，自家切换器实际不可达；用户在 saas
// 登录页（5101）摸到的切换器是 saas 家族的（saas.api.backend），对 lab 无效。
// 修法（人裁）：saas 登录页切换器选择随 OAuth 回跳以 ?backend=<key> 带回，lab 在
// state 校验通过后落地 lab.api.backend，既有 SSO_FLOW_BACKEND_KEY 记账链检测到
// 基址变化 → 自动对新后端重走 SSO。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）；
// 切换器面不挂功能 ID（1.A⑯/1.B㉒ 人裁先例：dev 诊断工具）。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import LoginPage from "@/app/login/page";

const {
  ASPNETCORE_BASE,
  authorizeMock,
  callbackMock,
  routerRef,
  stableSetToken,
  stableSetRefreshToken,
} = vi.hoisted(() => ({
  // vi.mock 工厂被 hoist 到模块顶层之上：常量必须走 vi.hoisted 才能在工厂里引用
  ASPNETCORE_BASE: "http://localhost:5204",
  authorizeMock: vi.fn(),
  callbackMock: vi.fn(),
  routerRef: { current: { replace: () => {} } },
  stableSetToken: vi.fn(),
  stableSetRefreshToken: vi.fn(),
}));

vi.mock("@/api/endpoints/auth/auth", () => ({
  authSsoAuthorize: authorizeMock,
  authSsoCallback: callbackMock,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => routerRef.current,
}));
vi.mock("@/state/auth-context", () => ({
  useAuth: () => ({ token: null, setToken: stableSetToken, clearToken: () => {} }),
}));

// 有状态 backend-config mock：getApiBaseUrl / getSelectedBackend 每次调用实时读
// localStorage（jsdom 真件），setSelectedBackend 直写——贴近真仓语义，让
// 「backend 参数落地后 startAuthorize 新鲜读基址」这条实现在测试里真实生效。
vi.mock("@/api/backend-config", () => ({
  getApiBaseUrl: () => {
    const sel = globalThis.localStorage?.getItem("lab.api.backend");
    return sel === "aspnetcore" ? ASPNETCORE_BASE : "";
  },
  getApiMode: () => globalThis.localStorage?.getItem("lab.api.backend") || "nextjs",
  setRefreshToken: stableSetRefreshToken,
  getSelectedBackend: () =>
    globalThis.localStorage?.getItem("lab.api.backend") || "nextjs",
  setSelectedBackend: (key: string) => {
    if (key) globalThis.localStorage?.setItem("lab.api.backend", key);
    else globalThis.localStorage?.removeItem("lab.api.backend");
  },
  SELECTABLE_BACKENDS: [
    { key: "nextjs", baseUrl: "", prodBaseUrl: "" },
    { key: "aspnetcore", baseUrl: ASPNETCORE_BASE, prodBaseUrl: "" },
  ],
  resolveSelectedBackendUrl: (key: string) =>
    key === "aspnetcore" ? ASPNETCORE_BASE : "",
  DEFAULT_BACKEND_KEY: "nextjs",
}));
vi.mock("@/api/env", () => ({
  env: {
    NEXT_PUBLIC_API_MODE: "nextjs",
    NEXT_PUBLIC_API_BASE_URL: "",
  },
}));

describe("LoginPage SSO 回跳 backend 参数接收端", () => {
  beforeEach(() => {
    authorizeMock.mockReset();
    callbackMock.mockReset();
    stableSetRefreshToken.mockReset();
    sessionStorage.clear();
    localStorage.clear();
    window.history.replaceState(null, "", "/login");
  });

  it("回跳 ?backend=aspnetcore（state 匹配）→ 选择落地并对新后端重走 authorize，旧 code 不 POST", async () => {
    authorizeMock.mockResolvedValue({ authorizeUrl: "" });
    sessionStorage.setItem("lab.sso.state", "st-1");
    // 首发 authorize 是 nextjs 同源（baseUrl=""），记账存 ""
    sessionStorage.setItem("lab.sso.backend", "");
    window.history.replaceState(
      null,
      "",
      "/login?code=cd-1&state=st-1&backend=aspnetcore",
    );

    render(
      <StrictMode>
        <LoginPage />
      </StrictMode>,
    );

    // 选择落地
    await waitFor(() =>
      expect(localStorage.getItem("lab.api.backend")).toBe("aspnetcore"),
    );
    // 对新后端重走 authorize（不是把旧 code POST 给旧后端）
    await waitFor(() => expect(authorizeMock).toHaveBeenCalledTimes(1));
    expect(authorizeMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ baseURL: ASPNETCORE_BASE }),
    );
    expect(callbackMock).not.toHaveBeenCalled();
    // code/state/backend 参数已清（防 reload 重走陈旧流程）
    expect(window.location.search).toBe("");
  });

  it("回跳 ?backend=bogus（无效 key）→ 参数忽略，旧 code 照常换 token", async () => {
    callbackMock.mockResolvedValue({ token: "t-1" });
    sessionStorage.setItem("lab.sso.state", "st-1");
    sessionStorage.setItem("lab.sso.backend", "");
    window.history.replaceState(null, "", "/login?code=cd-1&state=st-1&backend=bogus");

    render(
      <StrictMode>
        <LoginPage />
      </StrictMode>,
    );

    await waitFor(() => expect(callbackMock).toHaveBeenCalledTimes(1));
    expect(callbackMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ baseURL: "" }),
    );
    expect(localStorage.getItem("lab.api.backend")).toBeNull();
  });

  it("state 不匹配时 ?backend= 不落地（防伪造 URL 翻用户后端偏好）", async () => {
    sessionStorage.setItem("lab.sso.state", "st-real");
    window.history.replaceState(
      null,
      "",
      "/login?code=cd-1&state=st-fake&backend=aspnetcore",
    );

    // 不套 StrictMode：mismatch 分支首轮清参后，StrictMode 二轮会走「全新进入」
    // 分支发起 authorize（dev 既有行为），把断言锚搅浑——本用例钉的是
    // 「mismatch → 参数不落地」这一条，单轮效应即足够确定。
    render(<LoginPage />);

    await waitFor(() => expect(screen.getByText(/state 校验失败/)).toBeTruthy());
    expect(localStorage.getItem("lab.api.backend")).toBeNull();
    expect(callbackMock).not.toHaveBeenCalled();
    expect(authorizeMock).not.toHaveBeenCalled();
  });
});
