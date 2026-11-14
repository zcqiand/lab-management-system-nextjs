// M03.F03 样品：GET/PUT/DELETE /api/samples/:id
// token 化（2026-09-23 P3）：按 token 租户行级隔离，他租户 id = 404 not-found 语义
// B1 Phase3 9a 批3：数据源 msw fixtures 数组 → PG（db-queries samples 域）。

import { NextRequest, NextResponse } from "next/server";
import {
  deleteSampleDb,
  getSampleDb,
  isDbUnavailable,
  updateSampleDb,
} from "@/lib/db-queries";
import { notFound, noContent, NOW } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const s = await getSampleDb(auth.tenantId, params.id);
  if (!s) return notFound("Sample not found");
  return Response.json(s);
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    // 全量更新语义 = 上层组完整 DTO 后 PATCH 合并；id/tenantId 不可被 body 改写
    const s = await updateSampleDb(auth.tenantId, params.id, {
      ...body,
      updatedAt: NOW(),
    });
    if (!s) return notFound("Sample not found");
    return Response.json(s);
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
  const ok = await deleteSampleDb(auth.tenantId, params.id);
  if (!ok) return notFound("Sample not found");
  return noContent();
}
