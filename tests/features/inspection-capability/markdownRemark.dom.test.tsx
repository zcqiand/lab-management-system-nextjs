// 备注 Markdown 公式渲染（2026-11-18 用户需求：备注里写 md 计算方法说明包括
// 公式，最好可以渲染公式格式）——MarkdownRemark 组件锚测试。
//
// 工程设施测试：不挂 fn ID（fn.ts 纪律）。消费面 = CalculationMethodList
// 备注列展示 + 编辑弹窗提示文案；编辑面 textarea 保持原样（用户写 md 原文）。
// 渲染栈：react-markdown + remark-math + rehype-katex（$...$ 行内 /
// $$...$$ 独立块），KaTeX 输出为 HTML span（jsdom 可断言 .katex 存在）。
import { describe, expect, it, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MarkdownRemark } from "@/components/app/markdown-remark";

afterEach(() => {
  cleanup();
});

describe("备注 Markdown 公式渲染（MarkdownRemark）", () => {
  it("行内公式 $...$ 渲染为 KaTeX（焊接抗拉 Rm 公式实锚）", () => {
    const { container } = render(
      <MarkdownRemark
        text={"抗拉强度按 $R_m = \\frac{4000 \\cdot F}{\\pi d^2}$ 计算，修约至 1 MPa。"}
      />,
    );
    // katex-html = KaTeX 可见 HTML 渲染（.katex-mathml 内 annotation 含原始
    // LaTeX 源是 MathML 无障碍副产物，属合法 DOM——断言只盯可见渲染面）
    expect(container.querySelector(".katex-html")).not.toBeNull();
    // 原始 LaTeX 源不以可见文本形式出现（被 KaTeX 接管渲染，非 annotation）
    expect(container.querySelector(".katex-html")?.textContent).not.toContain(
      "frac{4000",
    );
  });

  it("独立块 $$...$$ 单行形渲染 katex-display（±10% 剔除均值块公式实锚）", () => {
    const { container } = render(
      <MarkdownRemark
        text={
          "每组 6 块，剔除超差后取均值：\n\n$$f_{mean} = \\frac{1}{n}\\sum_{i=1}^{n} f_i$$\n\n保留 0.1 MPa。"
        }
      />,
    );
    expect(container.querySelector(".katex-display")).not.toBeNull();
    expect(screen.getByText(/保留 0.1 MPa/)).toBeInTheDocument();
  });

  it("普通 Markdown（加粗/列表）渲染，无公式零 KaTeX 副产物", () => {
    const { container } = render(
      <MarkdownRemark text={"凝结时间人工读数；**原锚 GB 175-2023**。"} />,
    );
    expect(container.querySelector("strong")).not.toBeNull();
    expect(container.querySelector(".katex")).toBeNull();
    expect(screen.getByText(/原锚 GB 175-2023/)).toBeInTheDocument();
  });

  it("纯文本透传（无 md 语法旧备注不变形）", () => {
    render(<MarkdownRemark text="凝结时间人工读数；2026-11-1" />);
    // react-markdown 整段一个文本节点——textContent contains 断言
    expect(screen.getByText(/凝结时间人工读数/).textContent).toContain("2026-11-1");
  });

  it("className 透传（表格列小字号场景）", () => {
    const { container } = render(
      <MarkdownRemark text="备注" className="text-xs text-gray-600" />,
    );
    expect(container.firstElementChild?.className).toContain("text-xs");
    expect(container.firstElementChild?.className).toContain("text-gray-600");
  });
});
