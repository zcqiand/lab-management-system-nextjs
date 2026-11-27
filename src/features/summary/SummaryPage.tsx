// M05.F01.I02 仪表盘容器 —— /summary 页（/dashboard 共用）。
//
// 2026-11-28 用户指令：见证取样跟踪（I05）与试验报告汇总表（I01）UI 从仪表盘
// 整体退役，只留 核心指标（I03）+ 任务状态（I04）。页面瘦身为 I02 锚容器包
// DashboardOverviewPanel（自拉 stats，加载态/错误条语义在面板内）。
// BFF /api/summary 路由与 lib/summary-witness 内核不动；功能树废弃走
// tree-change 人批（消费仓不单方面改树）。
import { DashboardOverviewPanel } from "@/features/summary/DashboardOverview";

export function SummaryPage() {
  return (
    // @entry M05.F01.I02 — 仪表盘容器（I03/I04 展示段在 DashboardOverview）
    // @entry M05.F01.I06 — 仪表盘统计基础端点（ADR-0033 阶段二自 M05.F02.I01 改挂）
    <div data-fn="M05.F01.I02">
      <DashboardOverviewPanel />
    </div>
  );
}
