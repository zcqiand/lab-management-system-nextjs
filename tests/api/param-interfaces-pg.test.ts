// tests/api/param-interfaces-pg.test.ts — param-interfaces / report-name-interfaces
// 两域 db-queries 直调（lab_test，ADR-0020 真库硬依赖）。B1 Phase3：mock fixtures
// 数组 → PG 迁移的行为锚点（响应语义真相源 = 各 route.ts 现行为）：
//   dict CRUD：code PK；create dup → false（路由层转 400「关联已存在」族文案）；
//   update = PATCH 语义（merge patch + updatedAt）；delete 幂等 boolean；
//   links：dup = PG PK（pi=param+iface / rni=rn+ric，B1 Phase3 Ruling：mock
//          三元组语义与 PK 矛盾退役）→ false；
//          delete 按 2 键幂等（契约 unlink 未命中也 204）。
// 自播种子：marker 父码（inspection_parameters/report_names/standards）供 links FK。
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import {
  listInterfaceDictDb,
  getInterfaceDictDb,
  createInterfaceDictDb,
  updateInterfaceDictDb,
  deleteInterfaceDictDb,
  listInterfaceLinksDb,
  createInterfaceLinkDb,
  deleteInterfaceLinkDb,
} from "@/lib/db-queries";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";

const MARKER = "__iface_pg_test_";
const PI = `${MARKER}PI-001`;
const RNI = `${MARKER}RNI-001`;
const IP = `${MARKER}IP`;
const RN = `${MARKER}RN`;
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
  await s`delete from inspection_param_interface_links where param_interface_code like ${MARKER + "%"} or inspection_parameter_code like ${MARKER + "%"}`;
  await s`delete from inspection_report_name_interface_links where report_name_interface_code like ${MARKER + "%"} or report_name_code like ${MARKER + "%"}`;
  await s`delete from inspection_param_interfaces where code like ${MARKER + "%"}`;
  await s`delete from inspection_report_name_interfaces where code like ${MARKER + "%"}`;
  await s`delete from inspection_standards where code like ${MARKER + "%"}`;
  await s`delete from inspection_parameters where code like ${MARKER + "%"}`;
  await s`delete from inspection_report_names where code like ${MARKER + "%"}`;
}

