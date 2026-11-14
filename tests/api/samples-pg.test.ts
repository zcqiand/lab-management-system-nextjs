// tests/api/samples-pg.test.ts — samples 域 db-queries 直调（lab_test，ADR-0020 真库
// 硬依赖）。B1 Phase3 9a 批3：mock fixtures 数组 → PG 迁移的行为锚点（响应语义
// 真相源 = samples 三个 route.ts 现行为）：
//   tenant 隔离：行级 tenant_id 过滤，他租户行不可见/不可改/不可删；
//   list：receiptId 精确 + keyword（sampleCode/sampleName includes——REF 语义）；
//   create：id 服务端生成（SAMPLE-<base36>），tenantId 取 claim 不信 body（ADR-0019）；
//   update：merge patch（id/tenantId 不可改写）+ updatedAt；
//   ext PUT：整体替换 ext；
//   delete：幂等 boolean。
// 自播种子：marker 租户行（lab_test samples 现空）。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import {
  listSamplesDb,
  getSampleDb,
  createSampleDb,
  updateSampleDb,
  updateSampleExtDb,
  deleteSampleDb,
} from "@/lib/db-queries";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

const TENANT = "__samples_pg_test_tenant__";
const OTHER_TENANT = "__samples_pg_test_other__";
const RCP = "__samples_pg_test_R";
const MARKER = "__samples_pg_test_";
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

// FK 链自播（lab_test 近空，samples_receipt_fk → sample_receipts_contract_fk
// RESTRICT → category receipts_category_fk RESTRICT → contracts）：清序子→父
async function cleanupTestRows(s: ReturnType<typeof postgres>) {
  await s`delete from samples where tenant_id in (${TENANT}, ${OTHER_TENANT}) or id like ${MARKER + "%"}`;
  await s`delete from sample_receipts where id like ${MARKER + "%"}`;
  await s`delete from inspection_report_names where code like ${MARKER + "%"}`;
  await s`delete from contracts where id like ${MARKER + "%"}`;
}

