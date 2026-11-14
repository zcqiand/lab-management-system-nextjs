// tests/api/inspection-links-pg.test.ts — inspection/links 4 junction 域 db-queries
// 直调（lab_test，ADR-0020 真库硬依赖）。B1 Phase3：mock fixtures 数组 → PG 迁移
// 的行为锚点——listInspectionLinksDb / createInspectionLinkDb / deleteInspectionLinkDb：
//   list   → {items, total, page, pageSize}（wrapLinks 4 字段，total=过滤后长度）
//   create → onConflictDoNothing 幂等（204 面由路由层持有）
//   delete → query 全键等值删（未命中也幂等；PG PK 下全键匹配至多一行）
// 自播种子：marker 拓扑照 dict-pg.test.ts 同款（FK 父码自给，不依赖预种子面）。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import {
  listInspectionLinksDb,
  createInspectionLinkDb,
  deleteInspectionLinkDb,
} from "@/lib/db-queries";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

const MARKER = "__links_pg_test_";
const SP = `${MARKER}SP`;
const OBJ = `${MARKER}OBJ`;
const IP = `${MARKER}IP`;
const IP_OTHER = `${MARKER}IP-OTHER`;
const STD = `${MARKER}STD`;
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
  // children → parents
  await s`delete from inspection_standard_parameters where inspection_standard_code = ${STD} or inspection_parameter_code like ${MARKER + "%"}`;
  await s`delete from inspection_object_standards where inspection_object_code = ${OBJ} or inspection_standard_code = ${STD}`;
  await s`delete from inspection_object_parameters where inspection_object_code = ${OBJ} or inspection_parameter_code like ${MARKER + "%"}`;
  await s`delete from inspection_specialty_objects where inspection_specialty_code = ${SP} or inspection_object_code = ${OBJ}`;
  await s`delete from inspection_standards where code like ${MARKER + "%"}`;
  await s`delete from inspection_parameters where code like ${MARKER + "%"}`;
  await s`delete from inspection_objects where code like ${MARKER + "%"}`;
  await s`delete from inspection_specialties where code like ${MARKER + "%"}`;
}

async function seedFixture(s: ReturnType<typeof postgres>) {
  await cleanupTestRows(s);
  await s`insert into inspection_specialties (code, official_no, name, sort_order, created_at, updated_at)
    values (${SP}, ${MARKER + "off"}, ${"links测试专项"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  await s`insert into inspection_objects (code, source_project_no, source_project_name, name, sort_order, created_at, updated_at)
    values (${OBJ}, ${"T"}, ${"links测试项目"}, ${"links测试对象"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  await s`insert into inspection_parameters (code, name, raw_name, canonical_name, sort_order, created_at, updated_at)
    values (${IP}, ${"links测试参数"}, ${"A"}, ${"A"}, 9999, ${NOW_STAMP}, ${NOW_STAMP}),
           (${IP_OTHER}, ${"links测试对照参数"}, ${"B"}, ${"B"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  await s`insert into inspection_standards (code, name, sort_order, created_at, updated_at)
    values (${STD}, ${"links测试标准"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
}

describe("inspection/links 4 域 db-queries（pg, lab_test）", { timeout: 90_000 }, () => {
  beforeAll(async () => {
    await seedFixture(await connect());
  });

  afterAll(async () => {
    if (sql) await cleanupTestRows(sql);
    await disconnect();
  });

  it("object-parameter：create → list 过滤可见 → delete 幂等清场", async () => {
    await createInspectionLinkDb("object-parameter", {
      inspectionObjectCode: OBJ,
      inspectionParameterCode: IP,
      remark: MARKER + "op",
    });
    // 幂等：重复 create 不炸（onConflictDoNothing）
    await createInspectionLinkDb("object-parameter", {
      inspectionObjectCode: OBJ,
      inspectionParameterCode: IP,
      remark: MARKER + "op",
    });
    const listed = await listInspectionLinksDb(
      "object-parameter",
      new URLSearchParams({ inspectionObjectCode: OBJ }),
    );
    expect(listed.total).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(listed.items)).toBe(true);
    expect(listed).toHaveProperty("page");
    expect(listed).toHaveProperty("pageSize");
    const hit = listed.items.find(
      (r) => r.inspectionParameterCode === IP && r.remark === MARKER + "op",
    );
    expect(hit).toBeDefined();

    await deleteInspectionLinkDb(
      "object-parameter",
      new URLSearchParams({ inspectionObjectCode: OBJ, inspectionParameterCode: IP }),
    );
    const after = await listInspectionLinksDb(
      "object-parameter",
      new URLSearchParams({ inspectionObjectCode: OBJ }),
    );
    expect(after.items).toHaveLength(0);
    // 未命中 delete 也幂等（不炸）
    await deleteInspectionLinkDb(
      "object-parameter",
      new URLSearchParams({ inspectionObjectCode: OBJ, inspectionParameterCode: IP }),
    );
  });

  it("object-standard：create/list/delete 同形状（role 列可带）", async () => {
    await createInspectionLinkDb("object-standard", {
      inspectionObjectCode: OBJ,
      inspectionStandardCode: STD,
      role: "TESTING",
      remark: MARKER + "os",
    });
    const listed = await listInspectionLinksDb(
      "object-standard",
      new URLSearchParams({ inspectionStandardCode: STD }),
    );
    expect(listed.items.some((r) => r.remark === MARKER + "os")).toBe(true);
    await deleteInspectionLinkDb(
      "object-standard",
      new URLSearchParams({ inspectionObjectCode: OBJ, inspectionStandardCode: STD }),
    );
    const after = await listInspectionLinksDb(
      "object-standard",
      new URLSearchParams({ inspectionObjectCode: OBJ }),
    );
    expect(after.items).toHaveLength(0);
  });

  it("specialty-object / standard-parameter：四域同接口", async () => {
    await createInspectionLinkDb("specialty-object", {
      inspectionSpecialtyCode: SP,
      inspectionObjectCode: OBJ,
    });
    const so = await listInspectionLinksDb(
      "specialty-object",
      new URLSearchParams({ inspectionSpecialtyCode: SP }),
    );
    expect(so.items).toHaveLength(1);
    await deleteInspectionLinkDb(
      "specialty-object",
      new URLSearchParams({ inspectionSpecialtyCode: SP, inspectionObjectCode: OBJ }),
    );

    await createInspectionLinkDb("standard-parameter", {
      inspectionStandardCode: STD,
      inspectionParameterCode: IP,
    });
    // 别名参数：standardCode → inspectionStandardCode 列（msw handler 同款）。
    // aliases 由调用方显式传（route 层注入；db 层未知键静默忽略——漏传=过滤失效
    // 返回全表，全量并行时他 marker 行混入假红，2026-11-14 实录）
    const sp = await listInspectionLinksDb(
      "standard-parameter",
      new URLSearchParams({ standardCode: STD }),
      { standardCode: "inspectionStandardCode" },
    );
    expect(sp.items).toHaveLength(1);
    expect(sp.items[0]!.inspectionParameterCode).toBe(IP);
    await deleteInspectionLinkDb(
      "standard-parameter",
      new URLSearchParams({ inspectionStandardCode: STD, inspectionParameterCode: IP }),
    );
    const after = await listInspectionLinksDb(
      "standard-parameter",
      new URLSearchParams({ inspectionStandardCode: STD }),
    );
    expect(after.items).toHaveLength(0);
  });
});
