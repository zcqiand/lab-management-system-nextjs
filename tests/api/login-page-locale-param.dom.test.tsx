// LoginPage SSO 回跳 locale 参数接收端（2026-12-26 六语试点）。
// saas 登录页语言选择随 OAuth 回跳以 ?locale=<code> 带回；lab 在 state 校验通过后
// 落地 lab.locale（与 ?backend= 同款防伪造姿态：state 不通过不落地）。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import LoginPage from "@/app/login/page";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, setLocale } from "@/i18n";

const { authorizeMock, callbackMock, stableSetToken, stableSetRefreshToken } = vi.hoisted(
  () => ({
    authorizeMock: vi.fn(),
    callbackMock: vi.fn(),
    stableSetToken: vi.fn(),
    stableSetRefreshToken: vi.fn(),
  }),
);

vi.mock("@/api/endpoints/auth/auth", () => ({
  authSsoAuthorize: authorizeMock,
  authSsoCallback: callbackMock,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {} }),
}));
vi.mock("@/state/auth-context", () => ({
  useAuth: () => ({ token: null, setToken: stableSetToken }),
}));
vi.mock("@/api/backend-config", () => ({
  getApiBaseUrl: () => "",
  getApiMode: () => "nextjs",
  setRefreshToken: stableSetRefreshToken,
  getSelectedBackend: () => "nextjs",
  SELECTABLE_BACKENDS: [{ key: "nextjs", baseUrl: "", prodBaseUrl: "" }],
  resolveSelectedBackendUrl: () => "",
  setSelectedBackend: () => {},
  DEFAULT_BACKEND_KEY: "nextjs",
}));
vi.mock("@/api/env", () => ({
  env: {
    NEXT_PUBLIC_API_MODE: "nextjs",
    NEXT_PUBLIC_API_BASE_URL: "",
  },
}));

beforeEach(() => {
  authorizeMock.mockReset();
  callbackMock.mockReset();
  stableSetToken.mockReset();
  stableSetRefreshToken.mockReset();
  authorizeMock.mockResolvedValue({ authorizeUrl: "" });
  setLocale(DEFAULT_LOCALE);
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.lang = "zh-CN";
  window.history.replaceState(null, "", "/login");
});

describe("LoginPage SSO 回跳 locale 参数接收端", () => {
  it("回跳 ?locale=en（state 匹配）→ 落地 lab.locale + html lang=en + URL 清参", async () => {
    callbackMock.mockResolvedValue({ token: "t-1" });
    sessionStorage.setItem("lab.sso.state", "st-1");
    sessionStorage.setItem("lab.sso.backend", "");
    window.history.replaceState(null, "", "/login?code=cd-1&state=st-1&locale=en");

    render(<LoginPage />);

    await waitFor(() => expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en"));
    await waitFor(() => expect(callbackMock).toHaveBeenCalledTimes(1));
    expect(document.documentElement.lang).toBe("en");
    expect(window.location.search).toBe("");
  });

  it("非法 locale 参数忽略，不写 localStorage", async () => {
    callbackMock.mockResolvedValue({ token: "t-1" });
    sessionStorage.setItem("lab.sso.state", "st-1");
    sessionStorage.setItem("lab.sso.backend", "");
    window.history.replaceState(null, "", "/login?code=cd-1&state=st-1&locale=bogus");

    render(<LoginPage />);

    await waitFor(() => expect(callbackMock).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
  });

  it("state 不匹配时 ?locale= 不落地（防伪造 URL 翻语言偏好）", async () => {
    sessionStorage.setItem("lab.sso.state", "st-real");
    window.history.replaceState(null, "", "/login?code=cd-1&state=st-fake&locale=en");

    render(<LoginPage />);

    await waitFor(() => expect(screenText()).toContain("state 校验失败"));
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
    expect(callbackMock).not.toHaveBeenCalled();
    expect(authorizeMock).not.toHaveBeenCalled();
  });
});

function screenText(): string {
  return document.body.textContent ?? "";
}
