// M03.F03 检测记录：GET/PUT/DELETE /api/test-records/:id
// token 化（2026-09-23 P3）：行级租户隔离，他租户 id = 404 not-found 语义
// B1 Phase3 9a 批5：数据源 msw fixtures 数组 → PG（db-queries test-records 域）。

import { NextRequest, NextResponse } from "next/server";
import {
  deleteTestRecordDb,
  getTestRecordDb,
  isDbUnavailable,
  updateTestRecordDb,
} from "@/lib/db-queries";
import { notFound, noContent, NOW } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const t = await getTestRecordDb(auth.tenantId, params.id);
  if (!t) return notFound("TestRecord not found");
  return Response.json(t);
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    // PATCH 合并；id/tenantId 不可被 body 改写（db 层守卫）
    const t = await updateTestRecordDb(auth.tenantId, params.id, {
      ...body,
      updatedAt: NOW(),
    });
    if (!t) return notFound("TestRecord not found");
    return Response.json(t);
  } catch (e) {
    if (isDbUnavailable(e)) {
      return NextResponse.json(
        { code: "SERVICE_UNAVAILABLE", message: "数据库不可用" },
        { status: 503 },
      );
    }
    throw e;
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const ok = await deleteTestRecordDb(auth.tenantId, params.id);
  if (!ok) return notFound("TestRecord not found");
  return noContent();
}
