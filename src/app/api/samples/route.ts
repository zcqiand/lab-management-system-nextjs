// M03.F03 样品 CRUD。
// GET  /api/samples?receiptId=&keyword=&page=&pageSize= → {items,page,pageSize,total}
//      （keyword 按 sampleCode/sampleName includes——REF 语义，测试适配层同款）
// POST /api/samples → 201
// B1 Phase3 9a 批3：数据源 msw fixtures 数组 → PG（db-queries samples 域）。

import { NextRequest, NextResponse } from "next/server";
import {
  createSampleDb,
  isDbUnavailable,
  listSamplesDb,
} from "@/lib/db-queries";
import { pageOf, qp, num, NOW } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";

export async function GET(req: NextRequest) {
  // token 化（2026-09-23 P3）：行级 tenant_id 过滤，按 token 租户
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  const items = await listSamplesDb(auth.tenantId, {
    receiptId: url.get("receiptId") ?? undefined,
    keyword: url.get("keyword") ?? undefined,
  });
  return NextResponse.json(
    pageOf(items, num(url.get("page"), 1), num(url.get("pageSize"), 20)),
  );
}

export async function POST(req: NextRequest) {
  // ADR-0019：租户 stamp 取 token claim，不信任 body.tenantId
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const newSample = await createSampleDb(auth.tenantId, {
      // id 生成保留路由 SAMPLE-<base36> 模式
      id: `SAMPLE-${Date.now().toString(36)}`,
      receiptId: String(body.receiptId ?? ""),
      sampleCode: String(body.sampleCode ?? ""),
      ext: (body.ext ?? {}) as Record<string, string>,
      createdAt: NOW(),
      updatedAt: NOW(),
      ...body,
    });
    return NextResponse.json(newSample, { status: 201 });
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
