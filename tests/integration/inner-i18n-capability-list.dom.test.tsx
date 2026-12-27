// 六语内页波 B2a-ii（2026-12-27，Phase 1 UI chrome）：检测能力列表页/界面列表/关联管理器/计算方法/技术要求词条与接线。
// 工程设施测试（不挂功能 ID）：默认 zh-CN 保持既有字面量；切 en 后即时重译。
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DEFAULT_LOCALE, setLocale, t } from "@/i18n";
import { AssociationManager } from "@/features/inspection-capability/AssociationManager";

beforeEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
});

afterEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
});

describe("六语内页波 B2a-ii：词目录", () => {
  it("assoc/capList/iface/calcMethod/techReq 键在 en 下可用", () => {
    setLocale("en");
    expect(t("assoc.add")).toBe("Add");
    expect(t("capList.delete.title", { name: t("cap.specialty") })).toBe(
      "Delete Inspection Specialty",
    );
    expect(t("iface.newTitle", { label: t("preview.paramLabel") })).toBe(
      "New Parameter Interface",
    );
    expect(t("calcMethod.title")).toBe("Calculation Method");
    expect(t("techReq.title")).toBe("Technical Requirements");
    expect(t("common.pageOf", { page: 1, totalPages: 3 })).toBe("Page 1 / 3");
  });
});

describe("六语内页波 B2a-ii：组件", () => {
  it("AssociationManager 未知端点报错与 add 按钮走六语目录", async () => {
    setLocale("en");
    render(
      <AssociationManager
        ariaLabel="Linked Test Parameters"
        endpoint="/__unknown__"
        parentParam="parentCode"
        parentCode="P1"
        targetLabel="Test Parameter"
        targetEndpoint="/inspection-parameters"
        targetParam="inspectionParameterCode"
        targetValueKey="code"
        targetTextKey="name"
      />,
    );
    expect(await screen.findByText("Unknown link endpoint: /__unknown__")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
    expect(screen.getByText("No links")).toBeTruthy();
  });

  it("AssociationManager zh-CN 保持既有字面量", () => {
    render(
      <AssociationManager
        ariaLabel="关联检测参数"
        endpoint="/__unknown__"
        parentParam="parentCode"
        parentCode="P1"
        targetLabel="检测参数"
        targetEndpoint="/inspection-parameters"
        targetParam="inspectionParameterCode"
        targetValueKey="code"
        targetTextKey="name"
      />,
    );
    expect(screen.getByRole("button", { name: "添加" })).toBeTruthy();
  });
});
