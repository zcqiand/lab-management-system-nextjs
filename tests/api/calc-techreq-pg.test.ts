// B1 Phase3 9a 批6：calc-methods + tech-req 翻 PG —— db 层与 route 层行为钉。
//
// Ruling R6-1：calc PK 3 键(object,parameter,standard)，复合键路径仅 2 段
// (object,parameter)——lab_dev 实存歧义组（OBJ-SP01-P1/IP-0003 ×2 standard），
// 前端零消费复合键路径（grep 实证，仅 CT 用）；裁定 2 键路径 = standard 升序首个
// （mock find 首个语义的确定性化）。
// Ruling R6-2：契约 CreateCalculationMethodRequest.testingStandardCode 可空，但 DB
// 列 NN+PK 成员+FK——PG 面 POST 缺必填列（calc: testingStandardCode；techreq:
// comparison）→ 400 指名必填，禁 null 兜底。CT write body 补齐挂账收官批。
// Ruling R6-3：两表无 tenant_id = 平台级编目（springboot CalculationMethodKey
// 注释同语义）——撤 mock 时代 tech-req 租户过滤，认证但全局（standards 域先例）。
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import type { NextRequest } from "next/server";
import postgres from "postgres";
import {
  listCalcMethodsDb,
  getCalcMethodDb,
  createCalcMethodDb,
  updateCalcMethodDb,
  deleteCalcMethodDb,
  listTechReqDb,
  getTechReqDb,
  createTechReqDb,
  updateTechReqDb,
  deleteTechReqDb,
} from "@/lib/db-queries";
import {
  POST as calcPost,
  GET as calcListGet,
} from "@/app/api/calculation-methods/route";
import {
  GET as calcOneGet,
  PUT as calcOnePut,
  DELETE as calcOneDelete,
} from "@/app/api/calculation-methods/[id]/[parameter]/route";
import { POST as trPost, GET as trListGet } from "@/app/api/technical-requirements/route";
import {
  GET as trOneGet,
  PUT as trOnePut,
  DELETE as trOneDelete,
} from "@/app/api/technical-requirements/[id]/[parameter]/[standard]/route";
import { LabJwtSigner } from "@/lib/auth/jwt";

const signer = new LabJwtSigner(
  "dev-key-32-bytes-minimum-length!",
  "lab-management-system",
  3600,
  604800,
);
const AUTHZ = `Bearer ${signer.issue("USER-A", "acme")}`;

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";
const MARK = "__cm6_";
const NOW_STAMP = "2026-11-14T00:00:00Z";
let pgsql: ReturnType<typeof postgres> | null = null;

function req(url: string, init?: RequestInit): NextRequest {
  // handler 形参标注 NextRequest，但只消费 Request 面（url/headers/json）——
  // 裸 Request 断言直通（同 fixtures-token.test.ts 先例）
  return new Request(url, {
    ...init,
    headers: { authorization: AUTHZ, ...(init?.headers as Record<string, string>) },
  }) as unknown as NextRequest;
}

