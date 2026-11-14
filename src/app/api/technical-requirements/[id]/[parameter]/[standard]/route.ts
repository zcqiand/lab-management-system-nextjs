// M04.F05 技术要求复合主键三端点 ——
// GET/PUT/DELETE /api/technical-requirements/{object}/{parameter}/{judgmentStandard}。
//
// 目录名沿用 [id]/[parameter]/[standard]：Next.js 禁止同层出现两种动态 slug 名，
// 单段 [id]（派生 id 反查）已占用第一段槽位——语义上它是 inspectionObjectCode。
// B1 Phase3 9a 批6：数据源 fixtures-runtime 单例 → PG（db-queries-calc-techreq）。
// 三元组 1:1 对应 PK，无 2 键路径歧义问题（calc 域 R6-1 不适用）。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import {
  deleteTechReqDb,
  getTechReqDb,
  isDbUnavailable,
  updateTechReqDb,
} from "@/lib/db-queries";
import { notFound, noContent } from "@/lib/api-helpers";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string; parameter: string; standard: string } },
) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const row = await getTechReqDb(params.id, params.parameter, params.standard);
    if (!row) return notFound("TechnicalRequirement not found");
    return NextResponse.json({
      ...row,
      id: `tr-${row.inspectionObjectCode}-${row.inspectionParameterCode}-${row.judgmentStandardCode}`,
    });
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

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string; parameter: string; standard: string } },
) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const row = await updateTechReqDb(params.id, params.parameter, params.standard, body);
    if (!row) return notFound("TechnicalRequirement not found");
    return NextResponse.json({
      ...row,
      id: `tr-${row.inspectionObjectCode}-${row.inspectionParameterCode}-${row.judgmentStandardCode}`,
    });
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

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string; parameter: string; standard: string } },
) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const ok = await deleteTechReqDb(params.id, params.parameter, params.standard);
    if (!ok) return notFound("TechnicalRequirement not found");
    return noContent();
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
