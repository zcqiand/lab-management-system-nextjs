// refdata-i18n en 残留收口③：FlowStagePage 列表孪生列接线 dom 测试。
// 五语 tour 截图实付（2026-12-30）：receipts/data-entry 两页的 Test Category /
// Received By 列裸基列渲染（sample_receipts 表 test_category_i18n/
// received_by_i18n 已有 en 数据 350/1225）。report_name 经 reportNames 字典——
// 该域孪生列挂账另批，本测试只钉 sample_receipts 自有孪生列。
// 本测试钉住：testCategory/receivedBy 经 pickI18n 按 locale 取孪生值。
// 工程设施测试，不挂业务 fn ID。网络全 mock（msw node server），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { server } from "../../setup.dom";
import { installShapeAdapters } from "../../helpers/seed";
import { setLocale, DEFAULT_LOCALE } from "@/i18n";
import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";

vi.setConfig({ testTimeout: 60_000 });

// FlowStagePage 用 next/navigation 的 useRouter（查看详情跳 /receipts/:id）——
// jsdom 无 AppRouter context，mock 掉（本测试不点查看详情，只保 render 不炸）。
// 形状照 FlowStagePage.dom.test.tsx 正典。
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const receiptRow = {
  id: "rc-1",
  contractId: "c-1",
  categoryCode: "RN01",
  commissionCode: "WS-2026-F0001",
  commissionDate: "2026-07-21",
  testCategory: "见证取样",
  testCategoryI18n: { en: "Witness sampling" },
  receivedBy: "收样员甲",
  receivedByI18n: { en: "Receiver A" },
  flowStatus: "receiving",
};

describe("FlowStagePage 列表孪生列接线（refdata-i18n en 残留收口③）", () => {
  beforeEach(() => {
    cleanup();
    installShapeAdapters(server);
    server.use(
      http.get("*/api/receipts", () =>
        HttpResponse.json({ items: [receiptRow], total: 1 }),
      ),
      http.get("*/api/report-names", () =>
        HttpResponse.json({
          items: [{ id: "rn1", code: "RN01", name: "报告类别甲", sortOrder: 0 }],
        }),
      ),
      http.get("*/api/contracts", () => HttpResponse.json({ items: [], total: 0 })),
    );
  });

  afterEach(() => {
    cleanup();
    setLocale(DEFAULT_LOCALE);
  });

  it("locale=en：Test Category / Received By 渲染英文孪生", async () => {
    setLocale("en");
    const { container } = render(
      <FlowStagePage
        title="接样管理"
        stage="receiving"
        submitLabel="提交"
        dataFn="M03.F01.I01"
        filterDataFn="M03.F01.I06"
        viewDataFn="M03.F09.I01"
        actionDataFn="M03.F01.I02"
      />,
    );

    await waitFor(() => {
      expect(container.querySelector("tbody tr")).not.toBeNull();
    });
    expect(screen.getByText("Witness sampling")).toBeTruthy();
    expect(screen.getByText("Receiver A")).toBeTruthy();
    expect(screen.queryByText("见证取样")).toBeNull();
    expect(screen.queryByText("收样员甲")).toBeNull();
  });

  it("zh-CN：基列直出（孪生无 zh-CN 键天然回落）", async () => {
    setLocale("zh-CN");
    const { container } = render(
      <FlowStagePage
        title="接样管理"
        stage="receiving"
        submitLabel="提交"
        dataFn="M03.F01.I01"
        filterDataFn="M03.F01.I06"
        viewDataFn="M03.F09.I01"
        actionDataFn="M03.F01.I02"
      />,
    );

    await waitFor(() => {
      expect(container.querySelector("tbody tr")).not.toBeNull();
    });
    expect(screen.getByText("见证取样")).toBeTruthy();
    expect(screen.getByText("收样员甲")).toBeTruthy();
    expect(screen.queryByText("Witness sampling")).toBeNull();
  });
});
