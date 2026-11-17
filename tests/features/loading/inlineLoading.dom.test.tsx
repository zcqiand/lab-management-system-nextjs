// 行内加载态（2026-11-17 用户需求：加载中只有文字没有图片，统一补 spinner）——
// InlineLoading 组件锚测试。
//
// 工程设施测试：不挂 fn ID（fn.ts 纪律）。形态 = PageLoading 同款 Loader2
// animate-spin + 「加载中...」文字（文字保留——既有加载门控测试断言面零改动；
// 注意 PageLoading 文案是省略号「…」而行内各处是三点「...」，本组件沿用行内
// 三点形状以兼容既有断言）。页级整页占位 inline-flex 行内块，不整页占位。
import { describe, expect, it, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { InlineLoading } from "@/components/app/inline-loading";

afterEach(() => {
  cleanup();
});

describe("行内加载态（InlineLoading）", () => {
  it("渲染 spinner（Loader2 animate-spin）+ role=status + 「加载中...」文字", () => {
    render(<InlineLoading />);
    const status = screen.getByRole("status");
    expect(status).toBeInTheDocument();
    // spinner：lucide-react Loader2 渲染为 svg，带 animate-spin + aria-hidden
    const spinner = status.querySelector("svg.animate-spin");
    expect(spinner).not.toBeNull();
    expect(spinner!.getAttribute("aria-hidden")).toBe("true");
    // 文字保留三点形状（既有门控测试按「加载中...」断言，零断言面改动）
    expect(screen.getByText("加载中...")).toBeInTheDocument();
  });

  it("className 透传（text-xs 场景——下拉区行内小块沿用调用方字号）", () => {
    render(<InlineLoading className="text-xs text-gray-400" />);
    const status = screen.getByRole("status");
    expect(status.className).toContain("text-xs");
    expect(status.className).toContain("text-gray-400");
  });
});
