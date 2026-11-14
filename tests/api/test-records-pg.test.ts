// tests/api/test-records-pg.test.ts — test-records 域 db-queries 直调（lab_test）。
// B1 Phase3 9a 批5：/api/test-records 3 route 数据源 msw fixtures → PG 的行为锚点
//（语义真相源 = 三个 route.ts 现行为）：
//   tenant 隔离；list sampleId 精确 + receiptId 经 samples 归集（REF 语义）；
//   create id 服务端生成（TR-<base36>）；update PATCH 合并（id/tenantId 不可改写）；
//   verdict PATCH 改判；delete 幂等 boolean。
// FK 链自播：contracts → inspection_report_names → sample_receipts → samples
// → inspection_parameters → test_records（parameter RESTRICT）。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import {
  listTestRecordsDb,
  getTestRecordDb,
  createTestRecordDb,
  updateTestRecordDb,
  updateTestRecordVerdictDb,
  deleteTestRecordDb,
} from "@/lib/db-queries";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

const TENANT = "__tr_pg_tenant__";
const OTHER_TENANT = "__tr_pg_other__";
const MARK = "__tr_pg_";
const RCP = MARK + "R";
const NOW_STAMP = "2026-11-14T00:00:00Z";

let sql: ReturnType<typeof postgres> | null = null;

