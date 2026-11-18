// 参数卡表格化批（2026-11-18 用户裁定两则 + 图示）：
// ①「凝结时间参数界面布局应改成表格形式，其他类似的也要改成表格形式」
//   图示：表头「凝结时间(min)」列 初凝(min)/标准要求(min)/终凝(min)/标准要求(min)
// ②「氯离子含量界面布局应改成表格形式，一般都需要有技术要求，其他类似的也要改成表格形式」
//   图示：技术要求 / ✳检验结果 / 评定（评定保留卡头右上角自动评定，表内不做——
//   GB 175 氯离子行 max=null 技术要求面未拆，机判不成立，裁定在案）。
// 「类似卡」清单（本批全量平铺卡，default 兜底卡除外；default 兜底卡 2026-11-19
// 用户裁定补入——更名「默认卡」+表格化，见末位用例）：
//   cement-setting-time / cement-chloride / cement-alkali / cement-so3 /
//   cement-loss-on-ignition / concrete-elastic-modulus / soil-optimum-moisture。
// 种子形状护栏：config 全部 table 形 + version+1；渲染行为（table/req_select 通用面）
// 由 tableStructuredColumns.dom / DynamicFormRenderer.dom 既有覆盖，不重复。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);
const readSeed = (name: string) =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${name}`), "utf8"),
  ) as Array<Record<string, unknown>>;

const interfaces = readSeed("inspection_param_interfaces.json");
const byCode = (code: string) =>
  interfaces.find((r) => r.code === code) as {
    code: string;
    name: string;
    version: number;
    config: { fields: Array<Record<string, unknown>> };
  };

type Col = { field: string; label: string; mode: string };

describe("平铺卡表格化（2026-11-18 表格化批种子护栏）", () => {
  it("cement-setting-time v2：表格 初凝/标准要求/终凝/标准要求（图示形状）", () => {
    const i = byCode("cement-setting-time");
    expect(i.version).toBe(2);
    const table = i.config.fields[0] as Record<string, unknown>;
    expect(table.type).toBe("table");
    expect(table.rows).toBe(2);
    const cols = table.columns as Col[];
    expect(cols.map((c) => c.label)).toEqual([
      "初凝 (min)",
      "标准要求 (min)",
      "终凝 (min)",
      "标准要求 (min)",
    ]);
    expect(cols.map((c) => c.mode)).toEqual([
      "input",
      "req_select",
      "input",
      "req_select",
    ]);
    expect(table.showLabel).toBe(false);
  });

  it("六张单值卡 v2：表格 技术要求(req_select) + 检验结果(input)", () => {
    const cases: Array<[string, string, string]> = [
      ["cement-chloride", "氯离子含量测定", "%"],
      ["cement-alkali", "碱含量测定", "%"],
      ["cement-so3", "三氧化硫含量测定", "%"],
      ["cement-loss-on-ignition", "烧失量测定", "%"],
      ["concrete-elastic-modulus", "弹性模量测定", "MPa"],
      ["soil-optimum-moisture", "最优含水率测定", "%"],
    ];
    for (const [code, tableLabel, unit] of cases) {
      const i = byCode(code);
      expect(i.version, code).toBe(2);
      const table = i.config.fields[0] as Record<string, unknown>;
      expect(table.type, code).toBe("table");
      expect(table.rows, code).toBe(1);
      expect(table.label, code).toBe(tableLabel);
      expect(table.showLabel, code).toBe(false);
      const cols = table.columns as Col[];
      expect(
        cols.map((c) => c.mode),
        code,
      ).toEqual(["req_select", "input"]);
      expect(cols[0]!.label, code).toBe("技术要求");
      expect(cols[1]!.label, code).toBe(`检验结果 (${unit})`);
    }
  });

  it("default 兜底卡 v2：更名「默认卡」+ 表格 技术要求(req_select)+检验结果(input)（2026-11-19 用户裁定）", () => {
    const i = byCode("default");
    expect(i.name).toBe("默认卡");
    expect(i.version).toBe(2);
    const table = i.config.fields[0] as Record<string, unknown>;
    expect(table.type).toBe("table");
    expect(table.rows).toBe(1);
    expect(table.showLabel).toBe(false);
    const cols = table.columns as Col[];
    expect(cols.map((c) => c.mode)).toEqual(["req_select", "input"]);
    expect(cols[0]!.label).toBe("技术要求");
    // 通用兜底卡无域单位——检验结果不带单位后缀
    expect(cols[1]!.label).toBe("检验结果");
  });
});
