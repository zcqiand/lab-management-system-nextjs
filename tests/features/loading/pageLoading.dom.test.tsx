// 内容区加载态（B6 批）—— 页面数据未到齐前整页 PageLoading，不渲染空壳。
//
// 工程设施测试：不挂 fn ID（fn.ts 纪律）。网络全 mock（msw node server +
// delay('infinite') 制造 pending），不连真后端：
//   - pending：断言 data-testid="page-loading" 在场、页面真实内容不可见
//   - resolve（resetHandlers 后重挂载）：内容可见、加载态消失
//   - SummaryPage 门控测试已收敛到 summaryLoadingGating.dom.test.tsx
//     （2026-11-28 仪表盘退役批：I01/I05 摘除后 stats 单源，不再在此重复）
import { describe, it, expect, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../setup.dom";

// 内存饥饿下（--all 连跑 / dev server 共存）jsdom 环境启动可超 10s——
// probe14 同款：文件级放宽，不动断言（2026-11-04 两轮 --all 实证指纹）。
vi.setConfig({ testTimeout: 60_000 });

// ReceiptDetailPage 用 next/navigation 的 useParams 取路由参数：
// vi.hoisted 提供可变 mockParams，用例内改值构造「无 id」场景（B6 修复 R1）。
const mockParams = vi.hoisted(() => ({ id: "" as string }));
vi.mock("next/navigation", () => ({
  useParams: () => mockParams,
}));

function mountWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function pendingGet(url: string) {
  return http.get(url, async () => {
    await delay("infinite");
    return HttpResponse.json({}, { status: 200 });
  });
}

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

describe("页面级加载态（PageLoading 门控）", () => {
  it("PageLoading 组件渲染加载标记（testid + 文案）", async () => {
    const { PageLoading } = await import("@/components/app/page-loading");
    render(<PageLoading />);
    expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    expect(screen.getByText("加载中…")).toBeInTheDocument();
  });

  it("ContractsPage：fetch pending 时数据区加载态、表壳不先渲染（chrome 恒渲染）；resolve 后内容可见", async () => {
    // REQ-2026-040 T3 翻转后：chrome（标题/筛选条）恒渲染，数据区（表格）由
    // isFetching 门控——pending 期间 page-loading 可见、标题可见、表头不可见
    server.use(pendingGet("*/api/contracts"));
    const { default: ContractsPage } = await import("@/app/(console)/contracts/page");
    mountWithQuery(<ContractsPage />);
    await waitFor(
      () => {
        expect(screen.getByTestId("page-loading")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(screen.getByText("合同管理")).toBeInTheDocument();
    expect(screen.queryByText("合同编号")).not.toBeInTheDocument();

    // resolve：撤掉 pending 覆盖 → 重挂载走默认 msw handlers → 内容可见
    //（chrome 标题恒渲染不作数据到达信号——等数据区表头）
    cleanup();
    server.resetHandlers();
    mountWithQuery(<ContractsPage />);
    await waitFor(
      () => {
        expect(screen.getAllByText("合同编号").length).toBeGreaterThan(0);
      },
      { timeout: 3000 },
    );
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("ReceiptDetailPage：路由无 id 时不得永久卡在整页加载态（B6 修复 R1）", async () => {
    // RED（改前）：loading 初值 true 且 fetchReceipt 在 !id 时早退不落定 → 永久 PageLoading
    mockParams.id = "";
    const { ReceiptDetailPage } = await import("@/features/receipts/ReceiptDetailPage");
    render(<ReceiptDetailPage />);
    await waitFor(
      () => {
        expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });
});
