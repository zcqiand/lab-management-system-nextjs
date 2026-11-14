// M06 标准↔参数 link/unlink。
// GET    /api/inspection/links/standard-parameter?standardCode= → {items,total,page,pageSize}
//        （msw handler 同款 standardCode 参数；兼容 inspectionStandardCode 全名）
// POST   → 204；DELETE ?inspectionStandardCode=&inspectionParameterCode= → 204
// B1 Phase3：数据源 msw fixtures 数组 → PG（db-queries inspection/links 域）。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import {
  createInspectionLinkDb,
  deleteInspectionLinkDb,
  listInspectionLinksDb,
} from "@/lib/db-queries";
import { noContent } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(
    await listInspectionLinksDb("standard-parameter", new URL(req.url).searchParams, {
      // msw handler 同款别名：standardCode → inspectionStandardCode 列
      standardCode: "inspectionStandardCode",
    }),
  );
}

export async function POST(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = await req.json().catch(() => null);
  if (body) await createInspectionLinkDb("standard-parameter", body);
  return noContent();
}

export async function DELETE(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  await deleteInspectionLinkDb("standard-parameter", new URL(req.url).searchParams);
  return noContent();
}
