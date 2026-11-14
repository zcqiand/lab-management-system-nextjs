// M06 项目↔参数 link/unlink。
// GET    /api/inspection/links/object-parameter?inspectionObjectCode=&inspectionParameterCode= → {items,total,page,pageSize}
// POST   → 204；DELETE 同款 query 键 → 204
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
    await listInspectionLinksDb("object-parameter", new URL(req.url).searchParams),
  );
}

export async function POST(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = await req.json().catch(() => null);
  if (body) await createInspectionLinkDb("object-parameter", body);
  return noContent();
}

export async function DELETE(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  await deleteInspectionLinkDb("object-parameter", new URL(req.url).searchParams);
  return noContent();
}
