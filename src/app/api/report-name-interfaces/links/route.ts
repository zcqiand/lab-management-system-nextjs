// 报告名称↔界面 link/unlink（2026-11-10 人裁；字段名对齐契约
// ReportNameInterfaceLink：reportNameCode + reportNameInterfaceCode）。
// GET    /api/report-name-interfaces/links?reportNameCode=&reportNameInterfaceCode=
//        → {items,page,pageSize,total}
// POST   → 201（重复二元组 400）
// DELETE → 204（@body 语义；幂等：未命中也 204，与 tsp void 语义对齐）

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import { fixturesSingleton } from "@/lib/fixtures-runtime";

const inspectionReportNameInterfaceLinks =
  fixturesSingleton.inspectionReportNameInterfaceLinks;
import { pageOf, num, badRequest, NOW, qp, noContent } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  const rn = url.get("reportNameCode");
  const ric = url.get("reportNameInterfaceCode");
  let items = inspectionReportNameInterfaceLinks as unknown as Record<string, unknown>[];
  if (rn) items = items.filter((l) => l["reportNameCode"] === rn);
  if (ric) items = items.filter((l) => l["reportNameInterfaceCode"] === ric);
  return NextResponse.json(
    pageOf(items, num(url.get("page"), 1), num(url.get("pageSize"), items.length)),
  );
}

export async function POST(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!body["reportNameCode"] || !body["reportNameInterfaceCode"])
    return badRequest("reportNameCode/reportNameInterfaceCode 必填");
  const arr = inspectionReportNameInterfaceLinks as unknown as Record<string, unknown>[];
  const dup = arr.some(
    (r) =>
      r["reportNameCode"] === body["reportNameCode"] &&
      r["reportNameInterfaceCode"] === body["reportNameInterfaceCode"],
  );
  if (dup) return badRequest("关联已存在");
  const now = NOW();
  const row = {
    reportNameCode: body["reportNameCode"],
    reportNameInterfaceCode: body["reportNameInterfaceCode"],
    createdAt: now,
    updatedAt: now,
  };
  arr.push(row);
  return NextResponse.json(row, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const arr = inspectionReportNameInterfaceLinks as unknown as Record<string, unknown>[];
  let reportNameCode = "";
  let interfaceCode = "";
  try {
    const b = (await req.json()) as Record<string, unknown>;
    reportNameCode = String(b["reportNameCode"] ?? "");
    interfaceCode = String(b["reportNameInterfaceCode"] ?? "");
  } catch {
    const url = qp(req);
    reportNameCode = url.get("reportNameCode") ?? "";
    interfaceCode = url.get("reportNameInterfaceCode") ?? "";
  }
  const i = arr.findIndex(
    (l) =>
      l["reportNameCode"] === reportNameCode &&
      l["reportNameInterfaceCode"] === interfaceCode,
  );
  if (i >= 0) arr.splice(i, 1);
  return noContent();
}