async function connect(): Promise<ReturnType<typeof postgres>> {
  if (sql) return sql;
  sql = postgres(DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  await sql`select 1 as ok`;
  return sql;
}

async function disconnect() {
  if (sql) {
    await sql.end({ timeout: 1 });
    sql = null;
  }
}

async function cleanupTestRows(s: ReturnType<typeof postgres>) {
  await s`delete from test_records where tenant_id in (${TENANT}, ${OTHER_TENANT}) or id like ${MARK + "%"}`;
  await s`delete from samples where tenant_id in (${TENANT}, ${OTHER_TENANT}) or id like ${MARK + "%"}`;
  await s`delete from inspection_parameters where code like ${MARK + "%"}`;
  await s`delete from sample_receipts where id like ${MARK + "%"}`;
  await s`delete from inspection_report_names where code like ${MARK + "%"}`;
  await s`delete from contracts where id like ${MARK + "%"}`;
}

async function insertSample(s: ReturnType<typeof postgres>, id: string, tenant: string) {
  await s`insert into samples (id, receipt_id, sample_code, sample_name, ext, created_at, updated_at, tenant_id)
    values (${id}, ${RCP}, ${id}, ${"tr测试样品"}, ${"{}"}, ${NOW_STAMP}, ${NOW_STAMP}, ${tenant})`;
}

describe("test-records db-queries（pg, lab_test）", { timeout: 90_000 }, () => {
  beforeAll(async () => {
    const s = await connect();
    await cleanupTestRows(s);
    await s`insert into contracts (id, contract_code, client_unit, project_name, construction_unit, witness_unit, witness, status, created_at, updated_at, tenant_id)
      values (${MARK + "C"}, ${"HT-TR-PG"}, ${"甲方单位"}, ${"测试项目"}, ${"施工单位"}, ${"见证单位"}, ${"见证人"}, ${"active"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
    await s`insert into inspection_report_names (code, name, template_path, sort_order, created_at, updated_at)
      values (${MARK + "CAT"}, ${"tr测试类别"}, ${"templates/tr"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
    await s`insert into sample_receipts (id, contract_id, commission_code, commission_date, category_code, received_by, sample_source, test_category, retest_mode, ext, flow_status, flow_history, created_at, updated_at, tenant_id)
      values (${RCP}, ${MARK + "C"}, ${"WT-TR-PG"}, ${"2026-11-14"}, ${MARK + "CAT"}, ${"收样人"}, ${"委托送检"}, ${"常规"}, ${"none"}, ${"{}"}, ${"receiving"}, ${"[]"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
    await s`insert into inspection_parameters (code, name, raw_name, canonical_name, sort_order, created_at, updated_at)
      values (${MARK + "IP"}, ${"tr测试参数"}, ${"A"}, ${"A"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
    await insertSample(s, MARK + "S1", TENANT);
    await insertSample(s, MARK + "S2", TENANT);
    await insertSample(s, MARK + "S3", OTHER_TENANT);
  });

  afterAll(async () => {
    if (sql) await cleanupTestRows(sql);
    await disconnect();
  });

  it("list：tenant 隔离 + sampleId 精确 + receiptId 经 samples 归集", async () => {
    const s = await connect();
    const ins = (id: string, tenant: string, sample: string) =>
      s`insert into test_records (id, sample_id, parameter_code, requirement, result, ext, created_at, updated_at, tenant_id)
        values (${id}, ${sample}, ${MARK + "IP"}, ${"≥30"}, ${"pass"}, ${"{}"}, ${NOW_STAMP}, ${NOW_STAMP}, ${tenant})`;
    await ins(MARK + "T1", TENANT, MARK + "S1");
    await ins(MARK + "T2", TENANT, MARK + "S2");
    await ins(MARK + "T3", OTHER_TENANT, MARK + "S3");

    const all = await listTestRecordsDb(TENANT, {});
    expect(all.filter((r) => r.tenantId === OTHER_TENANT)).toHaveLength(0);
    expect(all.some((r) => r.id === MARK + "T1")).toBe(true);

    const bySample = await listTestRecordsDb(TENANT, { sampleId: MARK + "S1" });
    expect(bySample.map((r) => r.id)).toEqual([MARK + "T1"]);

    // receiptId 归集：本租户 samples（S1/S2 都挂 RCP）→ T1+T2；他租户 T3 不入
    const byRcp = await listTestRecordsDb(TENANT, { receiptId: RCP });
    expect(byRcp.map((r) => r.id).sort()).toEqual([MARK + "T1", MARK + "T2"].sort());
  });

  it("create→get→update merge→verdict→delete 幂等；id/tenantId 不可改写", async () => {
    const created = await createTestRecordDb(TENANT, {
      id: MARK + "T4",
      sampleId: MARK + "S1",
      parameterCode: MARK + "IP",
      requirement: "≥C30",
      result: "pass",
      ext: { strength: "35.2" },
      createdAt: NOW_STAMP,
      updatedAt: NOW_STAMP,
    });
    expect(created.parameterCode).toBe(MARK + "IP");
    expect(created.tenantId).toBe(TENANT);

    const got = await getTestRecordDb(TENANT, MARK + "T4");
    expect(got).not.toBeNull();
    expect(got!.ext).toEqual({ strength: "35.2" });
    expect(await getTestRecordDb(OTHER_TENANT, MARK + "T4")).toBeNull();

    const patched = await updateTestRecordDb(TENANT, MARK + "T4", {
      result: "fail",
      id: "__hijack__",
      tenantId: OTHER_TENANT,
    });
    expect(patched!.result).toBe("fail");
    expect(patched!.id).toBe(MARK + "T4");
    expect(patched!.tenantId).toBe(TENANT);
    expect(await updateTestRecordDb(TENANT, MARK + "NOPE", { result: "x" })).toBeNull();

    // 人工改判：verdict 整体覆盖 + updatedAt
    const judged = await updateTestRecordVerdictDb(TENANT, MARK + "T4", "double");
    expect(judged!.verdict).toBe("double");
    expect(await updateTestRecordVerdictDb(TENANT, MARK + "NOPE", "x")).toBeNull();

    expect(await deleteTestRecordDb(TENANT, MARK + "T4")).toBe(true);
    expect(await deleteTestRecordDb(TENANT, MARK + "T4")).toBe(false);
    expect(await getTestRecordDb(TENANT, MARK + "T4")).toBeNull();
  });
});
