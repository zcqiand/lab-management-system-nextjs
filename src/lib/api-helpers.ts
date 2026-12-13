// API route 共享 helpers —— 浏览器端 API routes（msw 模式同源代理）的公共层。
//
// 语义真相源是 tests/helpers/seed.ts 的 installShapeAdapters（REF 组件期望的
// 响应形状 + 过滤参数族）：dictCrud 裸数组 → {items,total}、junction 过滤、
// flow 完整流转语义。本文件把同一套语义下沉到 Next API route 层，供
// src/app/api/**/route.ts 复用（B1 Phase4 Task 13：fixtures 依赖已撤，流转
// helper 纯函数化，数据一律由调用方 route.ts 自行取数）。
import { NextResponse } from "next/server";

export const NOW = () => new Date().toISOString();

// 原 TENANT = "TENANT-001" 常量已删（2026-09-23 BFF 全域 token 化）：租户一律由
// requireTenant 从 Authorization Bearer JWT 的 tenant_id claim 解出（ADR-0019）。

export function pageOf<T>(items: T[], page = 1, pageSize = 20) {
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    total: items.length,
  };
}

export function num(v: string | null, dflt: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : dflt;
}

export function qp(req: Request): URLSearchParams {
  return new URL(req.url).searchParams;
}

export function notFound(msg: string) {
  return NextResponse.json({ code: "NOT_FOUND", message: msg }, { status: 404 });
}

export function badRequest(msg: string) {
  return NextResponse.json({ code: "BAD_REQUEST", message: msg }, { status: 400 });
}

export function noContent() {
  return new NextResponse(null, { status: 204 });
}

// ———— flow 状态流转语义（与 tests/helpers/seed.ts Task 11 适配一致）————

export const FLOW_ORDER_FULL = [
  "receiving",
  "task_assignment",
  "data_entry",
  "review",
  "approval",
  "issuance",
  "archived",
  "completed",
] as const;

export type FlowStatusFull = (typeof FLOW_ORDER_FULL)[number];
export type FlowActionFull = "submit" | "return" | "withdraw";

interface ReceiptRow {
  id: string;
  commissionCode?: string;
  flowStatus: string;
  lastSubmittedBy?: string | null;
  issuedAt?: string | null;
  flowHistory?: unknown[];
  updatedAt?: string;
  [k: string]: unknown;
}

/** submit/return/withdraw 单条流转（原地写传入行；语义同 Task 11 适配层）。 */
export function applyFlowAction(
  r: ReceiptRow,
  action: FlowActionFull,
  operator: string,
  reason?: string,
):
  | { id: string; ok: true; flowStatus: string }
  | { id: string; ok: false; message: string } {
  const now = NOW();
  const idx = FLOW_ORDER_FULL.indexOf(r.flowStatus as FlowStatusFull);
  if (idx < 0)
    return { id: r.id, ok: false, message: `Unknown flowStatus: ${r.flowStatus}` };
  const to = action === "submit" ? FLOW_ORDER_FULL[idx + 1] : FLOW_ORDER_FULL[idx - 1];
  if (!to) {
    return {
      id: r.id,
      ok: false,
      message: action === "submit" ? "Already at final stage" : "Already at first stage",
    };
  }
  // withdraw 仅限本人最近提交的单据（提交人主动收回）
  if (action === "withdraw" && r.lastSubmittedBy !== operator) {
    return { id: r.id, ok: false, message: "只能撤回本人提交的单据" };
  }
  const from = r.flowStatus;
  r.flowStatus = to;
  if (action === "submit") {
    r.lastSubmittedBy = operator;
    if (to === "issuance") r.issuedAt = now;
  } else if (action === "withdraw") {
    r.lastSubmittedBy = null;
  }
  (r.flowHistory ??= []).push({ action, from, to, operator, at: now, reason });
  r.updatedAt = now;
  return { id: r.id, ok: true, flowStatus: r.flowStatus };
}