async function seedFixture(s: ReturnType<typeof postgres>) {
  await cleanupTestRows(s);
  await s`insert into inspection_parameters (code, name, raw_name, canonical_name, sort_order, created_at, updated_at)
    values (${IP}, ${"iface测试参数"}, ${"A"}, ${"A"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  await s`insert into inspection_standards (code, name, sort_order, created_at, updated_at)
    values (${STD}, ${"iface测试标准"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  await s`insert into inspection_report_names (code, name, template_path, sort_order, created_at, updated_at)
    values (${RN}, ${"iface测试报告名称"}, ${"templates/iface-test"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
}

describe(
  "param-interfaces / report-name-interfaces db-queries（pg, lab_test）",
  { timeout: 90_000 },
  () => {
    beforeAll(async () => {
      await seedFixture(await connect());
    });

    afterAll(async () => {
      if (sql) await cleanupTestRows(sql);
      await disconnect();
    });

    it("param-interfaces CRUD：create→get→list keyword→patch→dup false→delete", async () => {
      const created = await createInterfaceDictDb("param-interfaces", {
        code: PI,
        name: "测试界面",
        description: "",
        version: 1,
        config: { title: "T", fields: [] },
        createdAt: NOW_STAMP,
        updatedAt: NOW_STAMP,
      });
      if (created === false) throw new Error("首插不应 dup false");
      expect(created.code).toBe(PI);
      // dup create → false（路由层转 400）
      expect(
        await createInterfaceDictDb("param-interfaces", {
          code: PI,
          name: "x",
          createdAt: NOW_STAMP,
          updatedAt: NOW_STAMP,
        }),
      ).toBe(false);

      const got = await getInterfaceDictDb("param-interfaces", PI);
      expect(got).not.toBeNull();
      expect(got!.config).toEqual({ title: "T", fields: [] });
      expect(await getInterfaceDictDb("param-interfaces", `${MARKER}NOPE`)).toBeNull();

      const listed = await listInterfaceDictDb("param-interfaces", PI.slice(0, 12));
      expect(listed.some((r) => r.code === PI)).toBe(true);

      const patched = await updateInterfaceDictDb("param-interfaces", PI, {
        name: "改了名",
      });
      expect(patched!.name).toBe("改了名");
      expect((await getInterfaceDictDb("param-interfaces", PI))!.name).toBe("改了名");
      expect(
        await updateInterfaceDictDb("param-interfaces", `${MARKER}NOPE`, { name: "x" }),
      ).toBeNull();

      expect(await deleteInterfaceDictDb("param-interfaces", PI)).toBe(true);
      expect(await deleteInterfaceDictDb("param-interfaces", PI)).toBe(false);
      expect(await getInterfaceDictDb("param-interfaces", PI)).toBeNull();
    });

    it("report-name-interfaces CRUD 同形状", async () => {
      const created = await createInterfaceDictDb("report-name-interfaces", {
        code: RNI,
        name: "测试报告界面",
        version: 1,
        config: {},
        createdAt: NOW_STAMP,
        updatedAt: NOW_STAMP,
      });
      if (created === false) throw new Error("首插不应 dup false");
      expect(created.code).toBe(RNI);
      expect(
        await createInterfaceDictDb("report-name-interfaces", {
          code: RNI,
          createdAt: NOW_STAMP,
          updatedAt: NOW_STAMP,
        }),
      ).toBe(false);
      expect((await getInterfaceDictDb("report-name-interfaces", RNI))!.code).toBe(RNI);
      const patched = await updateInterfaceDictDb("report-name-interfaces", RNI, {
        description: "d",
      });
      expect(patched!.description).toBe("d");
      expect(await deleteInterfaceDictDb("report-name-interfaces", RNI)).toBe(true);
      expect(await getInterfaceDictDb("report-name-interfaces", RNI)).toBeNull();
    });

    it("param-interface links：dup（reportName 可空等值）+ 过滤 + 幂等删", async () => {
      await createInterfaceDictDb("param-interfaces", {
        code: PI,
        name: "链接主体",
        createdAt: NOW_STAMP,
        updatedAt: NOW_STAMP,
      });
      const row = {
        inspectionParameterCode: IP,
        paramInterfaceCode: PI,
        reportNameCode: RN,
        inspectionStandardCode: STD,
      };
      expect(
        await createInterfaceLinkDb("param-interfaces", row, [
          "inspectionParameterCode",
          "paramInterfaceCode",
        ]),
      ).toBeTruthy();
      // dup 判定 2 键 = PG PK（param+iface）：同键再建（无论 reportName 变体）→ false
      expect(
        await createInterfaceLinkDb("param-interfaces", row, [
          "inspectionParameterCode",
          "paramInterfaceCode",
        ]),
      ).toBe(false);
      expect(
        await createInterfaceLinkDb(
          "param-interfaces",
          { ...row, reportNameCode: null },
          ["inspectionParameterCode", "paramInterfaceCode"],
        ),
      ).toBe(false);

      const byParam = await listInterfaceLinksDb("param-interfaces", {
        inspectionParameterCode: IP,
      });
      expect(byParam.length).toBe(1);

      // 契约 unlink：2 键幂等删（删全部匹配，含 reportName 变体）
      await deleteInterfaceLinkDb("param-interfaces", {
        inspectionParameterCode: IP,
        paramInterfaceCode: PI,
      });
      expect(
        await listInterfaceLinksDb("param-interfaces", { inspectionParameterCode: IP }),
      ).toHaveLength(0);
      await deleteInterfaceLinkDb("param-interfaces", {
        inspectionParameterCode: IP,
        paramInterfaceCode: PI,
      }); // 未命中也幂等
    });

    it("report-name-interface links：dup 2 键 + 删", async () => {
      // 测试2 尾部已删 RNI 字典行——links FK 父码需重建
      await createInterfaceDictDb("report-name-interfaces", {
        code: RNI,
        name: "链接主体重建",
        createdAt: NOW_STAMP,
        updatedAt: NOW_STAMP,
      });
      const row = { reportNameCode: RN, reportNameInterfaceCode: RNI };
      expect(
        await createInterfaceLinkDb("report-name-interfaces", row, [
          "reportNameCode",
          "reportNameInterfaceCode",
        ]),
      ).toBeTruthy();
      expect(
        await createInterfaceLinkDb("report-name-interfaces", row, [
          "reportNameCode",
          "reportNameInterfaceCode",
        ]),
      ).toBe(false);
      const listed = await listInterfaceLinksDb("report-name-interfaces", {
        reportNameCode: RN,
      });
      expect(listed.length).toBe(1);
      await deleteInterfaceLinkDb("report-name-interfaces", {
        reportNameCode: RN,
        reportNameInterfaceCode: RNI,
      });
      expect(
        await listInterfaceLinksDb("report-name-interfaces", { reportNameCode: RN }),
      ).toHaveLength(0);
    });
  },
);
