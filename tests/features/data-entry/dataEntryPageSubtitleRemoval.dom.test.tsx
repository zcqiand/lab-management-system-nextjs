import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { installShapeAdapters } from "../../helpers/seed";
import DataEntryPage from "@/features/data-entry/DataEntryPage";

// 内存饥饿下 jsdom 启动可超 10s——loadingGating 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// DataEntryPage → FlowStagePage 用 next/navigation 的 useRouter——
// jsdom 无 AppRouter context，mock 掉（本测试只保 render 不炸，不点导航）。
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

// 录入页副标题摘除钉（2026-12-02 修复批 ④，工程钉不挂 fn ID——批R55 hint
// 摘除同款纪律）：用户验收要求摘除 FlowStagePage 的开发期提示文案
// 「录入各样品各项检测参数的检测结果，并人工评定单项合格/不合格」。
// 断言面：页面正常渲染（列表行出锚点）且该文案不再出现。
const REMOVED_HINT = "录入各样品各项检测参数的检测结果，并人工评定单项合格/不合格";

const MOCK_RECEIPT = {
  id: "r-hint",
  tenantId: "TENANT-001",
  commissionCode: "C-2026-HINT",
  commissionDate: "2026-07-01",
  categoryCode: "steel",
  contractId: "c1",
  reportCode: "R-HINT",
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

beforeEach(() => {
  cleanup();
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
});

describe("数据录入页副标题摘除（2026-12-02 修复批 ④）", () => {
  it("页面正常渲染且开发期副标题文案不再出现", async () => {
    const { container } = render(<DataEntryPage />);
    // 渲染自证：列表行「录入结果」锚点/行内容出现（页面真的渲染到了列表态）
    await waitFor(() => {
      expect(container.querySelector('[data-fn="M03.F03.I01"]')).not.toBeNull();
    });
    // 摘除钉：副标题文案在全文档任何位置都不出现
    expect(screen.queryByText(REMOVED_HINT)).toBeNull();
  });
});
