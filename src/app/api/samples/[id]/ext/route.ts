// M03.F01.I07 ext 字段补录（独立端点）—— Task 5.85(b) 补齐缺失路由。
//
// 语义=整体替换 ext，镜像 aspnetcore SampleAndRecordService.UpdateExt 与 springboot
// SampleService.updateExt（5.54 批对齐注记）。
// B1 Phase3 9a 批3：数据源 msw fixtures 数组 → PG（db-queries samples 域）。
import { NextRequest, NextResponse } from "next/server";

import { getSampleDb, isDbUnavailable, updateSampleExtDb } from "@/lib/db-queries";
import { badRequest, notFound } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  // 5.89：schema 校验先于存在性（镜像 aspnetcore ModelState 最先、springboot IAE 在
  // findById 前）——缺 ext 不该因 id 查不到被 404 掩盖。
  const body = (await req.json().catch(() => ({}))) as { ext?: Record<string, string> };
  // 5.89（5.85 评审 MINOR-1）：契约 ext 必填（sample.tsp UpdateSampleExtRequest.ext 无 ?）。
  // 原 `?? {}` 把缺 ext/坏 JSON 静默兜底成清空 ext 返 200——数据破坏面（lab-ct 缺 ext 断言锁定）。
  if (body.ext === null || typeof body.ext !== "object" || Array.isArray(body.ext)) {
    return badRequest("ext is required");
  }
  try {
    // token 化：他租户样品 = 404 not-found 语义（db 层 tenant 隔离）
    const s = await updateSampleExtDb(auth.tenantId, params.id, body.ext);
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
