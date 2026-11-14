// tests/api/summary-pg.test.ts — summary 域 db-queries 直调（lab_test）。
// B1 Phase3 9a 批4：/api/summary(+stats) 数据源 msw fixtures → PG 的行为锚点。
// db 层只出「租户过滤后的行 + 计数」；route 层 JS 聚合（漏斗/合格率/witnessStats）
// 原样保留——语义真相源 = 两个 route.ts 现行为。
// contractCount/sampleCount Ruling：mock 版数的是 fixtures 全局数组（token 化前
// 单租户时代产物），PG 版改为租户过滤计数（BFF 全域 token 化语义一致化）。
// FK 链自播：contracts → inspection_report_names → sample_receipts → samples。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import {
  listSummaryReceiptsDb,
  getSummaryStatsDb,
} from "@/lib/db-queries";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

const TENANT = "__summary_pg_tenant__";
const OTHER_TENANT = "__summary_pg_other__";
const MARK = "__summary_pg_";
const CAT = MARK + "CAT"; // summaryName 含「混凝土」→ concrete 材料类
const NOW_STAMP = "2026-11-14T00:00:00Z";

let sql: ReturnType<typeof postgres> | null = null;

async function connect(): Promise<ReturnType<typeof postgres>> {
  if (sql) return sql;
  sql = postgres(DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  await sql`select 1 as ok`;
  return sql;
}

async function cleanupTestRows(s: ReturnType<typeof postgres>) {
  await s`delete from samples where tenant_id in (${TENANT}, ${OTHER_TENANT})`;
  await s`delete from sample_receipts where tenant_id in (${TENANT}, ${OTHER_TENANT})`;
  await s`delete from inspection_report_names where code like ${MARK + "%"}`;
  await s`delete from contracts where tenant_id in (${TENANT}, ${OTHER_TENANT})`;
}

async function seedReceipt(
  s: ReturnType<typeof postgres>,
  id: string,
  tenant: string,
  flow: string,
  opts: { reportCode?: string; result?: string } = {},
) {
  await s`insert into sample_receipts (id, contract_id, commission_code, commission_date, category_code, received_by, sample_source, test_category, retest_mode, ext, flow_status, flow_history, report_code, result, created_at, updated_at, tenant_id)
    values (${id}, ${MARK + "C"}, ${"WT-" + id}, ${"2026-11-14"}, ${CAT}, ${"收样人"}, ${"委托送检"}, ${"常规"}, ${"none"}, ${"{}"}, ${flow}, ${"[]"}, ${opts.reportCode ?? null}, ${opts.result ?? null}, ${NOW_STAMP}, ${NOW_STAMP}, ${tenant})`;
}

describe("summary db-queries（pg, lab_test）", { timeout: 90_000 }, () => {
  beforeAll(async () => {
    const s = await connect();
    await cleanupTestRows(s);
    await s`insert into contracts (id, contract_code, client_unit, project_name, construction_unit, witness_unit, witness, status, created_at, updated_at, tenant_id)
      values (${MARK + "C"}, ${"HT-SUMMARY-PG"}, ${"甲方单位"}, ${"汇总测试项目"}, ${"施工单位"}, ${"见证单位"}, ${"见证人"}, ${"active"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
    await s`insert into contracts (id, contract_code, client_unit, project_name, construction_unit, witness_unit, witness, status, created_at, updated_at, tenant_id)
      values (${MARK + "C2"}, ${"HT-SUMMARY-PG-2"}, ${"甲方单位"}, ${"他租户合同"}, ${"施工单位"}, ${"见证单位"}, ${"见证人"}, ${"active"}, ${NOW_STAMP}, ${NOW_STAMP}, ${OTHER_TENANT})`;
    await s`insert into inspection_report_names (code, name, template_path, summary_name, sort_order, created_at, updated_at)
      values (${CAT}, ${"混凝土试块类别"}, ${"templates/summary"}, ${"混凝土试块"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
    await seedReceipt(s, MARK + "R1", TENANT, "receiving");
    await seedReceipt(s, MARK + "R2", TENANT, "data_entry");
    await seedReceipt(s, MARK + "R3", TENANT, "issuance", {
      reportCode: "BG-SUMMARY-3",
      result: "pass",
    });
    await seedReceipt(s, MARK + "R4", OTHER_TENANT, "receiving");
    await s`insert into samples (id, receipt_id, sample_code, sample_name, ext, created_at, updated_at, tenant_id)
      values (${MARK + "S1"}, ${MARK + "R1"}, ${MARK + "CODE1"}, ${"汇总样品1"}, ${"{}"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
    await s`insert into samples (id, receipt_id, sample_code, sample_name, ext, created_at, updated_at, tenant_id)
      values (${MARK + "S2"}, ${MARK + "R1"}, ${MARK + "CODE2"}, ${"汇总样品2"}, ${"{}"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
  });

  afterAll(async () => {
    if (sql) await cleanupTestRows(sql);
    if (sql) {
      await sql.end({ timeout: 1 });
      sql = null;
    }
  });

  it("listSummaryReceiptsDb：tenant 隔离 + categoryCode 精确 + DTO 键集", async () => {
    const all = await listSummaryReceiptsDb(TENANT);
    expect(all.map((r) => r.id).sort()).toEqual(
      [MARK + "R1", MARK + "R2", MARK + "R3"].sort(),
    );
    const byCat = await listSummaryReceiptsDb(TENANT, CAT);
    expect(byCat.map((r) => r.id).sort()).toEqual(
      [MARK + "R1", MARK + "R2", MARK + "R3"].sort(),
    ); // 三行同为 CAT
    expect(await listSummaryReceiptsDb(OTHER_TENANT).then((r) => r.map((x) => x.id))).toEqual([
      MARK + "R4",
    ]);
    // DTO 键：camelCase + flowStatus 在场（route 层漏斗依赖）
    expect(all[0]).toHaveProperty("flowStatus");
    expect(all[0]).toHaveProperty("commissionCode");
    expect(all[0]).toHaveProperty("categoryCode");
  });

  it("getSummaryStatsDb：租户过滤计数（contracts/receipts/samples）", async () => {
    const stats = await getSummaryStatsDb(TENANT);
    expect(stats.receipts.length).toBe(3);
    expect(stats.contracts.length).toBe(1);
    expect(stats.sampleCount).toBe(2);
    const other = await getSummaryStatsDb(OTHER_TENANT);
    expect(other.receipts.length).toBe(1);
    expect(other.contracts.length).toBe(1);
    expect(other.sampleCount).toBe(0);
    // receipts 行供 route 层漏斗/witnessStats：flowStatus 键在场
    expect(stats.receipts[0]).toHaveProperty("flowStatus");
  });
});
