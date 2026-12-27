// 六语内页波 B1（2026-12-27，Phase 1 UI chrome）：接样/样品/流程面板/复现卡词条与组件接线。
// 工程设施测试（不挂功能 ID）：默认 zh-CN 保持既有字面量；切 en 后即时重译。
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DEFAULT_LOCALE, setLocale, t } from "@/i18n";
import { SampleFormModal } from "@/features/samples/SampleFormModal";
import { CalcReproductionCard } from "@/features/calc/CalcReproductionCard";
import { retestModeLabel } from "@/features/receipts/retestMode";

beforeEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
});

afterEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
});

describe("六语内页波 B1：词目录", () => {
  it("receipts/samples/flowPanel/calc/retest 键在 en 下可用", () => {
    setLocale("en");
    expect(t("receipts.title")).toBe("Receipt Management");
    expect(t("samples.title")).toBe("Sample Management");
    expect(t("flowPanel.title")).toBe("Testing Flow");
    expect(t("calc.expand")).toBe("Formula Reproduction");
    expect(t("calc.collapse")).toBe("Hide Formula Reproduction");
    expect(t("receipt.retest.double")).toBe("Double Retest");
  });
});

describe("六语内页波 B1：组件", () => {
  it("SampleFormModal 在 en 下渲染英文标题/字段/按钮", () => {
    setLocale("en");
    render(
      <SampleFormModal
        open
        mode="create"
        onSubmit={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByText("New Sample")).toBeTruthy();
    expect(screen.getByText("Sample Name")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("CalcReproductionCard 在 en 下渲染英文展开按钮", () => {
    setLocale("en");
    render(<CalcReproductionCard recordId="rec-1" />);
    expect(screen.getByRole("button", { name: "Formula Reproduction" })).toBeTruthy();
  });

  it("retestModeLabel 走六语目录，zh-CN 默认字面量不变", () => {
    expect(retestModeLabel("double")).toBe("双倍复验");
    setLocale("en");
    expect(retestModeLabel("double")).toBe("Double Retest");
  });
});
