// 1.B㉒ 切换器登录页收口批（2026-12-09 人裁，lab 侧镜像 saas 1.A⑯）：
// 切换器只放登录界面（app-shell 撤件、登录页补挂）、去「env 默认」项（nextjs 真默认）、
// 下拉加宽 w-80、注册表七栈（nextjs-self 归一）。
// AuthProvider 样板镜像 sidebar-nav.direct.dom.test.tsx（fetch mock 掉 hydrate）。
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AuthProvider } from "@/state/auth-context";
import { BackendBadge } from "@/components/app/backend-badge";

const SEVEN_KEYS = [
  "nextjs",
  "aspnetcore",
  "springboot",
  "rails",
  "fastapi",
  "laravel",
  "go",
];

function openMenu(trigger: HTMLElement) {
  // jsdom 无 PointerEvent 构造器 → 基础 Event + 显式 button（Radix 判 event.button===0）
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
}

describe("1.B㉒ 切换器登录页收口（lab 侧）", () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    // AuthProvider hydrate 探 /api/auth/me：401 = 未登录态，不干扰切换器形状断言
    globalThis.fetch = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ detail: "unauthorized" }), { status: 401 }),
        ),
      ) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it("app-shell 内页不再挂载 BackendBadge（内页撤掉，涉及授权面收敛）", () => {
    const src = readFileSync(
      resolve(process.cwd(), "src/components/app/app-shell.tsx"),
      "utf8",
    );
    expect(src).not.toContain("BackendBadge");
  });

  it("登录页挂载 BackendBadge（切换器只放登录界面，plain 变体）", () => {
    const src = readFileSync(resolve(process.cwd(), "src/app/login/page.tsx"), "utf8");
    expect(src).toContain("BackendBadge");
  });

  it("下拉无「env 默认」项、七栈齐全、默认档显示 nextjs、内容加宽 w-80", () => {
    render(
      <AuthProvider>
        <BackendBadge variant="plain" />
      </AuthProvider>,
    );
    // 触发器默认档 = 真默认 nextjs（nextjs-self 归一；不再是 "(env 默认)"）
    expect(screen.getByTestId("backend-badge").textContent).toContain("nextjs");
    expect(screen.getByTestId("backend-badge").textContent).not.toContain("env 默认");

    openMenu(screen.getByTestId("backend-badge").querySelector("button")!);
    const menu = screen.getByRole("menu");
    expect(within(menu).queryByText("env 默认（部署配置）")).toBeNull();
    for (const key of SEVEN_KEYS) {
      expect(within(menu).getByText(key)).toBeTruthy();
    }
    // 加宽：w-56 → w-80（2026-12-09 人裁「适当宽一点」，七项含 URL 行）
    const content = menu.closest(
      "[data-radix-popper-content-wrapper]",
    )?.firstElementChild;
    expect(content?.className).toContain("w-80");
  });

  it("选 springboot → localStorage 持久化 + 触发按钮显示 springboot", () => {
    render(
      <AuthProvider>
        <BackendBadge variant="plain" />
      </AuthProvider>,
    );
    openMenu(screen.getByTestId("backend-badge").querySelector("button")!);
    fireEvent.click(screen.getByText("springboot"));
    expect(localStorage.getItem("lab.api.backend")).toBe("springboot");
  });
});
