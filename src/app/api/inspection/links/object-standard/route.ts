// M06 项目↔标准 link/unlink。
// GET    /api/inspection/links/object-standard?inspectionObjectCode=&role= → {items,total,page,pageSize}
// POST   → 204；DELETE ?inspectionObjectCode=&inspectionStandardCode=&role= → 204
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
    await listInspectionLinksDb("object-standard", new URL(req.url).searchParams),
  );
}

export async function POST(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = await req.json().catch(() => null);
  if (body) await createInspectionLinkDb("object-standard", body);
  return noContent();
}

export async function DELETE(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  await deleteInspectionLinkDb("object-standard", new URL(req.url).searchParams);
  return noContent();
}
