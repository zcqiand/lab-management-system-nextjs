// M03.F03.I11 人工改判：PATCH /api/test-records/:id/verdict {verdict}
// token 化（2026-09-23 P3）：他租户记录 = 404 not-found 语义
// B1 Phase3 9a 批5：数据源 msw fixtures 数组 → PG（db-queries test-records 域）。

import { NextRequest, NextResponse } from "next/server";
import { isDbUnavailable, updateTestRecordVerdictDb } from "@/lib/db-queries";
import { notFound } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as { verdict?: string };
  try {
    const t = await updateTestRecordVerdictDb(
      auth.tenantId,
      params.id,
      String(body.verdict ?? ""),
    );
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
