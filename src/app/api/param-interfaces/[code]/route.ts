// M06.F08 参数界面：GET/PUT/DELETE /api/param-interfaces/{code}（契约路径，REQ-2026-001；
// PUT 为 PATCH 语义。ADR-0056：isOfficial/sortOrder 随契约退役，DELETE 不再有内置保护门）
// B1 Phase3：数据源 msw fixtures 数组 → PG（db-queries param-interfaces 域）。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import {
  deleteInterfaceDictDb,
  getInterfaceDictDb,
  updateInterfaceDictDb,
} from "@/lib/db-queries";
import { notFound, noContent } from "@/lib/api-helpers";

export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const row = await getInterfaceDictDb("param-interfaces", params.code);
  if (!row) return notFound("InspectionParamInterface not found");
  return Response.json(row);
}

export async function PUT(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const patch = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const row = await updateInterfaceDictDb("param-interfaces", params.code, patch);
  if (!row) return notFound("InspectionParamInterface not found");
  return Response.json(row);
}

export async function DELETE(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const ok = await deleteInterfaceDictDb("param-interfaces", params.code);
  if (!ok) return notFound("参数界面不存在");
  return noContent();
}
