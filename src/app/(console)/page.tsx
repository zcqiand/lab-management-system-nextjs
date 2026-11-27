"use client";

// `/` 首页：左 AppShell 拉 saas 菜单 + 右仪表盘面板（2026-11-27 用户需求：
// dev-info 接线说明页退役）。只保留 核心指标（M05.F01.I03）+ 任务状态（I04），
// 「见证取样跟踪」「试验报告汇总表」两块不进 landing（仍见 /dashboard 完整视图）。
//
// 守卫：未登录 → 跳 /login（SSO），由 (console)/layout.tsx 统一承接；
// 侧栏菜单选中态（?menu=）由 AppShell/SidebarNav 承载，本页不消费。

import { DashboardOverviewPanel } from "@/features/summary/DashboardOverview";

export default function Page() {
  return <DashboardOverviewPanel />;
}