beforeAll(async () => {
  pgsql = postgres(DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  await pgsql`select 1 as ok`;
  await pgsql`delete from inspection_calculation_methods where inspection_object_code like ${MARK + "%"}`;
  await pgsql`delete from inspection_technical_requirements where inspection_object_code like ${MARK + "%"}`;
  await pgsql`delete from inspection_objects where code like ${MARK + "%"}`;
  await pgsql`delete from inspection_parameters where code like ${MARK + "%"}`;
  await pgsql`delete from inspection_standards where code like ${MARK + "%"}`;
  await pgsql`insert into inspection_objects (code, source_project_no, source_project_name, name, created_at, updated_at)
    values (${MARK + "OBJ"}, ${"SP6"}, ${"批6源项目"}, ${"批6对象"}, ${NOW_STAMP}, ${NOW_STAMP})`;
  await pgsql`insert into inspection_parameters (code, name, raw_name, canonical_name, created_at, updated_at)
    values (${MARK + "IP"}, ${"批6参数"}, ${"A"}, ${"A"}, ${NOW_STAMP}, ${NOW_STAMP})`;
  await pgsql`insert into inspection_standards (code, name, created_at, updated_at)
    values (${MARK + "STD-A"}, ${"批6标准A"}, ${NOW_STAMP}, ${NOW_STAMP})`;
  await pgsql`insert into inspection_standards (code, name, created_at, updated_at)
    values (${MARK + "STD-B"}, ${"批6标准B"}, ${NOW_STAMP}, ${NOW_STAMP})`;
});

afterAll(async () => {
  if (!pgsql) return;
  await pgsql`delete from inspection_calculation_methods where inspection_object_code like ${MARK + "%"}`;
  await pgsql`delete from inspection_technical_requirements where inspection_object_code like ${MARK + "%"}`;
  await pgsql`delete from inspection_objects where code like ${MARK + "%"}`;
  await pgsql`delete from inspection_parameters where code like ${MARK + "%"}`;
  await pgsql`delete from inspection_standards where code like ${MARK + "%"}`;
  await pgsql.end({ timeout: 1 });
  pgsql = null;
});

describe("calc-methods db 层（批6）", () => {
  it("create → get(2键首个) → update → delete 全链；dup(3键) → false", async () => {
    const row = {
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      testingStandardCode: MARK + "STD-A",
      algorithmType: "manual",
      formula: "x*2",
      sortOrder: 7,
    };
    const created = await createCalcMethodDb(row);
    if (created === false) throw new Error("首插不应 dup false");
    expect(created.formula).toBe("x*2");

    const dup = await createCalcMethodDb({ ...row, formula: "y*3" });
    expect(dup).toBe(false); // PK 3 键冲突

    const got = await getCalcMethodDb(MARK + "OBJ", MARK + "IP");
    expect(got).not.toBeNull();
    expect(got!.testingStandardCode).toBe(MARK + "STD-A");

    const updated = await updateCalcMethodDb(MARK + "OBJ", MARK + "IP", {
      formula: "x*4",
      updatedAt: NOW_STAMP,
    });
    expect(updated!.formula).toBe("x*4");

    expect(await deleteCalcMethodDb(MARK + "OBJ", MARK + "IP")).toBe(true);
    expect(await getCalcMethodDb(MARK + "OBJ", MARK + "IP")).toBeNull();
    expect(await deleteCalcMethodDb(MARK + "OBJ", MARK + "IP")).toBe(false); // 幂等
  });

  it("2 键歧义取 standard 升序首个（R6-1）", async () => {
    const base = {
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      algorithmType: "manual",
    };
    await createCalcMethodDb({
      ...base,
      testingStandardCode: MARK + "STD-B",
      formula: "B",
    });
    await createCalcMethodDb({
      ...base,
      testingStandardCode: MARK + "STD-A",
      formula: "A",
    });
    const got = await getCalcMethodDb(MARK + "OBJ", MARK + "IP");
    expect(got!.testingStandardCode).toBe(MARK + "STD-A"); // 升序首个
    const all = await listCalcMethodsDb({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
    });
    expect(all.length).toBe(2);
    // 清场：2 键 delete 删该 obj+param 全部 standard 行（R6-1 delete 语义）
    expect(await deleteCalcMethodDb(MARK + "OBJ", MARK + "IP")).toBe(true);
    expect(await listCalcMethodsDb({ inspectionObjectCode: MARK + "OBJ" })).toHaveLength(
      0,
    );
  });
});

describe("tech-req db 层（批6）", () => {
  it("create → get(3键) → update → delete；缺 comparison NN 列由 route 400（此处 db 直插带 comparison）", async () => {
    const row = {
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: MARK + "STD-A",
      comparison: "≥",
      valueType: "numeric",
      targetValue: "42.5",
      unit: "MPa",
    };
    const created = await createTechReqDb(row);
    if (created === false) throw new Error("首插不应 dup false");
    expect(created.targetValue).toBe("42.5");

    const dup = await createTechReqDb(row);
    expect(dup).toBe(false);

    expect(await getTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A")).not.toBeNull();
    expect(await getTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-B")).toBeNull();

    const updated = await updateTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A", {
      targetValue: "50",
      updatedAt: NOW_STAMP,
    });
    expect(updated!.targetValue).toBe("50");

    expect(await deleteTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A")).toBe(true);
    expect(await getTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A")).toBeNull();
  });

  it("list 过滤三键独立可用（平台级无租户过滤，R6-3）", async () => {
    const mk = (std: string) => ({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: std,
      comparison: "≤",
      valueType: "numeric",
    });
    await createTechReqDb(mk(MARK + "STD-A"));
    await createTechReqDb(mk(MARK + "STD-B"));
    const byObj = await listTechReqDb({ inspectionObjectCode: MARK + "OBJ" });
    expect(byObj.length).toBe(2);
    const byStd = await listTechReqDb({ judgmentStandardCode: MARK + "STD-B" });
    expect(byStd.length).toBe(1);
    expect(byStd[0]!.judgmentStandardCode).toBe(MARK + "STD-B");
    await deleteTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A");
    await deleteTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-B");
  });

  // V020（2026-11-15 方案 A 人批）：PK 扩维 3→8 键——变体行入库通路。
  // 同 3 键不同 brand 各自成行；8 键全等才 dup false；list 同键变体按 brand 升序稳定。
  // 账 51（2026-11-18 人裁）：三键寻址=精确命中 '' 哨兵行（六后端 spring 语义统一，
  // 旧族级语义作废）——GET/PUT/DELETE 三键只作用于变体列全 '' 的行，变体行不入寻址。
  it("变体行：同 3 键不同 brand 均可插（PK 8 键）；8 键全等才 dup；list 稳定序；三键寻址精确命中 '' 行（账 51）", async () => {
    const base = {
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: MARK + "STD-A",
      comparison: "≥",
      valueType: "numeric",
    };
    const a = await createTechReqDb({ ...base, brand: "HRB400", minValue: "400" });
    if (a === false) throw new Error("首插不应 false");
    const b = await createTechReqDb({ ...base, brand: "HRB500", minValue: "500" });
    if (b === false)
      throw new Error("同 3 键不同 brand 不应判 dup（PK 8 键 V020）——变体行入库通路");
    expect(b.minValue).toBe("500.0000"); // numeric(12,4) 回读带 4 位小数

    const dup = await createTechReqDb({ ...base, brand: "HRB400", minValue: "999" });
    expect(dup).toBe(false); // 8 键全等才 dup；HRB400 行 min 值不被覆盖
    const all = await listTechReqDb({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: MARK + "STD-A",
    });
    expect(all.length).toBe(2);
    const brands = all.map((r) => r.brand as string);
    expect(brands).toEqual(["HRB400", "HRB500"]); // brand 升序稳定序
    const first = all[0];
    if (!first) throw new Error("all[0] 缺失");
    expect(first.minValue).toBe("400.0000"); // dup 未覆盖首行

    // 账 51 精确行级：族内只有变体行、无 '' 行 → 三键 GET/PUT/DELETE 全不命中
    expect(await getTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A")).toBeNull();
    const patchedMiss = await updateTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A", {
      remark: "x",
    });
    expect(patchedMiss).toBeNull(); // 404 面（旧族级语义会 patch 全族，作废）
    expect(await deleteTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A")).toBe(false);
    // 变体行不被波及
    expect(
      (
        await listTechReqDb({
          inspectionObjectCode: MARK + "OBJ",
          inspectionParameterCode: MARK + "IP",
          judgmentStandardCode: MARK + "STD-A",
        })
      ).length,
    ).toBe(2);

    // 落一行 '' 哨兵行（变体缺省归一 ''）→ 三键寻址命中且只命中该行
    const s = await createTechReqDb({ ...base, minValue: "0" });
    if (s === false) throw new Error("'' 哨兵行首插不应 false");
    const got = await getTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A");
    expect(got?.brand).toBe(""); // 精确命中 '' 行，非族首变体行
    const patchedOk = await updateTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A", {
      remark: "sentinel",
    });
    expect(patchedOk?.remark).toBe("sentinel");
    // PATCH 只落 '' 行，变体行数值列不被波及
    const afterPatch = await listTechReqDb({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: MARK + "STD-A",
    });
    expect(afterPatch.length).toBe(3);
    expect(afterPatch.find((r) => r.brand === "HRB400")?.minValue).toBe("400.0000");

    // DELETE 只删 '' 行，变体族保留
    expect(await deleteTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A")).toBe(true);
    const afterDelete = await listTechReqDb({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: MARK + "STD-A",
    });
    expect(afterDelete.length).toBe(2); // 两变体行仍在（旧族级断言「删全族」作废）
    expect(afterDelete.map((r) => r.brand as string).sort()).toEqual([
      "HRB400",
      "HRB500",
    ]);
  });

  // 终审 Important #1（2026-11-15）：契约 optional 面合法的显式 null 变体列——
  // dup 预查已按 '' 判重，insert vals 原样透传 null 则炸 NOT NULL（23502→500，
  // DEFAULT 不兜底显式 NULL）——直插 null 变体列须归一 '' 落行。
  it("createTechReqDb 直插 brand:null → 归一 '' 落行（显式 NULL 防线）", async () => {
    const created = await createTechReqDb({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: MARK + "STD-B",
      comparison: "≥",
      valueType: "numeric",
      brand: null,
      model: null,
      spec: null,
      grade: null,
      sieve: null,
      remark: "null归一行",
    } as never);
    if (created === false) throw new Error("null 变体列不应判 dup");
    expect(created.brand).toBe("");
    expect(created.sieve).toBe("");
    expect(await deleteTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-B")).toBe(true);
  });
});

describe("calc/techreq route 层（批6）", () => {
  it("calc POST 缺 testingStandardCode → 400 指名必填（R6-2）；带全 → 201 落 PG 读回", async () => {
    const bad = await calcPost(
      req("http://test/api/calculation-methods", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inspectionObjectCode: MARK + "OBJ",
          inspectionParameterCode: MARK + "IP",
          formula: "x*2",
        }),
      }),
    );
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { message: string }).message).toContain(
      "testingStandardCode",
    );

    const ok = await calcPost(
      req("http://test/api/calculation-methods", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inspectionObjectCode: MARK + "OBJ",
          inspectionParameterCode: MARK + "IP",
          testingStandardCode: MARK + "STD-B",
          formula: "route*2",
        }),
      }),
    );
    expect(ok.status).toBe(201);
    const body = (await ok.json()) as { id: string; formula: string };
    expect(body.id).toMatch(/^cr-/);

    const got = await calcOneGet(
      req(
        "http://test/api/calculation-methods/x/y"
          .replace("x", MARK + "OBJ")
          .replace("y", MARK + "IP"),
      ),
      { params: { id: MARK + "OBJ", parameter: MARK + "IP" } },
    );
    expect(got.status).toBe(200);
    expect(((await got.json()) as { formula: string }).formula).toBe("route*2");

    const put = await calcOnePut(
      req("http://test/api/calculation-methods/p/p", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ formula: "route*4" }),
      }),
      { params: { id: MARK + "OBJ", parameter: MARK + "IP" } },
    );
    expect(put.status).toBe(200);

    const del = await calcOneDelete(req("http://test/api/calculation-methods/x/y"), {
      params: { id: MARK + "OBJ", parameter: MARK + "IP" },
    });
    expect([200, 204]).toContain(del.status);
  });

  it("techreq POST 缺 comparison → 400 指名必填（R6-2）；三元组 GET/PUT/DELETE 全链", async () => {
    const bad = await trPost(
      req("http://test/api/technical-requirements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inspectionObjectCode: MARK + "OBJ",
          inspectionParameterCode: MARK + "IP",
          judgmentStandardCode: MARK + "STD-A",
          requirement: "≥ 42.5 MPa", // 契约旧键：表无此列，列集过滤丢弃（CT body 同形状）
        }),
      }),
    );
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { message: string }).message).toContain("comparison");

    const ok = await trPost(
      req("http://test/api/technical-requirements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inspectionObjectCode: MARK + "OBJ",
          inspectionParameterCode: MARK + "IP",
          judgmentStandardCode: MARK + "STD-A",
          comparison: "≥",
          requirement: "≥ 42.5 MPa",
        }),
      }),
    );
    expect(ok.status).toBe(201);

    const path = `http://test/api/technical-requirements/${encodeURIComponent(MARK + "OBJ")}/${MARK + "IP"}/${encodeURIComponent(MARK + "STD-A")}`;
    const got = await trOneGet(req(path), {
      params: { id: MARK + "OBJ", parameter: MARK + "IP", standard: MARK + "STD-A" },
    });
    expect(got.status).toBe(200);
    expect(((await got.json()) as { id: string }).id).toMatch(/^tr-/);

    const put = await trOnePut(
      req(path, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetValue: "50" }),
      }),
      { params: { id: MARK + "OBJ", parameter: MARK + "IP", standard: MARK + "STD-A" } },
    );
    expect(put.status).toBe(200);

    const del = await trOneDelete(req(path), {
      params: { id: MARK + "OBJ", parameter: MARK + "IP", standard: MARK + "STD-A" },
    });
    expect([200, 204]).toContain(del.status);
    expect(await getTechReqDb(MARK + "OBJ", MARK + "IP", MARK + "STD-A")).toBeNull();
  });
});

