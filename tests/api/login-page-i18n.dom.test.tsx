// LoginPage 六语只读徽标（2026-12-31 登录页减负：语言/后端改只读，交互闭环走
// saas 页 ?locale=/?backend= 回传，1.B㉒）。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）；
// 切换器/徽标面不挂功能 ID（1.A⑯/1.B㉒ 人裁先例：dev 诊断工具）。
// 换语驱动=act(() => setLocale(code))：只读徽标无菜单可点，语言选择发生在 saas 页。
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import LoginPage from "@/app/login/page";
import {
  DEFAULT_LOCALE,
  LANGUAGE_NAMES,
  LOCALE_STORAGE_KEY,
  setLocale,
  type Locale,
} from "@/i18n";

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
  getApiBaseUrl: () => "http://localhost:5204",
  getApiMode: () => "msw",
  setRefreshToken: stableSetRefreshToken,
  getSelectedBackend: () => "msw",
  SELECTABLE_BACKENDS: [{ key: "msw", label: "MSW", baseUrl: "http://localhost:5200" }],
  resolveSelectedBackendUrl: () => "http://localhost:5200",
  setSelectedBackend: () => {},
  DEFAULT_BACKEND_KEY: "msw",
}));
vi.mock("@/api/env", () => ({
  env: {
    NEXT_PUBLIC_API_MODE: "msw",
    NEXT_PUBLIC_API_BASE_URL: "http://localhost:5204",
  },
}));

function switchTo(code: Locale) {
  act(() => {
    setLocale(code);
  });
}

beforeEach(() => {
  authorizeMock.mockReset();
  callbackMock.mockReset();
  stableSetToken.mockReset();
  stableSetRefreshToken.mockReset();
  // 挂起 authorize：页面停留在「正在跳 saas」状态，便于断言状态文案随语言切换
  authorizeMock.mockReturnValue(new Promise(() => {}));
  setLocale(DEFAULT_LOCALE);
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.lang = "zh-CN";
  window.history.replaceState(null, "", "/login");
  cleanup();
});

describe("LoginPage 六语只读徽标（登录页减负）", () => {
  it("默认 zh-CN：中文标题/短副标题/状态文案 + 语言徽标只读", async () => {
    render(<LoginPage />);
    expect(screen.getByText("建筑工程实验室管理系统-Next.js")).toBeTruthy();
    expect(screen.getByText("SSO 登录")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("未登录，正在跳 saas（backend=msw）...")).toBeTruthy(),
    );
    const badge = screen.getByTestId("locale-badge");
    expect(badge.textContent).toContain(LANGUAGE_NAMES["zh-CN"]);
    expect(badge.querySelector("button")).toBeNull();
    expect(screen.getByText("返回首页")).toBeTruthy();
  });

  it("语言与后端徽标都真只读：容器内无 button，后端徽标显 msw", () => {
    render(<LoginPage />);
    const localeBadge = screen.getByTestId("locale-badge");
    expect(localeBadge.querySelector("button")).toBeNull();
    const backendBadge = screen.getByTestId("backend-badge-readonly");
    expect(backendBadge.querySelector("button")).toBeNull();
    expect(backendBadge.textContent).toContain("msw");
  });

  it("解释行已删：Flow 流程行与 Demo backend 行不复存在", () => {
    render(<LoginPage />);
    expect(screen.queryByText(/Flow:/)).toBeNull();
    expect(screen.queryByText(/Demo backend/)).toBeNull();
    expect(screen.queryByText(/authorization code flow/)).toBeNull();
  });

  it("布局二轮返工：语言/后端徽标同住一行收底部 footer 元信息行", () => {
    render(<LoginPage />);
    const localeBadge = screen.getByTestId("locale-badge");
    const backendBadge = screen.getByTestId("backend-badge-readonly");
    // 两徽标同一行容器（footer 元信息行）：locale-badge 与 backend-badge-readonly 共父
    // （旧布局 locale 在 CardHeader 独立行、backend 全宽框在正文，父必不同）
    expect(localeBadge.parentElement).toBe(backendBadge.parentElement);
  });

  it("切到 English：标题/短副标题/状态/链接同步英文，localStorage 持久化 + html lang=en", () => {
    render(<LoginPage />);
    switchTo("en");
    expect(screen.getByText("Construction Lab Management System - Next.js")).toBeTruthy();
    expect(screen.getByText("SSO sign-in")).toBeTruthy();
    expect(
      screen.getByText("Not signed in, redirecting to SaaS (backend=msw)..."),
    ).toBeTruthy();
    expect(screen.getByText("Back to home")).toBeTruthy();
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByTestId("locale-badge").textContent).toContain(LANGUAGE_NAMES.en);
  });

  it("切到 Deutsch：已显示的状态文案带参数同步翻译", () => {
    render(<LoginPage />);
    switchTo("de");
    expect(
      screen.getByText("Bauingenieur-Laborverwaltungssystem – Next.js"),
    ).toBeTruthy();
    expect(screen.getByText("SSO-Anmeldung")).toBeTruthy();
    expect(
      screen.getByText("Nicht angemeldet, Weiterleitung zu SaaS (backend=msw)..."),
    ).toBeTruthy();
    expect(screen.getByText("Zurück zur Startseite")).toBeTruthy();
    expect(screen.getByTestId("locale-badge").textContent).toContain(LANGUAGE_NAMES.de);
  });

  it("其余三语标题均可渲染（zh-TW / ja / es），徽标随语言", () => {
    render(<LoginPage />);
    const expected: Array<[Locale, string]> = [
      ["zh-TW", "建築工程實驗室管理系統-Next.js"],
      ["ja", "建築工学実験室管理システム-Next.js"],
      ["es", "Sistema de gestión de laboratorio de ingeniería civil - Next.js"],
    ];
    for (const [code, title] of expected) {
      switchTo(code);
      expect(screen.getByText(title)).toBeTruthy();
      expect(screen.getByTestId("locale-badge").textContent).toContain(
        LANGUAGE_NAMES[code],
      );
    }
  });

  it("localStorage 预存 lab.locale=ja → 首渲染徽标即日语 + html lang=ja", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ja");
    render(<LoginPage />);
    expect(screen.getByText("建築工学実験室管理システム-Next.js")).toBeTruthy();
    expect(screen.getByTestId("locale-badge").textContent).toContain(LANGUAGE_NAMES.ja);
    expect(document.documentElement.lang).toBe("ja");
  });

  it("state 校验失败的错误状态也随语言切换（预存 en）", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    sessionStorage.setItem("lab.sso.state", "st-real");
    window.history.replaceState(null, "", "/login?code=cd-1&state=st-fake");
    render(<LoginPage />);
    expect(
      screen.getByText(
        "State verification failed (session may have expired or been tampered with). Please sign in again.",
      ),
    ).toBeTruthy();
  });
});
