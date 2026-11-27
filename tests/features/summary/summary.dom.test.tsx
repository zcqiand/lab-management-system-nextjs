// M05.F01 fnTest — SummaryPage 仪表盘（/summary 与 /dashboard 共用页）
//
// 验证 SummaryPage：
//   I02 仪表盘容器锚点
//   I03 核心指标卡（3 个 metric card + 各 detail）
//   I04 任务状态漏斗（6 段）
//   I05 见证取样跟踪 / I01 试验报告汇总表 UI 退役（2026-11-28 用户指令：仪表盘
//     只留 I03+I04）——退役断言为 plain it() 工程设施测试（fn.ts 纪律：absence
//     不得挂 fn ID）；功能树废弃走 tree-change 人批。
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SummaryPage } from "@/features/summary/SummaryPage";
import { fnTest } from "../../fn";
import { server } from "../../setup.dom";

// 完整 stats 形状（vendor msw 真 handler 对空 fixtures 返回全零形状同款），
// 供 per-test 覆盖注入 witnessStats 等扩展字段。
function fullStats(overrides: Record<string, unknown> = {}) {
  return {
    contractCount: 3,
    receiptCount: 2,
    sampleCount: 4,
    reportCountByStatus: { draft: 0, reviewing: 0, issued: 0 },
    pendingTaskCount: 0,
    todayTestCount: 0,
    qualifiedRateByMaterial: {
      concrete: { total: 0, pass: 0, rate: 0 },
      rebar: { total: 0, pass: 0, rate: 0 },
      sand: { total: 0, pass: 0, rate: 0 },
    },
    reportOutputByStatus: { generated: 0, pending: 0, issued: 0 },
    funnelByStage: {
      pending_collect: 0,
      received: 0,
      testing: 0,
      reporting: 0,
      reviewing: 0,
      issued: 0,
    },
    ...overrides,
  };
}

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SummaryPage />
    </QueryClientProvider>,
  );
}

describe("M05.F01 试验报告汇总表 + 仪表盘", () => {
  fnTest(
    ["M05.F01.I02"],
    "data-fn=M05.F01.I02 锚点存在（仪表盘容器，包裹 I03/I04 两区块）",
    async () => {
      const { container } = mount();
      // B6 加载态：整页 PageLoading 门控后，锚点随数据一起出现 → waitFor 断言
      await waitFor(() => {
        const root = container.querySelector('[data-fn="M05.F01.I02"]');
        expect(root).not.toBeNull();
      });
    },
  );

  fnTest(
    ["M05.F01.I03"],
    "data-fn=M05.F01.I03 锚点 + 3 张核心指标卡（今日试验/报告产出/合格率）",
    async () => {
      mount();
      const section = await waitFor(() => {
        const el = document.querySelector('[data-fn="M05.F01.I03"]');
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      expect(section.textContent).toContain("核心指标");
      // 3 张卡片
      expect(screen.getByTestId("metric-today-tests")).toBeInTheDocument();
      expect(screen.getByTestId("metric-output")).toBeInTheDocument();
      expect(screen.getByTestId("metric-qualified-rate")).toBeInTheDocument();
      // 等 stats 拉回后，detail 子节点出现
      await waitFor(() => {
        expect(screen.getByTestId("metric-output-detail")).toBeInTheDocument();
      });
      expect(screen.getByTestId("metric-output-detail").textContent).toContain("已签发");
      expect(screen.getByTestId("metric-qualified-detail")).toBeInTheDocument();
    },
  );

  fnTest(["M05.F01.I04"], "data-fn=M05.F01.I04 锚点 + 6 段任务状态漏斗", async () => {
    // B1 后 vendor canned 无种子面 → 默认 stats 全零，FunnelChart 渲染
    // funnel-empty（B6 语义）。漏斗有段渲染需要非零计数 → per-test 注入。
    server.use(
      http.get("*/api/summary/stats", () =>
        HttpResponse.json(
          fullStats({
            funnelByStage: {
              pending_collect: 3,
              received: 2,
              testing: 2,
              reporting: 1,
              reviewing: 1,
              issued: 1,
            },
          }),
        ),
      ),
    );
    mount();
    const section = await waitFor(() => {
      const el = document.querySelector('[data-fn="M05.F01.I04"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(section.textContent).toContain("试验任务状态");
    // 等 stats 拉回
    await waitFor(() => {
      expect(screen.getByTestId("funnel-bars")).toBeInTheDocument();
    });
    // 6 段全部渲染
    const stages = [
      "pending_collect",
      "received",
      "testing",
      "reporting",
      "reviewing",
      "issued",
    ];
    for (const s of stages) {
      expect(screen.getByTestId(`funnel-stage-${s}`)).toBeInTheDocument();
    }
    // 漏斗容器显示中文标签
    const funnelEl = screen.getByTestId("funnel-bars");
    expect(funnelEl.textContent).toContain("待取样");
    expect(funnelEl.textContent).toContain("已收样");
    expect(funnelEl.textContent).toContain("试验中");
    expect(funnelEl.textContent).toContain("报告编制");
    expect(funnelEl.textContent).toContain("待审核");
    expect(funnelEl.textContent).toContain("已签发");
  });

  it("见证取样跟踪（I05）UI 退役：标题与区块不得渲染（2026-11-28 用户指令）", async () => {
    // 退役断言不挂 fn ID（fn.ts 纪律：absence 不得挂锚）；树废弃走 tree-change 人批
    const { container } = mount();
    // 等页面内容出现（I02 锚随门控一起出现），再断言两块退役
    await waitFor(() => {
      const root = container.querySelector('[data-fn="M05.F01.I02"]');
      expect(root).not.toBeNull();
    });
    expect(screen.queryByText("见证取样跟踪")).toBeNull();
    expect(screen.queryByTestId("witness-tracking")).toBeNull();
  });

  it("试验报告汇总表（I01）UI 退役：标题/类别筛选/表格不得渲染（2026-11-28 用户指令）", async () => {
    // 退役断言不挂 fn ID（fn.ts 纪律：absence 不得挂锚）；树废弃走 tree-change 人批
    const { container } = mount();
    await waitFor(() => {
      const root = container.querySelector('[data-fn="M05.F01.I02"]');
      expect(root).not.toBeNull();
    });
    expect(screen.queryByText("试验报告汇总表")).toBeNull();
    expect(screen.queryByTestId("summary-table-section")).toBeNull();
    expect(screen.queryByTestId("summary-category-select")).toBeNull();
    expect(screen.queryByTestId("summary-table")).toBeNull();
  });
});
