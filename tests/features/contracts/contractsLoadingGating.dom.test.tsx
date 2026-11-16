// REQ-2026-040 T3 contracts 列表加载态翻转——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §2/§3：
//  - 门控条件 isFetching（含后台 refetch——Review Focus 已裁此为预期行为）：首载
//    isLoading 与删除后 invalidate 引发的 isFetching 期间数据区一律 PageLoading，
//    旧行不可见；chrome（标题/筛选条）恒渲染；
//  - :146 行内 isFetching 提示条随整区门控撤除；
//  - 规约 5：error 分支用 useQuery isError 显示既有错误条样式，不停在加载态。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，loadingGating.dom.test 同款）。
// 网络全 mock（msw node server + delay('infinite') 制造 pending），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../setup.dom";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

type FetchMode = "ok" | "hold" | "error";

function mountWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const contractRow = (id: string, code: string) => ({
  id,
  tenantId: "t-test",
  contractCode: code,
  clientUnit: "委托单位甲",
  projectName: "工程项目甲",
  constructionUnit: "施工单位甲",
  witnessUnit: "见证单位甲",
  witness: "见证人甲",
  status: "active" as const,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

describe("ContractsPage 加载态翻转（REQ-2026-040 T3）", () => {
  const mode = { value: "ok" as FetchMode };
  // 可放行挂起（T7 R4 在位恢复用例：挂住 refetch 再放行——delay('infinite')
  // 不可中途放行，段3「在位恢复」需同一次挂起拉取可解；sampleLoadingGating 同款）
  const getGate: { hold: boolean; release: (() => void) | null } = {
    hold: false,
    release: null,
  };

  beforeEach(() => {
    cleanup();
    mode.value = "ok";
    getGate.hold = false;
    getGate.release = null;
    server.use(
      http.get("*/api/contracts", async ({ request }) => {
        if (getGate.hold) {
          await new Promise<void>((resolve) => {
            getGate.release = resolve;
          });
        }
        if (mode.value === "hold") {
          await delay("infinite");
        }
        if (mode.value === "error") {
          return HttpResponse.json({ message: "boom" }, { status: 500 });
        }
        const status = new URL(request.url).searchParams.get("status");
        const items =
          status === "archived"
            ? [contractRow("c-2", "CT-B")]
            : [contractRow("c-1", "CT-A")];
        return HttpResponse.json({
          items,
          page: 1,
          pageSize: 20,
          total: items.length,
        });
      }),
      http.delete("*/api/contracts/c-1", () => new HttpResponse(null, { status: 204 })),
    );
  });

  afterEach(() => {
    getGate.release?.(); // 放行可能仍挂着的拉取，避免悬挂请求跨用例
    cleanup();
    server.resetHandlers();
    vi.restoreAllMocks();
  });

  it("首载 isLoading 期间 chrome 标题先渲染、数据区 PageLoading 表壳不先渲染；数据到才渲染", async () => {
    mode.value = "hold";
    const { default: ContractsPage } = await import("@/app/(console)/contracts/page");
    mountWithQuery(<ContractsPage />);
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.getByText("合同管理")).toBeInTheDocument(); // chrome 恒渲染
    expect(screen.queryByText("合同编号")).not.toBeInTheDocument(); // 数据区（表壳）不渲染

    // 放行 + 重挂载：数据到才渲染数据区
    mode.value = "ok";
    cleanup();
    mountWithQuery(<ContractsPage />);
    expect(await screen.findByText("CT-A")).toBeTruthy();
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("删除成功后 invalidate refetch（isFetching）期间数据区 PageLoading 且旧行不可见", async () => {
    const { default: ContractsPage } = await import("@/app/(console)/contracts/page");
    mountWithQuery(<ContractsPage />);
    await screen.findByText("CT-A"); // 首载行已渲染

    // 删除走 confirm；DELETE 放行后 onSuccess invalidate → GET refetch 挂 pending：
    // isFetching 门控必须翻数据区到加载态，旧行不可见（B6 行内「加载中…」提示条已撤）
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mode.value = "hold";
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.queryByText("CT-A")).toBeNull();
    // 行内「加载中…」提示条已随整区门控撤除：Card 整体不渲染（上方 CT-A null 已证）
  });

  it("error 分支：列表加载失败错误条可见（role=alert），不停在加载态", async () => {
    mode.value = "error";
    const { default: ContractsPage } = await import("@/app/(console)/contracts/page");
    mountWithQuery(<ContractsPage />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
    expect(screen.queryByText("CT-A")).toBeNull();
  });

  it("在位恢复三段：数据在位→refetch isFetching 门控→恢复渲染且行数正确（T7 R4/M-13）", async () => {
    const { default: ContractsPage } = await import("@/app/(console)/contracts/page");
    mountWithQuery(<ContractsPage />);
    await screen.findByText("CT-A"); // 段1：数据在位（首载已渲染）

    // 段2：切状态筛选触发新 query key refetch（getGate 受控挂起）——isFetching
    // 门控翻加载态，旧行不可见（数据在位不豁免门控）
    getGate.hold = true;
    fireEvent.change(screen.getByDisplayValue("全部状态"), {
      target: { value: "archived" },
    });
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.queryByText("CT-A")).toBeNull();

    // 段3：放行同一挂起拉取恢复——archived 筛选下渲染 CT-B，
    // 行数正确（表头 1 行 + 数据 1 行）
    getGate.hold = false;
    getGate.release?.();
    expect(await screen.findByText("CT-B")).toBeTruthy();
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
    expect(screen.queryByText("CT-A")).toBeNull();
    expect(screen.getAllByRole("row")).toHaveLength(2);
  });
});
