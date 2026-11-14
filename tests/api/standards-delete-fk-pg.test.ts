// tests/api/standards-delete-fk-pg.test.ts — V018 批H FK 行为变更的 HTTP 面：
// calc_rule_standard_fk 自 set null 改 no action 后，删除仍被 calc 引用的标准码
// 须由路由显式映射为 409 STANDARD_IN_USE（照 receipts 23503→400 先例；
// 裸 23503 重抛 = 无结构 500，字典维护者无从下手）。
// 自播种子：marker 前缀 __std_fk_test_（dict-pg.test.ts 同款），lab_test 空库可跑。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { NextRequest } from "next/server";
import { DELETE } from "@/app/api/inspection/standards/[code]/route";
import { LabJwtSigner } from "@/lib/auth/jwt";

const MARKER = "__std_fk_test_";
const OBJ = `${MARKER}OBJ`;
const IP = `${MARKER}IP`;
const STD = `${MARKER}STD`;
const NOW = "2026-11-14T00:00:00Z";
const TENANT = "acme";

const signer = new LabJwtSigner(
  "dev-key-32-bytes-minimum-length!",
  "lab-management-system",
  3600,
  604800,
);
const AUTHZ = `Bearer ${signer.issue("USER-A", TENANT)}`;

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

let sql: ReturnType<typeof postgres> | null = null;

async function connect() {
  if (sql) return sql;
  sql = postgres(DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  await sql`select 1 as ok`;
  return sql;
}

async function cleanup(s: ReturnType<typeof postgres>) {
  await s`delete from inspection_calculation_methods where inspection_object_code = ${OBJ}`;
  await s`delete from inspection_standard_parameters where inspection_standard_code = ${STD} or inspection_parameter_code = ${IP}`;
  await s`delete from inspection_object_standards where inspection_object_code = ${OBJ} or inspection_standard_code = ${STD}`;
  await s`delete from inspection_object_parameters where inspection_object_code = ${OBJ}`;
  await s`delete from inspection_standards where code like ${MARKER + "%"}`;
  await s`delete from inspection_parameters where code like ${MARKER + "%"}`;
  await s`delete from inspection_objects where code like ${MARKER + "%"}`;
}

describe(
  "DELETE /api/inspection/standards/:code 被 calc 引用 → 409（V018 FK no action）",
  { timeout: 90_000 },
  () => {
    beforeAll(async () => {
      const s = await connect();
      await cleanup(s);
      await s`insert into inspection_objects (code, source_project_no, source_project_name, name, sort_order, created_at, updated_at)
        values (${OBJ}, ${"T"}, ${"FK测试项目"}, ${"FK测试对象"}, 9999, ${NOW}, ${NOW})`;
      await s`insert into inspection_parameters (code, name, raw_name, canonical_name, sort_order, created_at, updated_at)
        values (${IP}, ${"FK测试参数"}, ${"FK"}, ${"FK"}, 9999, ${NOW}, ${NOW})`;
      await s`insert into inspection_standards (code, name, sort_order, created_at, updated_at)
        values (${STD}, ${"FK测试标准"}, 9999, ${NOW}, ${NOW})`;
      await s`insert into inspection_object_parameters (inspection_object_code, inspection_parameter_code, created_at, updated_at)
        values (${OBJ}, ${IP}, ${NOW}, ${NOW})`;
      await s`insert into inspection_object_standards (inspection_object_code, inspection_standard_code, role, created_at, updated_at)
        values (${OBJ}, ${STD}, ${"TESTING"}, ${NOW}, ${NOW})`;
      await s`insert into inspection_standard_parameters (inspection_standard_code, inspection_parameter_code, created_at, updated_at)
        values (${STD}, ${IP}, ${NOW}, ${NOW})`;
      // calc 引用行——V018 起该 FK 是 no action（批H 行为变更的事实锚）
      await s`insert into inspection_calculation_methods
        (inspection_object_code, inspection_parameter_code, testing_standard_code, algorithm_type, created_at, updated_at)
        values (${OBJ}, ${IP}, ${STD}, ${"manual"}, ${NOW}, ${NOW})`;
    });

    afterAll(async () => {
      if (sql) await cleanup(sql);
      if (sql) await sql.end({ timeout: 1 });
      sql = null;
    });

    it("标准仍被 calc 引用时 DELETE → 409 STANDARD_IN_USE，且标准行未被删", async () => {
      const req = new NextRequest(`http://test/api/inspection/standards/${STD}`, {
        method: "DELETE",
        headers: { authorization: AUTHZ },
      });
      const res = await DELETE(req, { params: { code: STD } });
      expect(res.status).toBe(409);
      const body = (await res.json()) as { code?: string };
      expect(body.code).toBe("STANDARD_IN_USE");
      const s = await connect();
      const rows = await s`select code from inspection_standards where code = ${STD}`;
      expect(rows.length).toBe(1);
    });
  },
);
