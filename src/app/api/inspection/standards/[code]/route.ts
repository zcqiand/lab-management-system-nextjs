// M06.F04 检测标准：PUT/DELETE /api/inspection/standards/:code
// （GET /:code 已于 2026-09-18 ADR-0029 甄别删除：shared 契约无此 op，
//   三前端 orval SDK 均只消费 list + PUT/DELETE /:code，零消费方即删。）
//
// 数据源：lab_test.inspection_standards（src/lib/db-queries.ts DICT_CFGS；Batch1 接真库）。
// fixture 版本无 tenant 过滤；inspection_standards schema 无 tenant_id 列（SSOT），
// dict 表无租户列——认证但全局域（只加 401 门，不过滤，ADR-0019 语义对齐）。

import { NextRequest, NextResponse } from "next/server";
import { notFound, noContent } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";
import { DICT_CFGS, deleteDictDb, isDbUnavailable, putDictDb } from "@/lib/db-queries";

function dbUnavailable() {
  return NextResponse.json(
    { code: "DB_UNAVAILABLE", message: "检查 DATABASE_URL / npm run seed:db" },
    { status: 503 },
  );
}

export async function PUT(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const r = await putDictDb(auth.tenantId, DICT_CFGS.standards, params.code, body);
    if (!r) return notFound("Standard not found");
    return Response.json(r);
  } catch (e) {
    if (isDbUnavailable(e)) return dbUnavailable();
    throw e;
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const ok = await deleteDictDb(auth.tenantId, DICT_CFGS.standards, params.code);
    if (!ok) return notFound("Standard not found");
    return noContent();
  } catch (e) {
    if (isDbUnavailable(e)) return dbUnavailable();
    // V018（批H 2026-11-14）：calc_rule_standard_fk 自 set null 改 no action——
    // 删除仍被 calc 规则引用的标准码由 DB 23503 阻断（行为变更见 shared CHANGELOG），
    // 此处映射 409 契约面（照 receipts 23503→400 先例），不裸抛 500。
    if ((e as { code?: string }).code === "23503") {
      return NextResponse.json(
        { code: "STANDARD_IN_USE", message: "标准仍被计算规则引用，先解除引用再删除" },
        { status: 409 },
      );
    }
    throw e;
  }
}
