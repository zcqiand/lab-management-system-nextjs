// 参数卡表格化批（2026-11-18 用户裁定两则 + 图示）：
// ①「凝结时间参数界面布局应改成表格形式，其他类似的也要改成表格形式」
//   图示：表头「凝结时间(min)」列 初凝(min)/标准要求(min)/终凝(min)/标准要求(min)
// ②「氯离子含量界面布局应改成表格形式，一般都需要有技术要求，其他类似的也要改成表格形式」
//   图示：技术要求 / ✳检测结果 / 评定（评定保留卡头右上角自动评定，表内不做——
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

  it("六张单值卡 v2：表格 技术要求(req_select) + 检测结果(input)", () => {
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
      expect(cols[1]!.label, code).toBe(`检测结果 (${unit})`);
    }
  });

  it("default 兜底卡 v2：更名「默认卡」+ 表格 技术要求(req_select)+检测结果(input)（2026-11-19 用户裁定）", () => {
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
    // 通用兜底卡无域单位——检测结果不带单位后缀
    expect(cols[1]!.label).toBe("检测结果");
  });
});

// 批60① 补卡（2026-11-19）：粉煤灰 8 参数（IP-0549/0219/0221/0565/0568/0403/0074/0637，
// 1596 判定核验收层2 缺口——零卡走 GenericParamCard 回退无判定路径）+ 水泥 7 参数
// （IP-0006/0548/0550/0551/0552/0553/0638，含批54 新码标准稠度用水量）并批。
// 形状=cement-so3 表格卡先例：rows=1 + 技术要求(req_select)/检测结果(unit)(input) 两列；
// 公式转录统一挂账（manual 面，表达式转 formula 另批照挂账 58 办）。
// 2026-11-19 挂账 58 收口：flyash-total-silica-alumina-iron 随即转 v2（total 列
// computed formula），形状钉移交 formula-calc-wiring.test.ts——本文件只钉其余 14 卡 v1。
const BATCH60: Array<[string, string, string, string]> = [
  // [interface code, 卡名, 表 label, 检测结果单位]
  ["cement-mgo", "氧化镁含量", "氧化镁含量测定", "%"],
  ["cement-fineness-surface", "细度（比表面积）", "比表面积测定", "m²/kg"],
  ["cement-initial-set", "凝结时间（初凝）", "初凝时间测定", "min"],
  ["cement-final-set", "凝结时间（终凝）", "终凝时间测定", "min"],
  ["cement-soundness-boil", "安定性（沸煮法）", "安定性（沸煮法）测定", "mm"],
  ["cement-soundness-autoclave", "安定性（压蒸法）", "安定性（压蒸法）测定", "%"],
  ["cement-water-requirement", "标准稠度用水量", "标准稠度用水量测定", "%"],
  ["flyash-fineness", "细度（45μm 筛孔筛余）", "细度（45μm 筛余）测定", "%"],
  ["flyash-water-requirement-ratio", "需水量比", "需水量比测定", "%"],
  ["flyash-activity-index", "活性指数", "活性指数测定", "%"],
  ["flyash-moisture-content", "含水量", "含水量测定", "%"],
  [
    "flyash-total-silica-alumina-iron",
    "二氧化硅、三氧化二铝和三氧化二铁总质量分数",
    "总质量分数测定",
    "%",
  ],
  ["flyash-free-calcium-oxide", "游离氧化钙含量", "游离氧化钙含量测定", "%"],
  ["flyash-density", "密度", "密度测定", "kg/m³"],
  ["flyash-calcium-sulfite-hemihydrate", "半水亚硫酸钙含量", "半水亚硫酸钙含量测定", "%"],
];

// param ↔ interface 对应（link 种子钉）
const BATCH60_LINKS: Array<[string, string]> = [
  ["IP-0006", "cement-mgo"],
  ["IP-0548", "cement-fineness-surface"],
  ["IP-0550", "cement-initial-set"],
  ["IP-0551", "cement-final-set"],
  ["IP-0552", "cement-soundness-boil"],
  ["IP-0553", "cement-soundness-autoclave"],
  ["IP-0638", "cement-water-requirement"],
  ["IP-0549", "flyash-fineness"],
  ["IP-0219", "flyash-water-requirement-ratio"],
  ["IP-0221", "flyash-activity-index"],
  ["IP-0565", "flyash-moisture-content"],
  ["IP-0568", "flyash-total-silica-alumina-iron"],
  ["IP-0403", "flyash-free-calcium-oxide"],
  ["IP-0074", "flyash-density"],
  ["IP-0637", "flyash-calcium-sulfite-hemihydrate"],
];

describe("批60① 补卡 15 参数（表格卡先例形状 + 挂链）", () => {
  it("14 卡 v1（flyash-total-silica-alumina-iron 已随挂账 58 转 v2）：table rows=1 + 技术要求(req_select)/检测结果(unit)(input) 两列（单位逐卡钉）", () => {
    for (const [code, name, tableLabel, unit] of BATCH60) {
      if (code === "flyash-total-silica-alumina-iron") continue;
      const i = byCode(code);
      expect(i, `${code} 卡缺失`).toBeDefined();
      expect(i.name, code).toBe(name);
      expect(i.version, code).toBe(1);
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
      expect(cols[1]!.label, code).toBe(`检测结果 (${unit})`);
    }
  });

  it("15 link：param→interface 一一对应且双端存在（append 前必红）", () => {
    const links = readSeed("inspection_param_interface_links.json") as Array<
      Record<string, unknown>
    >;
    for (const [param, iface] of BATCH60_LINKS) {
      const hits = links.filter(
        (l) => l.inspection_parameter_code === param && l.param_interface_code === iface,
      );
      expect(hits.length, `${param}→${iface} link 缺失`).toBe(1);
    }
  });
});
