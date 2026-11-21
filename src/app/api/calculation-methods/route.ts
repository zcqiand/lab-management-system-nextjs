// M06.F05 计算方法（平台级编目，无租户列=认证但全局，R6-3）。
// GET  /api/calculation-methods?inspectionObjectCode=&inspectionParameterCode=&testingStandardCode=
//      → CalculationMethod[]（裸数组，不分页 —— SSOT listCalculationMethods 返数组，
//        T11 live 四方比对实证：nextjs 曾包 {items,...} 信封，「list 应是数组」红）
// POST /api/calculation-methods → 201；dup 3 键 → 400「已存在」；
//      缺 testingStandardCode → 400 指名必填（DB NN+PK+FK，契约可空×库必填张力，
//      fail-fast 禁兜底，R6-2；CT write body 补齐挂账收官批）
// B1 Phase3 9a 批6：数据源 msw fixtures 单例 → PG（db-queries-calc-techreq）。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import { createCalcMethodDb, isDbUnavailable, listCalcMethodsDb } from "@/lib/db-queries";
import { qp, NOW } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  try {
    const items = await listCalcMethodsDb({
      inspectionObjectCode: url.get("inspectionObjectCode") ?? undefined,
      inspectionParameterCode: url.get("inspectionParameterCode") ?? undefined,
      testingStandardCode: url.get("testingStandardCode") ?? undefined,
    });
    // 表无 id 列——list 行附加派生 id `cr-<obj>-<param>`（与 POST/single 同形；
    // 丢失同 tr- 面，2026-11-22 修）。
    return NextResponse.json(
      items.map((r) => ({
        ...r,
        id: `cr-${r.inspectionObjectCode}-${r.inspectionParameterCode}`,
      })),
    );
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

export async function POST(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // R6-2：DB NN+PK+FK 三重约束，缺 standard 无法落库——400 指名（fail-fast）
  if (!body.testingStandardCode) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "testingStandardCode 必填（库列非空且为主键成员）",
      },
      { status: 400 },
    );
  }
  const entry = {
    algorithmType: "manual",
    sortOrder: 0,
    createdAt: NOW(),
    updatedAt: NOW(),
    ...body,
  };
  try {
    const created = await createCalcMethodDb(entry);
    if (created === false) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "计算方法已存在（object+parameter+standard）",
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        ...created,
        id: `cr-${created.inspectionObjectCode}-${created.inspectionParameterCode}`,
      },
      { status: 201 },
    );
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
