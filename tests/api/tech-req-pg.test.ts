// tests/api/tech-req-pg.test.ts — tech-req 域 db-queries 直调（lab_test，ADR-0020 真库硬依赖）。
//
// 0016 conditions 第 4 键镜像（2026-12-10，#11，rules 4da6793 同面缺陷批）：
// shared drizzle/0016_spec_axis_conditions_pk 已把 PK 8→9 列（conditions
// NOT NULL DEFAULT ''），本仓 schema/queries 副本 stale——dup 预查 8 键漏
// conditions（同 8 键不同条件误判 dup→false）、sentinel/PK 键集无 conditions
// （3 键路径可撞变体行、conditions 可被 PATCH 改写）。tech-req 域查询现无
// live 路由消费方（仅 db-queries.ts re-export），直调 db 函数钉行为面。
// 自播 marker `__techreq_pg_test_`；FK 三键用种子现行行 OBJ-SP01-P1/IP-0001/
// GB18242-2008（rules 同款，该三元组无种子 TR 行，整键清安全）。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import {
  listTechReqDb,
  getTechReqDb,
  createTechReqDb,
  updateTechReqDb,
  deleteTechReqDb,
} from "@/lib/db-queries";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

const MARKER = "__techreq_pg_test_";
const OBJ = "OBJ-SP01-P1";
const PARAM = "IP-0001";
const STD = "GB18242-2008";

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

async function cleanup(s: ReturnType<typeof postgres>) {
  // 变体行（marker 条件/牌号）+ 哨兵行（该三元组无种子行，rules cleanupAll 同款整键清）
  await s`delete from inspection_technical_requirements
         where inspection_object_code = ${OBJ}
           and inspection_parameter_code = ${PARAM}
           and judgment_standard_code = ${STD}`;
}

beforeAll(async () => {
  await cleanup(await connect());
});

afterAll(async () => {
  await cleanup(await connect());
  await disconnect();
});

const BASE = {
  inspectionObjectCode: OBJ,
  inspectionParameterCode: PARAM,
  judgmentStandardCode: STD,
  comparison: "≥",
};

describe("tech-req pg 0016 conditions 第 4 键", () => {
  it("create dup 键含 conditions：同 8 键不同 conditions=不同行（双 true），同 9 键才 false；显式 null 归一 ''", async () => {
    const s = await connect();
    try {
      const x = await createTechReqDb({ ...BASE, conditions: `${MARKER}X` });
      expect(x).not.toBe(false);
      // 同 8 键不同 conditions = 9 键不同行——dup 预查漏 conditions 时误判
      // dup→false（红）；9 键预查下为真行。
      const y = await createTechReqDb({ ...BASE, conditions: `${MARKER}Y` });
      expect(y).not.toBe(false);
      expect((y as Record<string, unknown>).conditions).toBe(`${MARKER}Y`);
      // 同 9 键 = 真重复 → false
      const dup = await createTechReqDb({ ...BASE, conditions: `${MARKER}Y` });
      expect(dup).toBe(false);
      // 显式 null conditions → '' 归一（NOT NULL DEFAULT ''，透传 null 即 23502→500）
      const nulled = await createTechReqDb({
        ...BASE,
        conditions: null,
        brand: `${MARKER}NULL`,
      });
      expect(nulled).not.toBe(false);
      expect((nulled as Record<string, unknown>).conditions).toBe("");
    } finally {
      await cleanup(s);
    }
  });

  it("get 哨兵寻址含 conditions：三键路径只命中 conditions='' 行，不撞 conditions 变体行", async () => {
    const s = await connect();
    try {
      // 先插 conditions 变体行（旧实现哨兵 where 无 conditions 过滤时
      // limit(1) 可能撞上它），再插哨兵行。
      await createTechReqDb({
        ...BASE,
        conditions: `${MARKER}KEEP`,
        sortOrder: 1,
      });
      const sentinel = await createTechReqDb({ ...BASE, sortOrder: 2 });
      expect(sentinel).not.toBe(false);
      const got = await getTechReqDb(OBJ, PARAM, STD);
      expect(got).not.toBeNull();
      expect(got!.conditions).toBe("");
    } finally {
      await cleanup(s);
    }
  });

  it("update PATCH 语义含 conditions：PK 键成员不可被 patch 改写，且只波及哨兵行", async () => {
    const s = await connect();
    try {
      await createTechReqDb({
        ...BASE,
        conditions: `${MARKER}KEEP`,
        unit: "MPa",
        sortOrder: 1,
      });
      await createTechReqDb({ ...BASE, unit: "MPa", sortOrder: 2 });
      const updated = await updateTechReqDb(OBJ, PARAM, STD, {
        unit: "kN",
        conditions: "SHOULD-NOT-CHANGE",
      });
      expect(updated).not.toBeNull();
      expect(updated!.unit).toBe("kN");
      expect(updated!.conditions).toBe("");
      // 变体行不被波及（旧实现哨兵 where 无 conditions 过滤时 PUT 波及双行）
      const kept = await listTechReqDb({
        inspectionObjectCode: OBJ,
        inspectionParameterCode: PARAM,
        judgmentStandardCode: STD,
      });
      const variant = kept.find((r) => r.conditions === `${MARKER}KEEP`);
      expect(variant).toBeTruthy();
      expect(variant!.unit).toBe("MPa");
    } finally {
      await cleanup(s);
    }
  });

  it("delete 只删哨兵行：conditions 变体行保留", async () => {
    const s = await connect();
    try {
      await createTechReqDb({
        ...BASE,
        conditions: `${MARKER}KEEP`,
        sortOrder: 1,
      });
      await createTechReqDb({ ...BASE, sortOrder: 2 });
      expect(await deleteTechReqDb(OBJ, PARAM, STD)).toBe(true);
      const left = await listTechReqDb({
        inspectionObjectCode: OBJ,
        inspectionParameterCode: PARAM,
        judgmentStandardCode: STD,
      });
      expect(left).toHaveLength(1);
      expect(left[0]!.conditions).toBe(`${MARKER}KEEP`);
    } finally {
      await cleanup(s);
    }
  });
});
