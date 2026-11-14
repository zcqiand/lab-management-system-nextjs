// M06.F09 报告名称界面：GET/PUT/DELETE /api/report-name-interfaces/{code}（契约路径；
// PUT 为 PATCH 语义）。fixtures 版 DELETE 手动级联 links——DB 版由 FK onDelete cascade
//（rnil_interface_fk del=c，lab_test pg_constraint 实测）承接。
// B1 Phase3：数据源 msw fixtures 数组 → PG（db-queries report-name-interfaces 域）。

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
  const row = await getInterfaceDictDb("report-name-interfaces", params.code);
  if (!row) return notFound("ReportNameInterface not found");
  return Response.json(row);
}

export async function PUT(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const patch = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const row = await updateInterfaceDictDb("report-name-interfaces", params.code, patch);
  if (!row) return notFound("ReportNameInterface not found");
  return Response.json(row);
}

export async function DELETE(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const ok = await deleteInterfaceDictDb("report-name-interfaces", params.code);
  if (!ok) return notFound("报告名称界面不存在");
  return noContent();
}
