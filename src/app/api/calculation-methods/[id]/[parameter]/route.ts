// M06.F05 计算方法复合主键三端点 —— GET/PUT/DELETE /api/calculation-methods/{object}/{parameter}。
//
// 目录名沿用 [id]/[parameter]：Next.js 禁止同层出现两种动态 slug 名（[id] 与
// [object] 同层会构建期冲突），单段 [id]（派生 id 反查）已占用第一段槽位，故
// 双段路径第一段复用 [id] 目录名 —— 语义上它是 inspectionObjectCode。
// B1 Phase3 9a 批6：数据源 fixtures-runtime 单例 → PG（db-queries-calc-techreq）。
// R6-1：PK 实为 3 键（object,parameter,standard）而路径 2 段——2 键路径取 standard
// 升序首个（mock find 首个语义确定性化）；DELETE 删该 obj+param 全部 standard 行。
// 前端零消费复合键路径（grep 实证）；lab_dev 实存歧义组 OBJ-SP01-P1/IP-0003×2 std。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import {
  deleteCalcMethodDb,
  getCalcMethodDb,
  isDbUnavailable,
  updateCalcMethodDb,
} from "@/lib/db-queries";
import { notFound, noContent } from "@/lib/api-helpers";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string; parameter: string } },
) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const row = await getCalcMethodDb(params.id, params.parameter);
    if (!row) return notFound("CalculationMethod not found");
    return NextResponse.json({
      ...row,
      id: `cr-${row.inspectionObjectCode}-${row.inspectionParameterCode}`,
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
  { params }: { params: { id: string; parameter: string } },
) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const row = await updateCalcMethodDb(params.id, params.parameter, body);
    if (!row) return notFound("CalculationMethod not found");
    return NextResponse.json({
      ...row,
      id: `cr-${row.inspectionObjectCode}-${row.inspectionParameterCode}`,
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
  { params }: { params: { id: string; parameter: string } },
) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const ok = await deleteCalcMethodDb(params.id, params.parameter);
    if (!ok) return notFound("CalculationMethod not found");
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
