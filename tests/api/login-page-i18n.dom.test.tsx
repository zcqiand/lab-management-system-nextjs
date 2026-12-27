// LoginPage 六语切换（2026-12-26 试点）。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）；
// 切换器面不挂功能 ID（1.A⑯/1.B㉒ 人裁先例：dev 诊断工具）。
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

beforeAll(() => {
  if (!window.PointerEvent) {
    class PointerEventPolyfill extends MouseEvent {
      pointerType: string;
      pointerId: number;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerType = params.pointerType ?? "";
        this.pointerId = params.pointerId ?? 0;
      }
    }
    (window as { PointerEvent?: unknown }).PointerEvent = PointerEventPolyfill;
  }
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  window.HTMLElement.prototype.releasePointerCapture = () => {};
});

function openLanguageMenu() {
  const root = screen.getByTestId("language-switcher");
  const trigger = root.querySelector("button");
  expect(trigger).toBeTruthy();
  fireEvent.pointerDown(trigger as HTMLElement, {
    button: 0,
    ctrlKey: false,
    pointerType: "mouse",
  });
}

function pickLanguage(code: string) {
  openLanguageMenu();
  fireEvent.click(screen.getByTestId(`language-option-${code}`));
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

describe("LoginPage 六语切换器", () => {
  it("默认 zh-CN：中文标题与状态文案 + 切换器显示简体中文", async () => {
    render(<LoginPage />);
    expect(screen.getByText("建筑工程实验室管理系统-Next.js")).toBeTruthy();
    expect(screen.getByText("SSO 登录（OAuth 2.0 授权码模式）")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("未登录，正在跳 saas（backend=msw）...")).toBeTruthy(),
    );
    expect(screen.getByTestId("language-switcher").textContent).toContain("简体中文");
    expect(screen.getByText("返回首页")).toBeTruthy();
  });

  it("切到 English：标题/状态/链接同步英文，localStorage 持久化 + html lang=en", async () => {
    render(<LoginPage />);
    await waitFor(() =>
      expect(screen.getByText("未登录，正在跳 saas（backend=msw）...")).toBeTruthy(),
    );
    pickLanguage("en");
    await waitFor(() =>
      expect(
        screen.getByText("Construction Lab Management System - Next.js"),
      ).toBeTruthy(),
    );
    expect(
      screen.getByText("SSO sign-in (OAuth 2.0 authorization code flow)"),
    ).toBeTruthy();
    expect(
      screen.getByText("Not signed in, redirecting to SaaS (backend=msw)..."),
    ).toBeTruthy();
    expect(screen.getByText("Back to home")).toBeTruthy();
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByTestId("language-switcher").textContent).toContain("English");
  });

  it("切到 Deutsch：已显示的状态文案带参数同步翻译", async () => {
    render(<LoginPage />);
    await waitFor(() =>
      expect(screen.getByText("未登录，正在跳 saas（backend=msw）...")).toBeTruthy(),
    );
    pickLanguage("de");
    await waitFor(() =>
      expect(
        screen.getByText("Bauingenieur-Laborverwaltungssystem – Next.js"),
      ).toBeTruthy(),
    );
    expect(
      screen.getByText("Nicht angemeldet, Weiterleitung zu SaaS (backend=msw)..."),
    ).toBeTruthy();
    expect(screen.getByText("Zurück zur Startseite")).toBeTruthy();
  });

  it("其余三语标题均可渲染（zh-TW / ja / es）", async () => {
    render(<LoginPage />);
    const expected: Record<string, { title: string; name: string }> = {
      "zh-TW": { title: "建築工程實驗室管理系統-Next.js", name: "繁體中文" },
      ja: { title: "建築工学実験室管理システム-Next.js", name: "日本語" },
      es: {
        title: "Sistema de gestión de laboratorio de ingeniería civil - Next.js",
        name: "Español",
      },
    };
    for (const [code, { title, name }] of Object.entries(expected)) {
      pickLanguage(code);
      await waitFor(() => expect(screen.getByText(title)).toBeTruthy());
      expect(screen.getByTestId("language-switcher").textContent).toContain(name);
    }
  });

  it("localStorage 预存 lab.locale=ja → 首渲染恢复日语", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ja");
    render(<LoginPage />);
    await waitFor(() =>
      expect(screen.getByText("建築工学実験室管理システム-Next.js")).toBeTruthy(),
    );
    expect(document.documentElement.lang).toBe("ja");
  });

  it("state 校验失败的错误状态也随语言切换（预存 en）", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    sessionStorage.setItem("lab.sso.state", "st-real");
    window.history.replaceState(null, "", "/login?code=cd-1&state=st-fake");
    render(<LoginPage />);
    await waitFor(() =>
      expect(
        screen.getByText(
          "State verification failed (session may have expired or been tampered with). Please sign in again.",
        ),
      ).toBeTruthy(),
    );
  });
});
