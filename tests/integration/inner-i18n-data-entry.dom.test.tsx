// 六语内页波 B2b（2026-12-27，Phase 1 UI chrome）：数据录入域（DataEntryPage / DynamicFormRenderer / useCalcEvaluate / ReportPreviewModal）词条与接线。
// 工程设施测试（不挂功能 ID）：默认 zh-CN 保持既有字面量；切 en 后即时重译。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../setup.dom";
import { installShapeAdapters } from "../helpers/seed";
import { DEFAULT_LOCALE, setLocale, t } from "@/i18n";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import { ReportPreviewModal } from "@/features/data-entry/ReportPreviewModal";
import DataEntryPage from "@/features/data-entry/DataEntryPage";
import type { InspectionParameter } from "@/api/endpoints/model";

// 内存饥饿下 jsdom 启动可超 10s——data-entry 域测试同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// DataEntryPage → FlowStagePage 用 next/navigation 的 useRouter
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const MOCK_RECEIPT = {
  id: "r-b2b",
  tenantId: "TENANT-001",
  commissionCode: "C-2026-B2B",
  commissionDate: "2026-07-01",
  categoryCode: "steel",
  contractId: "c1",
  reportCode: "R-B2B",
  testCategory: "钢筋",
  receivedBy: "张三",
  result: "pass" as const,
  flowStatus: "data_entry" as const,
  sampleSource: "client",
  flowHistory: [],
  lastSubmittedBy: "",
  createdAt: "",
  updatedAt: "",
};

const param = (): InspectionParameter =>
  ({
    id: "IP-B2B",
    code: "IP-B2B",
    name: "测试参数",
    unit: "MPa",
    sourceType: "official",
    sortOrder: 1,
    createdAt: "",
    updatedAt: "",
  }) as InspectionParameter;

beforeEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
  installShapeAdapters(server);
  server.use(
    http.get("*/api/receipts", () =>
      HttpResponse.json({ items: [MOCK_RECEIPT], total: 1 }),
    ),
  );
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  setLocale(DEFAULT_LOCALE);
});

describe("六语内页波 B2b：词目录", () => {
  it("dataEntry/dynamicForm/reportPreview/calc 键 zh-CN 原字面量且 en 可用", () => {
    expect(t("dataEntry.title")).toBe("数据录入");
    expect(t("dataEntry.submit")).toBe("提交审核");
    expect(t("dataEntry.entryResult")).toBe("录入结果");
    expect(t("dynamicForm.resultPlaceholder")).toBe("录入检测结果");
    expect(t("reportPreview.title")).toBe("报告预览");
    expect(t("reportPreview.iframePreviewTitle")).toBe("报告预览 PDF");
    expect(t("reportPreview.error.printUnreachable")).toBe("打印服务不可达");
    expect(t("reportPreview.error.templateUnregistered")).toBe("模板未登记");
    expect(t("calc.unreachable")).toBe("计算服务不可达");

    setLocale("en");
    expect(t("dataEntry.title")).toBe("Data Entry");
    expect(t("dataEntry.entryResult")).toBe("Enter Results");
    expect(t("dataEntry.modalTitle", { code: "C-1" })).toBe("Enter Test Results — C-1");
    expect(t("dynamicForm.resultPlaceholder")).toBe("Enter test result");
    expect(t("dynamicForm.techReqLabel", { unit: " (MPa)" })).toBe(
      "Technical requirement (MPa):",
    );
    expect(t("dynamicForm.unrated")).toBe("Not rated");
    expect(t("reportPreview.title")).toBe("Report Preview");
    expect(t("reportPreview.error.printUnreachable")).toBe("Print service unreachable");
    expect(t("calc.failedWithCode", { code: "E1" })).toBe("Calculation failed (E1)");
  });
});

describe("六语内页波 B2b：组件", () => {
  it("DynamicFormRenderer 通用采集卡 en 下走六语目录，zh-CN 保持原字面量", async () => {
    const props = {
      parameter: param(),
      record: undefined,
      sampleId: "s1",
      standards: [],
      stdParams: [],
      techReqs: [],
      config: undefined,
      onChange: vi.fn(),
    };
    render(<DynamicFormRenderer {...props} />);
    expect(screen.getByPlaceholderText("录入检测结果")).toBeTruthy();
    expect(screen.getByText("技术要求 (MPa)：")).toBeTruthy();
    expect(screen.getByText("未录入")).toBeTruthy();

    setLocale("en");
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Enter test result")).toBeTruthy();
    });
    expect(screen.getByText("Technical requirement (MPa):")).toBeTruthy();
    expect(screen.getByText("Not entered")).toBeTruthy();
    expect(screen.getByLabelText("Technical requirement")).toBeTruthy();
  });

  it("DataEntryPage en 下页面标题与行操作重译", async () => {
    setLocale("en");
    const { container } = render(<DataEntryPage />);
    await waitFor(() => {
      expect(container.querySelector('[data-fn="M03.F03.I01"]')).not.toBeNull();
    });
    expect(screen.getByRole("heading", { name: "Data Entry" })).toBeTruthy();
    expect(screen.getByText("Enter Results")).toBeTruthy();
  });

  it("ReportPreviewModal en 下标题与无模板提示重译", async () => {
    server.use(
      http.get("*/api/report-names", () =>
        HttpResponse.json({
          items: [
            { id: "rn-b2b", code: "RN-B2B-NOTPL", name: "无模板类别", sortOrder: 0 },
          ],
          page: 1,
          pageSize: 200,
          total: 1,
        }),
      ),
    );
    const receipt = {
      id: "rc-b2b-1",
      commissionCode: "WT-B2B-001",
      categoryCode: "RN-B2B-NOTPL",
    } as never;
    setLocale("en");
    render(<ReportPreviewModal open receipt={receipt} onClose={() => {}} />);
    expect(screen.getByText("Report Preview")).toBeTruthy();
    expect(
      await screen.findByText(/No report template is available/, {}, { timeout: 10_000 }),
    ).toBeTruthy();
  });
});
