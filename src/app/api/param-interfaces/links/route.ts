// M06.F08 参数↔界面 link/unlink（契约路径，REQ-2026-001；字段名对齐契约
// ParamInterfaceLink：inspectionParameterCode + paramInterfaceCode）。
// GET    /api/param-interfaces/links?inspectionParameterCode=&paramInterfaceCode=&reportNameCode=&inspectionStandardCode=
//        → {items,page,pageSize,total}
// POST   → 201（重复三元组 400）。ADR-0056 追加裁定：link 去 config，
//        增 inspectionStandardCode（绑定检测依据，可空=不限）。
// DELETE → 204（@body 语义；query 兼容过渡期）
// B1 Phase3：数据源 msw fixtures 数组 → PG（db-queries param-interfaces 域）。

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
  const items = await listInterfaceLinksDb("param-interfaces", {
    inspectionParameterCode: url.get("inspectionParameterCode"),
    paramInterfaceCode: url.get("paramInterfaceCode"),
    reportNameCode: url.get("reportNameCode"),
    inspectionStandardCode: url.get("inspectionStandardCode"),
  });
  return NextResponse.json(
    pageOf(items, num(url.get("page"), 1), num(url.get("pageSize"), items.length)),
  );
}

export async function POST(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!body["inspectionParameterCode"] || !body["paramInterfaceCode"])
    return badRequest("inspectionParameterCode/paramInterfaceCode 必填");
  const now = NOW();
  const row = await createInterfaceLinkDb(
    "param-interfaces",
    {
      inspectionParameterCode: body["inspectionParameterCode"],
      paramInterfaceCode: body["paramInterfaceCode"],
      reportNameCode: body["reportNameCode"],
      // ADR-0056 追加裁定：config 退役，绑定检测依据走 inspectionStandardCode
      inspectionStandardCode: body["inspectionStandardCode"],
      createdAt: now,
      updatedAt: now,
    },
    // B1 Phase3 Ruling：dup 判定 2 键 = PG PK（param+iface，lab_test pg_constraint
    // 实测）。mock 版三元组语义（同 param+iface 不同 reportName 可共存）与 PK 矛盾，
    // DB 为准——不同 reportName 的同键关联在预查即 400「关联已存在」，
    // 不再落 PK violation 500。
    ["inspectionParameterCode", "paramInterfaceCode"],
  );
  if (row === false) return badRequest("关联已存在");
  return NextResponse.json(row, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  // 契约 unlink 是 @body；query 兼容过渡期（AssociationManager 双发）
  let parameterCode = "";
  let interfaceCode = "";
  try {
    const b = (await req.json()) as Record<string, unknown>;
    parameterCode = String(b["inspectionParameterCode"] ?? "");
    interfaceCode = String(b["paramInterfaceCode"] ?? "");
  } catch {
    const url = qp(req);
    parameterCode = url.get("inspectionParameterCode") ?? "";
    interfaceCode = url.get("paramInterfaceCode") ?? "";
  }
  // 契约 unlink 对不存在的关联幂等返回 204（tsp: void | ErrorResponse，
  // REF linkDelete 语义 = 未命中也 204），保持与 msw/真后端一致
  await deleteInterfaceLinkDb("param-interfaces", {
    inspectionParameterCode: parameterCode,
    paramInterfaceCode: interfaceCode,
  });
  return noContent();
}
