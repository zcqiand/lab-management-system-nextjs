// tests/api/samples-route-pg.test.ts — /api/samples route 翻 PG 的行为锚点
//（B1 Phase3 9a 批3）。直接 import 路由 handler（同 param-interfaces-route 模式）。
// 断言新行为：POST 落 PG 真库（getSampleDb 读回），不再落 fixtures 内存数组——
// fixtures 版 route 过不了本测试（真源语义翻转的 RED 证据）。
// FK 链自播：contracts → inspection_report_names → sample_receipts → samples。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/samples/route";
import { LabJwtSigner } from "@/lib/auth/jwt";
import { getSampleDb } from "@/lib/db-queries";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

const TENANT = "__samples_rt_pg_tenant__";
const MARKER = "__samples_rt_pg_";
const RCP = MARKER + "R";
const NOW_STAMP = "2026-11-14T00:00:00Z";

const signer = new LabJwtSigner(
  "dev-key-32-bytes-minimum-length!",
  "lab-management-system",
  3600,
  604800,
);
const AUTHZ = `Bearer ${signer.issue("USER-A", TENANT)}`;

let sql: ReturnType<typeof postgres> | null = null;

async function connect(): Promise<ReturnType<typeof postgres>> {
  if (sql) return sql;
  sql = postgres(DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  await sql`select 1 as ok`;
  return sql;
}

async function cleanupTestRows(s: ReturnType<typeof postgres>) {
  await s`delete from samples where tenant_id = ${TENANT} or sample_code like ${MARKER + "%"}`;
  await s`delete from sample_receipts where id like ${MARKER + "%"}`;
  await s`delete from inspection_report_names where code like ${MARKER + "%"}`;
  await s`delete from contracts where id like ${MARKER + "%"}`;
}

function post(body: unknown) {
  return POST(
    new NextRequest("http://test/api/samples", {
      method: "POST",
      headers: { authorization: AUTHZ, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("samples route PG 翻面（pg, lab_test）", { timeout: 90_000 }, () => {
  beforeAll(async () => {
    const s = await connect();
    await cleanupTestRows(s);
    await s`insert into contracts (id, contract_code, client_unit, project_name, construction_unit, witness_unit, witness, status, created_at, updated_at, tenant_id)
      values (${MARKER + "C"}, ${"HT-SAMPLES-RT"}, ${"甲方单位"}, ${"测试项目"}, ${"施工单位"}, ${"见证单位"}, ${"见证人"}, ${"active"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
    await s`insert into inspection_report_names (code, name, template_path, sort_order, created_at, updated_at)
      values (${MARKER + "CAT"}, ${"route测试类别"}, ${"templates/samples-rt"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
    await s`insert into sample_receipts (id, contract_id, commission_code, commission_date, category_code, received_by, sample_source, test_category, retest_mode, ext, flow_status, flow_history, created_at, updated_at, tenant_id)
      values (${RCP}, ${MARKER + "C"}, ${"WT-SAMPLES-RT"}, ${"2026-11-14"}, ${MARKER + "CAT"}, ${"收样人"}, ${"委托送检"}, ${"常规"}, ${"none"}, ${"{}"}, ${"receiving"}, ${"[]"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
  });

  afterAll(async () => {
    if (sql) await cleanupTestRows(sql);
    await sql!.end({ timeout: 1 });
    sql = null;
  });

  it("POST → 201 且落 PG 真库（getSampleDb 读回；tenant 取 claim 不信 body）", async () => {
    const res = await post({
      receiptId: RCP,
      sampleCode: MARKER + "S1",
      sampleName: "route 翻面卡",
      ext: { src: "route-pg" },
      tenantId: "__hijack__", // ADR-0019：claim 恒胜
    });
    expect(res.status).toBe(201);
    const created = (await res.json()) as { id: string; tenantId: string };
    expect(created.id).toMatch(/^SAMPLE-/);
    expect(created.tenantId).toBe(TENANT);

    const row = await getSampleDb(TENANT, created.id);
    expect(row).not.toBeNull();
    expect(row!.sampleCode).toBe(MARKER + "S1");
    expect(row!.ext).toEqual({ src: "route-pg" });
    // 他租户 claim 读不到（route 落库 tenant 正确的旁证）
    expect(await getSampleDb("__other__", created.id)).toBeNull();
  });
});
