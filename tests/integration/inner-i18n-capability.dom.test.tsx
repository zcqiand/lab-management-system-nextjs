// 六语内页波 B2a（2026-12-27，Phase 1 UI chrome）：检测能力维护词条与组件接线（预览弹窗/能力表单/两级树）。
// 工程设施测试（不挂功能 ID）：默认 zh-CN 保持既有字面量；切 en 后即时重译。
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DEFAULT_LOCALE, setLocale, t } from "@/i18n";
import { InspectionCapabilityFormModal } from "@/features/inspection-capability/InspectionCapabilityFormModal";
import { buildPreviewProps } from "@/features/inspection-capability/previewSampleMock";

beforeEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
});

afterEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
});

describe("六语内页波 B2a：能力维护词目录", () => {
  it("preview/cap/tree 键在 en 下可用", () => {
    setLocale("en");
    expect(t("preview.paramLabel")).toBe("Parameter Interface");
    expect(t("preview.noSpecimen")).toBe("No sample interface bound");
    expect(t("cap.new.specialties")).toBe("New Inspection Specialty");
    expect(t("cap.edit.standards")).toBe("Edit Inspection Standard");
    expect(t("tree.noObjects")).toBe("No inspection objects");
  });
});

describe("六语内页波 B2a：组件", () => {
  it("InspectionCapabilityFormModal 在 en 下渲染英文标题/字段/按钮", () => {
    setLocale("en");
    render(
      <InspectionCapabilityFormModal
        resource="specialties"
        open
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );
    expect(screen.getByText("New Inspection Specialty")).toBeTruthy();
    expect(screen.getByText("Name")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("buildPreviewProps 缺省参数名走六语目录，zh-CN 默认字面量不变", () => {
    expect(buildPreviewProps({}).parameter.name).toBe("预览参数");
    setLocale("en");
    expect(buildPreviewProps({}).parameter.name).toBe("Preview Parameter");
  });
});