// 验收修（2026-11-22 用户屏上实锤「技术要求没有定位到」）：types.ts:10 契约注记
// 「lab 后端 list 响应会附加派生 id」——single/POST 两路由实现了（tr-/cr-），
// list GET 漏实现（B1 fixtures→PG 迁移丢失）。前端下拉 option value=r.id 全
// undefined → select 恒显示「——」且 ext.techReqId 锚失位。
describe("list GET 附加派生 id（tr-/cr-）", () => {
  it("tech-req list GET 每行带 id=tr-<obj>-<param>-<std>", async () => {
    await createTechReqDb({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      judgmentStandardCode: MARK + "STD-B",
      comparison: "≥",
      valueType: "numeric",
      judgmentMode: "manual",
      verificationStatus: "draft",
      sortOrder: 1,
      createdAt: NOW_STAMP,
      updatedAt: NOW_STAMP,
    });
    const res = await trListGet(
      req(`http://localhost/api/technical-requirements?inspectionObjectCode=${MARK}OBJ`),
    );
    expect(res.status).toBe(200);
    const rows = (await res.json()) as Array<Record<string, string>>;
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(
        r.id,
        `list 行 ${r.judgmentStandardCode} 须带派生 id（types.ts 契约注记）`,
      ).toBe(
        `tr-${r.inspectionObjectCode}-${r.inspectionParameterCode}-${r.judgmentStandardCode}`,
      );
    }
  });

  it("calc-methods list GET 每行带 id=cr-<obj>-<param>", async () => {
    await createCalcMethodDb({
      inspectionObjectCode: MARK + "OBJ",
      inspectionParameterCode: MARK + "IP",
      testingStandardCode: MARK + "STD-A",
      algorithmType: "manual",
      sortOrder: 1,
    });
    const res = await calcListGet(
      req(`http://localhost/api/calculation-methods?inspectionObjectCode=${MARK}OBJ`),
    );
    expect(res.status).toBe(200);
    const rows = (await res.json()) as Array<Record<string, string>>;
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.id, "list 行须带派生 id（同 POST/single 面）").toBe(
        `cr-${r.inspectionObjectCode}-${r.inspectionParameterCode}`,
      );
    }
  });
});
