// 报告名称级扩展属性界面：GET/PUT/DELETE /api/report-name-interfaces/{code}
// （PUT 为 PATCH 语义；DELETE 级联删 links 由 DB FK 承担，fixtures 版手动同步）

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import { fixturesSingleton } from "@/lib/fixtures-runtime";

const inspectionReportNameInterfaces = fixturesSingleton.inspectionReportNameInterfaces;
const inspectionReportNameInterfaceLinks =
  fixturesSingleton.inspectionReportNameInterfaceLinks;
import { notFound, noContent, NOW } from "@/lib/api-helpers";

function findRow(code: string): Record<string, unknown> | undefined {
  return (inspectionReportNameInterfaces as unknown as Record<string, unknown>[]).find(
    (r) => r["code"] === code,
  );
}

export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const row = findRow(params.code);
  if (!row) return notFound("ReportNameInterface not found");
  return Response.json(row);
}

export async function PUT(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const row = findRow(params.code);
  if (!row) return notFound("ReportNameInterface not found");
  Object.assign(row, (await req.json().catch(() => ({}))) as object, {
    updatedAt: NOW(),
  });
  return Response.json(row);
}

export async function DELETE(req: NextRequest, { params }: { params: { code: string } }) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const arr = inspectionReportNameInterfaces as unknown as Record<string, unknown>[];
  const i = arr.findIndex((r) => r["code"] === params.code);
  if (i < 0) return notFound("报告名称界面不存在");
  arr.splice(i, 1);
  // fixtures 版手动级联：删掉挂到该界面的 links（DB 版由 FK onDelete cascade）
  const links = inspectionReportNameInterfaceLinks as unknown as Record<
    string,
    unknown
  >[];
  for (let j = links.length - 1; j >= 0; j--) {
    if (links[j]!["reportNameInterfaceCode"] === params.code) links.splice(j, 1);
  }
  return noContent();
}
