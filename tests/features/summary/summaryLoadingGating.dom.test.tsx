// REQ-2026-040 T4 SummaryPage 三源加载态翻转——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §2/§3：
//  - 三源（报告名称/仪表盘 stats/汇总表）ready 聚合门控翻转：任一源 refetch（切
//    报告类别）期间整页 PageLoading，旧数字/旧表不可见（B6 出过数据后 refetch
//    不再整页回退的行为翻转；stats 落定位 statsReady 失败也算落定的 B6 修复 R1
//    语义保留，不回退）；
//  - 规约 5：error 分支用既有错误条样式（补 role=alert），不停在加载态。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，contractsLoadingGating 同款）。
// 自含 mock 世界：三端点 per-test 覆盖，不依赖 shared/seeds 行集（三态 handler
// 需要精确控制放行时机）。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { server } from "../../setup.dom";
import { SummaryPage } from "@/features/summary/SummaryPage";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

type FetchMode = "ok" | "hold" | "error";

// 完整 stats 形状（vendor msw 真 handler 对空 fixtures 返回全零形状同款，summary.dom.test 全零面之外给非零便于断言旧数字）
function statsPayload() {
  return {
    contractCount: 1,
    receiptCount: 2,
    sampleCount: 3,
    reportCountByStatus: { draft: 0, reviewing: 1, issued: 2 },
    pendingTaskCount: 1,
    todayTestCount: 5,
    qualifiedRateByMaterial: {
      concrete: { total: 2, pass: 1, rate: 0.5 },
      rebar: { total: 0, pass: 0, rate: 0 },
      sand: { total: 0, pass: 0, rate: 0 },
    },
    reportOutputByStatus: { generated: 4, pending: 1, issued: 2 },
    funnelByStage: {
      pending_collect: 1,
      received: 1,
      testing: 1,
      reporting: 0,
      reviewing: 0,
      issued: 0,
    },
  };
}

describe("SummaryPage 三源加载态翻转（REQ-2026-040 T4）", () => {
  const mode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    mode.value = "ok";
    server.use(
      http.get("*/api/report-names", () =>
        HttpResponse.json({
          items: [
            {
              id: "RN-101",
              code: "RN-101",
              name: "水泥",
              summaryName: "水泥试验报告汇总表",
            },
          ],
          total: 1,
          page: 1,
          pageSize: 200,
        }),
      ),
      http.get("*/api/summary/stats", () => HttpResponse.json(statsPayload())),
      http.get("*/api/summary", async ({ request }) => {
        if (mode.value === "hold") {
          await delay("infinite");
        }
        if (mode.value === "error") {
          return HttpResponse.json({ message: "boom" }, { status: 500 });
        }
        const code = new URL(request.url).searchParams.get("categoryCode");
        if (code === "RN-101") {
          return HttpResponse.json({
            summaryName: "水泥试验报告汇总表",
            columns: [{ key: "code", label: "编码" }],
            rows: [{ code: "S-2026-001" }],
          });
        }
        return HttpResponse.json({
          summaryName: "试验报告汇总表",
          columns: [{ key: "code", label: "编码" }],
          rows: [{ code: "S-2026-000" }],
        });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
    vi.restoreAllMocks();
  });

  it("汇总表源 refetch 期间整页 PageLoading 且旧数字/旧表不可见；数据到才渲染", async () => {
    render(<SummaryPage />);
    // 首载三源到齐：表格与指标数字可见
    await screen.findByTestId("summary-table");
    await waitFor(() => {
      expect(screen.getByTestId("metric-output-detail")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();

    // 挂 pending 后切报告类别（汇总表源 refetch）：整页必须翻回加载态，
    // 旧表与旧指标数字不可见（B6 出过数据后 refetch 不回退的行为已翻转）
    mode.value = "hold";
    fireEvent.change(screen.getByTestId("summary-category-select"), {
      target: { value: "RN-101" },
    });
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("summary-table")).toBeNull(); // 旧表不可见
    expect(screen.queryByTestId("metric-output-detail")).toBeNull(); // 旧指标数字不可见

    // 放行 + 重挂载：三源到齐后切类别直达 → 水泥表渲染、加载态消失
    mode.value = "ok";
    cleanup();
    render(<SummaryPage />);
    const select = await screen.findByTestId("summary-category-select");
    fireEvent.change(select, { target: { value: "RN-101" } });
    expect(await screen.findByText("水泥试验报告汇总表")).toBeTruthy();
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("error 分支：汇总表加载失败错误条可见（role=alert），不停在加载态", async () => {
    mode.value = "error";
    render(<SummaryPage />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
    expect(screen.queryByTestId("summary-table")).toBeNull();
  });
});
