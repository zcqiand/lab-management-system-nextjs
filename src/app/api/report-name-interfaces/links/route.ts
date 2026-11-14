// M06.F09 报告名称↔界面 link/unlink（契约路径；字段对齐
// ReportNameInterfaceLink：reportNameCode + reportNameInterfaceCode）。
// GET    /api/report-name-interfaces/links?reportNameCode=&reportNameInterfaceCode=
//        → {items,page,pageSize,total}
// POST   → 201（重复二元组 400「关联已存在」）
// DELETE → 204（@body 语义；query 兼容过渡期；未命中也 204）
// B1 Phase3：数据源 msw fixtures 数组 → PG（db-queries report-name-interfaces 域）。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import {
  createInterfaceLinkDb,
  deleteInterfaceLinkDb,
  listInterfaceLinksDb,
} from "@/lib/db-queries";
import { pageOf, num, badRequest, NOW, qp, noContent } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  const items = await listInterfaceLinksDb("report-name-interfaces", {
    reportNameCode: url.get("reportNameCode"),
    reportNameInterfaceCode: url.get("reportNameInterfaceCode"),
  });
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
  const now = NOW();
  const row = await createInterfaceLinkDb(
    "report-name-interfaces",
    {
      reportNameCode: body["reportNameCode"],
      reportNameInterfaceCode: body["reportNameInterfaceCode"],
      createdAt: now,
      updatedAt: now,
    },
    ["reportNameCode", "reportNameInterfaceCode"],
  );
  if (row === false) return badRequest("关联已存在");
  return NextResponse.json(row, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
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
  await deleteInterfaceLinkDb("report-name-interfaces", {
    reportNameCode,
    reportNameInterfaceCode: interfaceCode,
  });
  return noContent();
}
