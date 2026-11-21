// M04.F05 技术要求（平台级编目，无租户列=认证但全局，R6-3；mock 版按行 tenantId
// 过滤是 fixtures 时代形状，PG 面退役——springboot @IdClass「平台级无 tenant_id」同语义）。
// GET  /api/technical-requirements?inspectionObjectCode=&inspectionParameterCode=&judgmentStandardCode=
//      → TechnicalRequirement[]（裸数组，不分页 —— SSOT listTechnicalRequirements 返数组）
// POST /api/technical-requirements → 201；dup 8 键 → 400「已存在」（V020 变体维度）；
//      缺 comparison → 400 指名必填（DB NN 无默认，fail-fast 禁兜底，R6-2；
//      CT write body 补齐挂账收官批）
// B1 Phase3 9a 批6：数据源 msw fixtures 单例 → PG（db-queries-calc-techreq）。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import { createTechReqDb, isDbUnavailable, listTechReqDb } from "@/lib/db-queries";
import { qp, NOW } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  try {
    const items = await listTechReqDb({
      inspectionObjectCode: url.get("inspectionObjectCode") ?? undefined,
      inspectionParameterCode: url.get("inspectionParameterCode") ?? undefined,
      judgmentStandardCode: url.get("judgmentStandardCode") ?? undefined,
    });
    // 表无 id 列——契约注记（data-entry/models/types.ts）：list 行附加派生 id
    // `tr-<obj>-<param>-<std>`（与 POST/single 同形）。B1 迁移时丢失致前端
    // req_select option value 全 undefined、下拉恒「——」（2026-11-22 上屏发现）。
    return NextResponse.json(
      items.map((r) => ({
        ...r,
        id: `tr-${r.inspectionObjectCode}-${r.inspectionParameterCode}-${r.judgmentStandardCode}`,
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
  // R6-2：comparison NN 无默认，缺列无法落库——400 指名（fail-fast）
  if (!body.comparison) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "comparison 必填（库列非空）" },
      { status: 400 },
    );
  }
  const entry = {
    valueType: "numeric",
    judgmentMode: "manual",
    verificationStatus: "draft",
    sortOrder: 0,
    createdAt: NOW(),
    updatedAt: NOW(),
    ...body,
  };
  try {
    const created = await createTechReqDb(entry);
    if (created === false) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message:
            "技术要求已存在（object+parameter+standard+brand/model/spec/grade/sieve 变体维度）",
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        ...created,
        id: `tr-${created.inspectionObjectCode}-${created.inspectionParameterCode}-${created.judgmentStandardCode}`,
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
