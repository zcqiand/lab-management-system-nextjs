// SummaryPage 加载态门控（stats 单源）——2026-11-28 仪表盘退役批后 SummaryPage
// 只包 DashboardOverviewPanel（I03 核心指标 + I04 任务状态），数据源只剩
// GET /api/summary/stats（原三源 report-names/stats/summary 随 I01 汇总表 UI
// 退役收敛为单源）。门控语义（B6 → REQ-2026-040 一脉）：
//  - stats 未到 → 整页 PageLoading，不渲染空壳；
//  - stats 失败 → 错误条（role=alert）解除门控，不永久卡加载态（B6 修复 R1
//    「失败也算落定」语义保留）。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，contractsLoadingGating 同款）。
// 自含 mock 世界：端点 per-test 覆盖，不依赖 shared/seeds 行集。
import { describe, it, expect, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { server } from "../../setup.dom";
import { SummaryPage } from "@/features/summary/SummaryPage";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// 完整 stats 形状（vendor msw 真 handler 对空 fixtures 返回全零形状同款）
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

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
});

describe("SummaryPage 加载态门控（stats 单源）", () => {
  it("stats 源未到即整页 PageLoading；到齐才显示界面", async () => {
    server.use(
      http.get("*/api/summary/stats", async () => {
        await delay("infinite");
        return HttpResponse.json(statsPayload());
      }),
    );
    render(<SummaryPage />);
    await waitFor(
      () => {
        expect(screen.getByTestId("page-loading")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(screen.queryByText("核心指标")).not.toBeInTheDocument();

    // resolve：撤掉 pending 覆盖 → 重挂载走默认 msw handlers → 内容可见
    cleanup();
    server.resetHandlers();
    server.use(http.get("*/api/summary/stats", () => HttpResponse.json(statsPayload())));
    render(<SummaryPage />);
    await waitFor(
      () => {
        expect(screen.getByText("核心指标")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("stats 源失败后错误条解除门控，不得永久卡在整页加载态（B6 修复 R1 语义保留）", async () => {
    // RED（改前，三源时代）：stats 失败走共享 error 解除门控；切 categoryCode 时
    // 汇总表 effect 开头 setError(null) 清掉 error，stats 已失败永不重试仍 null
    // → 门控恒真 → 永卡（单源化后汇总表 effect 不复存在，本用例钉「失败也算落定」
    // 不回退）
    server.use(
      http.get("*/api/summary/stats", () =>
        HttpResponse.json({ message: "stats unavailable" }, { status: 500 }),
      ),
    );
    render(<SummaryPage />);
    await waitFor(
      () => {
        expect(screen.getByRole("alert")).toBeTruthy();
      },
      { timeout: 3000 },
    );
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });
});
