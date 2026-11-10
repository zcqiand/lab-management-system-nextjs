// 报告名称级扩展属性界面：list + create（2026-11-10 人裁，param-interfaces 同构；
// 取代 inspection_report_names.ext_fields）。
// GET  /api/report-name-interfaces?page=&pageSize=&keyword= → {items,page,pageSize,total}
//      （keyword 按 code/name 模糊，契约 Page<ReportNameInterface> 包）
// POST /api/report-name-interfaces → 201（code 必填 + config 若给必须为对象（表单结构
// schema，ADR-0056）；重复 code 400；version 服务端缺省 1）
//
// 详情 GET/PUT/DELETE 走 /api/report-name-interfaces/[code]。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import { fixturesSingleton } from "@/lib/fixtures-runtime";

const inspectionReportNameInterfaces = fixturesSingleton.inspectionReportNameInterfaces;
import { pageOf, num, NOW, qp } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  const keyword = url.get("keyword")?.trim();
  let items = inspectionReportNameInterfaces as unknown as Record<string, unknown>[];
  if (keyword) {
    items = items.filter(
      (e) =>
        String(e["code"] ?? "").includes(keyword) ||
        String(e["name"] ?? "").includes(keyword),
    );
  }
  return NextResponse.json(
    pageOf(items, num(url.get("page"), 1), num(url.get("pageSize"), items.length)),
  );
}

export async function POST(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const code = String(body["code"] ?? "").trim();
  if (!code)
    return NextResponse.json(
      { code: "BAD_REQUEST", message: "code 必填" },
      { status: 400 },
    );
  // config 必须为对象（表单结构 schema；数组不算）
  if (
    body["config"] !== undefined &&
    body["config"] !== null &&
    (typeof body["config"] !== "object" || Array.isArray(body["config"]))
  )
    return NextResponse.json(
      { code: "BAD_REQUEST", message: "config 必须为对象（表单结构 schema）" },
      { status: 400 },
    );
  const arr = inspectionReportNameInterfaces as unknown as Record<string, unknown>[];
  if (arr.some((r) => r["code"] === code))
    return NextResponse.json(
      { code: "CONFLICT", message: "报告名称界面编码已存在" },
      { status: 400 },
    );
  const now = NOW();
  const row = {
    code,
    name: String(body["name"] ?? ""),
    description: String(body["description"] ?? ""),
    // version 服务端管理，缺省 1
    version: Number(body["version"] ?? 1),
    config: body["config"] ?? {},
    createdAt: now,
    updatedAt: now,
  };
  arr.push(row);
  return NextResponse.json(row, { status: 201 });
}
