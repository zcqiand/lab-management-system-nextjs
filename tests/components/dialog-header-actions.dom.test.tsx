// 共享对话框头按钮组单元测（2026-11-27 用户需求：所有对话框 X 左侧加最大化/恢复，
// 刷新与关闭图标统一 lucide size 16——此前刷新 lucide 16px vs 文本 × text-xl 并排不齐）。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，sampleLoadingGating 同款）。
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useState } from "react";

describe("DialogHeaderActions", () => {
  it("三钮齐全：刷新（可选）+ 最大化 + 关闭；图标可访问名不依赖字形", () => {
    const calls: string[] = [];
    render(
      <DialogHeaderActions
        onClose={() => calls.push("close")}
        maximized={false}
        onToggleMaximize={() => calls.push("max")}
        onRefresh={() => calls.push("refresh")}
        refreshFnId="M03.F03.I06"
      />,
    );
    expect(screen.getByRole("button", { name: "刷新数据" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "刷新数据" }));
    fireEvent.click(screen.getByRole("button", { name: "最大化" }));
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    expect(calls).toEqual(["refresh", "max", "close"]);
    cleanup();
  });

  it("刷新/最大化 14px、关闭 X 18px（2026-11-27 用户裁定终值：刷新/最大化字形留白多走 14，X 占满走 18）", () => {
    render(
      <DialogHeaderActions
        onClose={() => {}}
        maximized={false}
        onToggleMaximize={() => {}}
        onRefresh={() => {}}
      />,
    );
    for (const name of ["刷新数据", "最大化"]) {
      const svg = screen
        .getByRole("button", { name })
        .querySelector("svg") as SVGSVGElement;
      expect(svg.getAttribute("width")).toBe("14");
      expect(svg.getAttribute("height")).toBe("14");
    }
    const closeSvg = screen
      .getByRole("button", { name: "关闭" })
      .querySelector("svg") as SVGSVGElement;
    expect(closeSvg.getAttribute("width")).toBe("18");
    expect(closeSvg.getAttribute("height")).toBe("18");
    cleanup();
  });

  it("不带 onRefresh 时无刷新钮；maximized 翻转可访问名（最大化↔恢复）", () => {
    function Host() {
      const [max, setMax] = useState(false);
      return (
        <DialogHeaderActions
          onClose={() => {}}
          maximized={max}
          onToggleMaximize={() => setMax((v) => !v)}
        />
      );
    }
    render(<Host />);
    expect(screen.queryByRole("button", { name: "刷新数据" })).toBeNull();
    expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "最大化" }));
    expect(screen.getByRole("button", { name: "恢复" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "最大化" })).toBeNull();
    cleanup();
  });
});

describe("useDialogMaximize", () => {
  it("初始不最大化（透传拖拽 style）；最大化后丢弃拖拽位移；恢复后还原", () => {
    function Host() {
      const { maximized, toggleMaximize, panelStyle } = useDialogMaximize({
        transform: "translate(40px, 30px)",
      });
      return (
        <div>
          <button type="button" onClick={toggleMaximize} aria-label="toggle">
            toggle
          </button>
          <div role="panel" data-max={maximized ? "1" : "0"} style={panelStyle} />
        </div>
      );
    }
    render(<Host />);
    const panel = screen.getByRole("panel") as HTMLElement;
    expect(panel.dataset.max).toBe("0");
    expect(panel.style.transform).toContain("translate(40px");
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(panel.dataset.max).toBe("1");
    expect(panel.style.transform).toBe(""); // 满屏面板带 translate 无意义
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(panel.dataset.max).toBe("0");
    expect(panel.style.transform).toContain("translate(40px");
    cleanup();
  });
});