async function seedFixture(s: ReturnType<typeof postgres>) {
  await cleanupTestRows(s);
  await s`insert into contracts (id, contract_code, client_unit, project_name, construction_unit, witness_unit, witness, status, created_at, updated_at, tenant_id)
    values (${MARKER + "C"}, ${"HT-SAMPLES-PG"}, ${"甲方单位"}, ${"测试项目"}, ${"施工单位"}, ${"见证单位"}, ${"见证人"}, ${"active"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
  await s`insert into inspection_report_names (code, name, template_path, sort_order, created_at, updated_at)
    values (${MARKER + "CAT"}, ${"样品测试类别"}, ${"templates/samples-pg"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  await s`insert into sample_receipts (id, contract_id, commission_code, commission_date, category_code, received_by, sample_source, test_category, retest_mode, ext, flow_status, flow_history, created_at, updated_at, tenant_id)
    values (${RCP}, ${MARKER + "C"}, ${"WT-SAMPLES-PG"}, ${"2026-11-14"}, ${MARKER + "CAT"}, ${"收样人"}, ${"委托送检"}, ${"常规"}, ${"none"}, ${"{}"}, ${"receiving"}, ${"[]"}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;
}

describe("samples db-queries（pg, lab_test）", { timeout: 90_000 }, () => {
  beforeAll(async () => {
    await seedFixture(await connect());
  });

  afterAll(async () => {
    if (sql) await cleanupTestRows(sql);
    await disconnect();
  });

  it("list：tenant 隔离 + receiptId 精确 + keyword includes（code/name）", async () => {
    const s = await connect();
    const ins = (id: string, tenant: string, code: string, name: string) =>
      s`insert into samples (id, receipt_id, sample_code, sample_name, ext, created_at, updated_at, tenant_id)
        values (${id}, ${RCP}, ${code}, ${name}, ${"{}"}, ${NOW_STAMP}, ${NOW_STAMP}, ${tenant})`;
    await ins("__samples_pg_test_S1", TENANT, "YP-SAMPLES-PG-001", "混凝土试块");
    await ins("__samples_pg_test_S2", TENANT, "YP-SAMPLES-PG-002", "钢筋原材");
    await ins("__samples_pg_test_S3", OTHER_TENANT, "YP-SAMPLES-PG-003", "他租户样品");

    // tenant 隔离：他租户行不可见
    const all = await listSamplesDb(TENANT, {});
    expect(all.some((r) => r.id === "__samples_pg_test_S3")).toBe(false);
    expect(all.filter((r) => r.tenantId === OTHER_TENANT)).toHaveLength(0);

    // receiptId 精确
    const byRcp = await listSamplesDb(TENANT, { receiptId: RCP });
    expect(byRcp.every((r) => r.receiptId === RCP)).toBe(true);
    expect(byRcp.length).toBeGreaterThanOrEqual(2);

    // keyword：sampleCode includes
    const byCode = await listSamplesDb(TENANT, { keyword: "SAMPLES-PG-001" });
    expect(byCode.map((r) => r.id)).toEqual(["__samples_pg_test_S1"]);
    // keyword：sampleName includes
    const byName = await listSamplesDb(TENANT, { keyword: "钢筋" });
    expect(byName.map((r) => r.id)).toEqual(["__samples_pg_test_S2"]);
  });

  it("create→get→update merge→delete 幂等；id/tenantId 不可被 patch 改写", async () => {
    const created = await createSampleDb(TENANT, {
      id: "__samples_pg_test_S4",
      receiptId: RCP,
      sampleCode: "YP-SAMPLES-PG-004",
      sampleName: "水泥试块",
      ext: { batch: "B1" },
      createdAt: NOW_STAMP,
      updatedAt: NOW_STAMP,
    });
    expect(created.sampleCode).toBe("YP-SAMPLES-PG-004");
    expect(created.tenantId).toBe(TENANT);

    const got = await getSampleDb(TENANT, "__samples_pg_test_S4");
    expect(got).not.toBeNull();
    expect(got!.ext).toEqual({ batch: "B1" });
    // 他租户 claim 读不到
    expect(await getSampleDb(OTHER_TENANT, "__samples_pg_test_S4")).toBeNull();

    // update：merge patch；id/tenantId 不被改写
    const patched = await updateSampleDb(TENANT, "__samples_pg_test_S4", {
      sampleName: "改了名",
      id: "__hijack__",
      tenantId: OTHER_TENANT,
    });
    expect(patched!.sampleName).toBe("改了名");
    expect(patched!.id).toBe("__samples_pg_test_S4");
    expect(patched!.tenantId).toBe(TENANT);
    expect((await getSampleDb(TENANT, "__samples_pg_test_S4"))!.sampleName).toBe(
      "改了名",
    );
    // 不存在 → null
    expect(
      await updateSampleDb(TENANT, "__samples_pg_test_NOPE", { sampleName: "x" }),
    ).toBeNull();

    // delete：幂等 boolean
    expect(await deleteSampleDb(TENANT, "__samples_pg_test_S4")).toBe(true);
    expect(await deleteSampleDb(TENANT, "__samples_pg_test_S4")).toBe(false);
    expect(await getSampleDb(TENANT, "__samples_pg_test_S4")).toBeNull();
  });

  it("updateSampleExtDb：整体替换 ext；他租户/不存在 → null", async () => {
    const s = await connect();
    await s`insert into samples (id, receipt_id, sample_code, sample_name, ext, created_at, updated_at, tenant_id)
      values (${"__samples_pg_test_S5"}, ${RCP}, ${"YP-SAMPLES-PG-005"}, ${"ext 替换卡"}, ${JSON.stringify({ a: "1", b: "2" })}, ${NOW_STAMP}, ${NOW_STAMP}, ${TENANT})`;

    const replaced = await updateSampleExtDb(TENANT, "__samples_pg_test_S5", { c: "3" });
    expect(replaced!.ext).toEqual({ c: "3" }); // 整体替换非 merge
    expect((await getSampleDb(TENANT, "__samples_pg_test_S5"))!.ext).toEqual({ c: "3" });

    expect(
      await updateSampleExtDb(TENANT, "__samples_pg_test_NOPE", { x: "1" }),
    ).toBeNull();
    // 他租户 claim = not-found 语义
    expect(
      await updateSampleExtDb(OTHER_TENANT, "__samples_pg_test_S5", { x: "1" }),
    ).toBeNull();
  });
});
