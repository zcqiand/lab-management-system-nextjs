// M03.F03 检测记录 CRUD。
// GET  /api/test-records?sampleId=&receiptId=&page=&pageSize= → {items,page,pageSize,total}
//      （receiptId 经 receipt→samples 归集 sampleIds——REF 语义）
// POST /api/test-records → 201
// B1 Phase3 9a 批5：数据源 msw fixtures 数组 → PG（db-queries test-records 域）。

import { NextResponse } from "next/server";
import { createTestRecordDb, isDbUnavailable, listTestRecordsDb } from "@/lib/db-queries";
import { pageOf, qp, num, NOW } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";

export async function GET(req: Request) {
  // @entry M03.F03.I08
  // token 化（2026-09-23 P3）：行级 tenant_id 过滤，按 token 租户
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  const items = await listTestRecordsDb(auth.tenantId, {
    sampleId: url.get("sampleId") ?? undefined,
    receiptId: url.get("receiptId") ?? undefined,
  });
  return NextResponse.json(
    pageOf(items, num(url.get("page"), 1), num(url.get("pageSize"), 20)),
  );
}

export async function POST(req: Request) {
  // @entry M03.F03.I09
  // ADR-0019：租户 stamp 取 token claim，不信任 body.tenantId
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const newRec = await createTestRecordDb(auth.tenantId, {
      // id 生成保留路由 TR-<base36> 模式
      id: `TR-${Date.now().toString(36)}`,
      sampleId: String(body.sampleId ?? ""),
      parameterCode: String(body.parameterCode ?? ""),
      // ADR-0056：动态表单采集原值，缺省 {}（requirementCode 已随契约删除）
      ext: (body.ext ?? {}) as Record<string, unknown>,
      requirement: String(body.requirement ?? ""),
      result: String(body.result ?? ""),
      createdAt: NOW(),
      updatedAt: NOW(),
      ...body,
    });
    return NextResponse.json(newRec, { status: 201 });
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
