// M06.F09 报告名称界面：list + create（契约路径）。
// GET  /api/report-name-interfaces?page=&pageSize=&keyword= → {items,page,pageSize,total}
// POST → 201（code 必填 + config 若给必须为对象；重复 code 400「报告名称界面编码已存在」；
//        version 服务端缺省 1）
//
// 详情 GET/PUT/DELETE 走 /api/report-name-interfaces/[code]。
// B1 Phase3：数据源 msw fixtures 数组 → PG（db-queries report-name-interfaces 域）。

import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/require-tenant";
import {
  createInterfaceDictDb,
  listInterfaceDictDb,
} from "@/lib/db-queries";
import { pageOf, num, NOW, qp } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const url = qp(req);
  const keyword = url.get("keyword")?.trim();
  const items = await listInterfaceDictDb("report-name-interfaces", keyword);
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
  const now = NOW();
  const row = await createInterfaceDictDb("report-name-interfaces", {
    code,
    name: String(body["name"] ?? ""),
    description: String(body["description"] ?? ""),
    // version 服务端管理，缺省 1
    version: Number(body["version"] ?? 1),
    config: body["config"] ?? {},
    createdAt: now,
    updatedAt: now,
  });
  if (row === false)
    return NextResponse.json(
      { code: "CONFLICT", message: "报告名称界面编码已存在" },
      { status: 400 },
    );
  return NextResponse.json(row, { status: 201 });
}
