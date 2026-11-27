// landing 仪表盘（2026-11-27 用户需求）：`/` 首页由 dev-info 接线说明页换成
// 仪表盘面板——只保留 核心指标（M05.F01.I03）+ 任务状态（I04）两块，
// 不要「见证取样跟踪」（I05）与「试验报告汇总表」（I01）（用户截图圈除）。
//
// 工程设施测试：不挂新 fn ID（landing 替换不进 shared 树；区块锚点沿用既有
// M05.F01.I03/I04，trace 由既有 summary 测试承载）。网络全 mock。
import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../setup.dom";

// 完整 stats 形状（同 summary.dom.test.tsx fullStats）
function fullStats(overrides: Record<string, unknown> = {}) {
  return {
    contractCount: 3,
    receiptCount: 2,
    sampleCount: 4,
    reportCountByStatus: { draft: 0, reviewing: 0, issued: 0 },
    pendingTaskCount: 0,
    todayTestCount: 5,
    qualifiedRateByMaterial: {
      concrete: { total: 10, pass: 9, rate: 0.9 },
      rebar: { total: 8, pass: 7, rate: 0.875 },
      sand: { total: 6, pass: 6, rate: 1 },
    },
    reportOutputByStatus: { generated: 3, pending: 1, issued: 2 },
    funnelByStage: {
      pending_collect: 1,
      received: 2,
      testing: 3,
      reporting: 1,
      reviewing: 1,
      issued: 4,
    },
    ...overrides,
  };
}

function mountWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("landing 仪表盘面板（DashboardOverviewPanel）", () => {
  it("渲染 核心指标 + 任务状态 两块；不渲染 见证取样跟踪 / 试验报告汇总表", async () => {
    server.use(http.get("*/api/summary/stats", () => HttpResponse.json(fullStats())));
    const { DashboardOverviewPanel } =
      await import("@/features/summary/DashboardOverview");
    mountWithQuery(<DashboardOverviewPanel />);
    await waitFor(() => {
      expect(screen.getByText("核心指标")).toBeTruthy();
    });
    expect(screen.getByText("试验任务状态")).toBeTruthy();
    // 今日试验数真值上屏（stats 真拉不是死卡）
    expect(screen.getByTestId("metric-today-tests").textContent).toContain("5");
    // 用户圈除的两块不得出现
    expect(screen.queryByText("见证取样跟踪")).toBeNull();
    expect(screen.queryByText("试验报告汇总表")).toBeNull();
    // I03/I04 既有锚点保留（trace 不丢）
    expect(screen.getByTestId("dashboard-metrics")).toBeTruthy();
    expect(screen.getByTestId("dashboard-funnel")).toBeTruthy();
  });

  it("`/` 落地页渲染仪表盘面板（dev-info 接线说明页退役）", async () => {
    vi.mock("next/navigation", () => ({
      useSearchParams: () => new URLSearchParams(),
    }));
    vi.mock("@/components/app/sidebar-nav", () => ({
      useBackendMenus: () => ({ data: [] }),
    }));
    vi.mock("@/state/auth-context", () => ({
      useAuth: () => ({ token: "test-token" }),
    }));
    server.use(http.get("*/api/summary/stats", () => HttpResponse.json(fullStats())));
    const Page = (await import("@/app/(console)/page")).default;
    mountWithQuery(<Page />);
    await waitFor(() => {
      expect(screen.getByText("核心指标")).toBeTruthy();
    });
    // dev-info 接线说明页文案不得再出现在 landing
    expect(screen.queryByText(/lab 家族的/)).toBeNull();
    expect(screen.queryByText("环境状态")).toBeNull();
    // 仪表盘两块在场
    expect(screen.getByText("试验任务状态")).toBeTruthy();
    expect(screen.queryByText("见证取样跟踪")).toBeNull();
    expect(screen.queryByText("试验报告汇总表")).toBeNull();
  });
});
