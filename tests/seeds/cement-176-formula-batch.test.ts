// 批F2（挂账 75 公式翻型修正批，2026-11-21 人裁三答）种子护栏。
// 范围（人裁为界，禁扩）：①新立 IP 29 码（IP-0648~0676：25 采集 + 4 配置）
// ②junction(OBJ-SP01-P1)/std-bind(GB/T 176-2025) 随批全配对 ③calc 十行
// manual→formula（DSL 串钉值 + 引擎门 + evaluateFormula 数值回归锚）
// ④卡模板十张（0568 v2 形：computed formula 列 field="total"）+ links 十条
// ⑤全域 formula idents ⊆ 字典码面（防悬挂 ident）。
// 人裁边界钉：曲线族 12 行 + IP-0631 维持 manual（0631 为 F1 三分清单遗漏的
// 第 23 行，DSL-able 但不在人批十行内——挂账另批，禁顺手翻）；烧失量校正面
// 式(30) 挂账另批。公式真源=calc 行 remark（R13 期转录）。
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";
import { formulaIdents } from "@/lib/calc-engine/parser";
import { evaluateFormula } from "@/lib/calc-engine/evaluate";
import { checkFormulaEngine } from "@/lib/standard-gen/calc-method-gate";

type Row = Record<string, unknown>;

const params = loadSharedSeedRaw("inspection_parameters") as Row[];
const junctions = loadSharedSeedRaw("inspection_object_parameters") as Row[];
const stdBinds = loadSharedSeedRaw("inspection_standard_parameters") as Row[];
const calcRows = loadSharedSeedRaw("inspection_calculation_methods") as Row[];
const interfaces = loadSharedSeedRaw("inspection_param_interfaces") as Row[];
const interfaceLinks = loadSharedSeedRaw("inspection_param_interface_links") as Row[];

const OBJECT = "OBJ-SP01-P1";
const STD = "GB/T 176-2025";

// —— 29 新 IP（code: [名称, 单位]；配置码名称带【配置】语义写在名称面）——
const NEW_IPS: Array<[string, string, string | null]> = [
  ["IP-0648", "氯离子测定空白滴定消耗体积（V44）", "mL"],
  ["IP-0649", "氯离子测定试样滴定消耗体积（V43）", "mL"],
  ["IP-0650", "氯离子试料质量（m50）", "g"],
  ["IP-0651", "三氧化硫测定灼烧后沉淀质量（m14）", "g"],
  ["IP-0652", "三氧化硫空白灼烧后沉淀质量（m014）", "g"],
  ["IP-0653", "三氧化硫试料质量（m13）", "g"],
  ["IP-0654", "烧失量试料质量（m）", "g"],
  ["IP-0655", "烧失量灼烧后试料质量（m1）", "g"],
  ["IP-0656", "不溶物灼烧后质量（m16）", "g"],
  ["IP-0657", "不溶物空白灼烧后质量（m016）", "g"],
  ["IP-0658", "不溶物试料质量（m15）", "g"],
  ["IP-0659", "苯甲酸-无水乙醇标准滴定溶液对氧化钙滴定度（T'）", "mg/mL"],
  ["IP-0660", "游离钙乙二醇法滴定消耗体积（V47）", "mL"],
  ["IP-0661", "游离钙乙二醇法试料质量（m58）", "g"],
  ["IP-0662", "EDTA标准滴定溶液对三氧化二铝滴定度", "mg/mL"],
  ["IP-0663", "铁铝合量滴铁消耗体积（V24）", "mL"],
  ["IP-0664", "滴铝消耗体积（V25）", "mL"],
  ["IP-0665", "滴铁空白消耗体积（V024）", "mL"],
  ["IP-0666", "滴铝空白消耗体积（V025）", "mL"],
  ["IP-0667", "EDTA标准滴定溶液对氧化钙滴定度", "mg/mL"],
  ["IP-0668", "钙滴定消耗体积（V26）", "mL"],
  ["IP-0669", "钙空白消耗体积（V026）", "mL"],
  ["IP-0670", "基准法试样溶液试料质量（m17/m23）", "g"],
  ["IP-0671", "硫化物加入碘酸钾标准滴定溶液体积（V28）", "mL"],
  ["IP-0672", "硫化物硫代硫酸钠滴定消耗体积（V29）", "mL"],
  ["IP-0673", "硫化物空白加入碘酸钾体积（V028）", "mL"],
  ["IP-0674", "硫化物空白硫代硫酸钠消耗体积（V029）", "mL"],
  ["IP-0675", "硫化物试料质量（m31）", "g"],
  ["IP-0676", "碘酸钾与硫代硫酸钠标准滴定溶液体积比（K2）", null],
];

// —— calc 十行翻型定稿（DSL 串；所有二元符两侧带空格）——
const FORMULAS: Record<string, string> = {
  "IP-0004": "1.773 * 5.00 * (IP-0648 - IP-0649) / (IP-0650 * 1000) * 100",
  "IP-0008": "(IP-0651 - IP-0652) * 0.343 / IP-0653 * 100",
  "IP-0218": "(IP-0654 - IP-0655) / IP-0654 * 100",
  "IP-0385": "(IP-0656 - IP-0657) / IP-0658 * 100",
  "IP-0403": "IP-0659 * IP-0660 / (IP-0661 * 1000) * 100",
  "IP-0623":
    "IP-0662 * ((IP-0663 + IP-0664) - (IP-0665 + IP-0666)) * 10 / (IP-0670 * 1000) * 100 - 0.639 * IP-0622",
  "IP-0624": "IP-0667 * (IP-0668 - IP-0669) * 10 / (IP-0670 * 1000) * 100",
  "IP-0628":
    "0.4810 * ((IP-0671 - IP-0676 * IP-0672) - (IP-0673 - IP-0676 * IP-0674)) / (IP-0675 * 1000) * 100",
  "IP-0007": "IP-0627 + 0.658 * IP-0626",
  "IP-0636": "IP-0635 + 0.658 * IP-0634",
};

// —— 数值回归锚（十 case，evaluateFormula 逐位；式(44)/(53) 方向以 remark 为准）——
const REGRESSION: Array<{
  param: string;
  cross: Record<string, number>;
  expected: number;
}> = [
  {
    param: "IP-0004",
    cross: { "IP-0648": 11, "IP-0649": 10, "IP-0650": 0.5 },
    expected: 1.773,
  },
  {
    param: "IP-0008",
    cross: { "IP-0651": 0.105, "IP-0652": 0.0002, "IP-0653": 0.5 },
    expected: 7.18928,
  },
  { param: "IP-0218", cross: { "IP-0654": 1, "IP-0655": 0.965 }, expected: 3.5 },
  {
    param: "IP-0385",
    cross: { "IP-0656": 0.25, "IP-0657": 0.005, "IP-0658": 1 },
    expected: 24.5,
  },
  {
    param: "IP-0403",
    cross: { "IP-0659": 1.5, "IP-0660": 8, "IP-0661": 0.5 },
    expected: 2.4,
  },
  {
    param: "IP-0623",
    cross: {
      "IP-0662": 1.2,
      "IP-0663": 5,
      "IP-0664": 10,
      "IP-0665": 0.5,
      "IP-0666": 1,
      "IP-0670": 0.5,
      "IP-0622": 2,
    },
    expected: 31.122,
  },
  {
    param: "IP-0624",
    cross: { "IP-0667": 2, "IP-0668": 12, "IP-0669": 0.5, "IP-0670": 0.5 },
    expected: 46,
  },
  {
    param: "IP-0628",
    cross: {
      "IP-0671": 15,
      "IP-0672": 10,
      "IP-0673": 14,
      "IP-0674": 10,
      "IP-0676": 1.05,
      "IP-0675": 0.5,
    },
    expected: 0.0962,
  },
  { param: "IP-0007", cross: { "IP-0627": 0.52, "IP-0626": 1.3 }, expected: 1.3754 },
  { param: "IP-0636", cross: { "IP-0635": 0.21, "IP-0634": 0.44 }, expected: 0.49952 },
];

// 人裁边界钉：翻型后仍须 manual 的十三行（曲线族 12 + 0631 遗漏挂账）。
const MUST_STAY_MANUAL = [
  "IP-0006",
  "IP-0621",
  "IP-0622",
  "IP-0625",
  "IP-0626",
  "IP-0627",
  "IP-0629",
  "IP-0630",
  "IP-0631",
  "IP-0632",
  "IP-0633",
  "IP-0634",
  "IP-0635",
];

// —— 卡模板十张（0568 v2 形；computed.from 与 formulaIdents 全等）——
const CARDS: Record<string, string> = {
  "IP-0004": "cement-chem-chloride",
  "IP-0008": "cement-chem-sulfate",
  "IP-0218": "cement-chem-loi",
  "IP-0385": "cement-chem-insoluble",
  "IP-0403": "cement-chem-fcao",
  "IP-0623": "cement-chem-alumina",
  "IP-0624": "cement-chem-lime",
  "IP-0628": "cement-chem-sulfide",
  "IP-0007": "cement-chem-alkali",
  "IP-0636": "cement-chem-water-alkali",
};

const codeSet = new Set(params.map((r) => String(r.code)));

describe("批F2：GB/T 176-2025 化学面 formula 翻型种子护栏", () => {
  it("①29 新 IP 行在册（code/名称/单位/sort_order=码号/字典总数 675）", () => {
    expect(params.length, "字典总数 646→675").toBe(675);
    const bad: string[] = [];
    for (const [code, name, unit] of NEW_IPS) {
      const row = params.find((r) => r.code === code);
      if (!row) {
        bad.push(`${code} 缺行`);
        continue;
      }
      if (row.name !== name) bad.push(`${code} 名称=${String(row.name)}`);
      if (row.unit !== unit) bad.push(`${code} 单位=${String(row.unit)}`);
      if (row.sort_order !== Number(code.slice(3)))
        bad.push(`${code} sort_order=${String(row.sort_order)}`);
    }
    expect(bad, "新 IP 行钉值").toEqual([]);
  });

  it("②junction 29 配对（OBJ-SP01-P1 RESTRICTED）+ std-bind 29 配对（GB/T 176-2025）", () => {
    const bad: string[] = [];
    for (const [code] of NEW_IPS) {
      const js = junctions.filter((r) => r.inspection_parameter_code === code);
      if (js.length !== 1) {
        bad.push(`${code} junction 行数=${js.length}`);
        continue;
      }
      if (
        js[0]!.inspection_object_code !== OBJECT ||
        js[0]!.qualification_level !== "RESTRICTED"
      )
        bad.push(`${code} junction 形状`);
      const bs = stdBinds.filter((r) => r.inspection_parameter_code === code);
      if (bs.length !== 1) {
        bad.push(`${code} std-bind 行数=${bs.length}`);
        continue;
      }
      if (bs[0]!.inspection_standard_code !== STD) bad.push(`${code} std-bind 标准`);
    }
    expect(bad, "junction/std-bind 配对面").toEqual([]);
  });

  it("③calc 十行 formula 串钉值 + 引擎门过（allowedKeys=全字典码面）", () => {
    const bad: string[] = [];
    const allCodes = [...codeSet];
    for (const [param, formula] of Object.entries(FORMULAS)) {
      const row = calcRows.find(
        (r) => r.inspection_parameter_code === param && r.testing_standard_code === STD,
      );
      if (!row) {
        bad.push(`${param} calc 行缺`);
        continue;
      }
      if (row.algorithm_type !== "formula")
        bad.push(`${param} algorithm_type=${String(row.algorithm_type)}`);
      if (row.formula !== formula) bad.push(`${param} formula=${String(row.formula)}`);
      const failure = checkFormulaEngine(formula, allCodes);
      if (failure) bad.push(`${param} 引擎门 ${failure.code}: ${failure.detail}`);
    }
    expect(bad, "calc 十行翻型面").toEqual([]);
  });

  it("③b 数值回归锚（evaluateFormula 逐位）", () => {
    const bad: string[] = [];
    for (const c of REGRESSION) {
      const formula = FORMULAS[c.param]!;
      const out = evaluateFormula({ formula, contexts: [c.cross] });
      const got = out.strengths[0];
      if (typeof got !== "number" || !Number.isFinite(got)) {
        bad.push(
          `${c.param} 引擎产出=${String(got)} errors=${JSON.stringify(out.errors)}`,
        );
        continue;
      }
      if (Math.abs(got - c.expected) > 1e-9 * Math.max(1, Math.abs(c.expected)))
        bad.push(`${c.param} got=${got} want=${c.expected}`);
    }
    expect(bad, "数值回归锚").toEqual([]);
  });

  it("④卡模板十张 v1（computed formula 列 field=total + from=formulaIdents 全等）+ links 十条", () => {
    const bad: string[] = [];
    for (const [param, cardCode] of Object.entries(CARDS)) {
      const card = interfaces.find((r) => r.code === cardCode);
      if (!card) {
        bad.push(`${cardCode} 卡缺`);
        continue;
      }
      if (card.version !== 1) bad.push(`${cardCode} version=${String(card.version)}`);
      const config = card.config as {
        fields: Array<{ type: string; columns?: Array<Row> }>;
        computed: Array<Row>;
      };
      const col = config.fields?.[0]?.columns?.find(
        (c) => c.mode === "computed" && c.algorithm === "formula",
      ) as Row | undefined;
      if (!col || col.field !== "total") bad.push(`${cardCode} computed 列形状`);
      const comp = config.computed?.[0];
      if (!comp || comp.algorithm !== "formula") bad.push(`${cardCode} computed 项形状`);
      const formula = FORMULAS[param]!;
      const idents = formulaIdents(formula);
      if (JSON.stringify(comp?.from) !== JSON.stringify(idents))
        bad.push(
          `${cardCode} from=${JSON.stringify(comp?.from)} want=${JSON.stringify(idents)}`,
        );
      const link = interfaceLinks.find(
        (r) =>
          r.inspection_parameter_code === param && r.param_interface_code === cardCode,
      );
      if (!link) bad.push(`${param} link 缺`);
    }
    expect(bad, "卡模板面").toEqual([]);
  });

  it("⑤全域防悬挂——IP 形 idents 全部 ∈ 字典码面（语义键=Fm/d 钢筋卡旧形不在本不变式内）", () => {
    const bad: string[] = [];
    for (const r of calcRows) {
      const f = r.formula;
      if (typeof f !== "string" || f === "") continue;
      for (const ident of formulaIdents(f)) {
        if (/^IP-\d+$/.test(ident) && !codeSet.has(ident))
          bad.push(`${String(r.inspection_parameter_code)} → ${ident}`);
      }
    }
    expect(bad, "IP 形 formula idents 悬挂").toEqual([]);
  });

  it("⑥人裁边界钉——曲线族 12 行 + IP-0631 维持 manual（禁顺手翻）", () => {
    const bad: string[] = [];
    for (const param of MUST_STAY_MANUAL) {
      const row = calcRows.find(
        (r) => r.inspection_parameter_code === param && r.testing_standard_code === STD,
      );
      if (!row) {
        bad.push(`${param} calc 行缺`);
        continue;
      }
      if (row.algorithm_type !== "manual")
        bad.push(`${param} algorithm_type=${String(row.algorithm_type)}（人裁边界被翻）`);
    }
    expect(bad, "manual 边界面").toEqual([]);
  });

  it("⑦GB/T 176-2025 calc 行面守恒——23 行不增不减不重", () => {
    const rows = calcRows.filter((r) => r.testing_standard_code === STD);
    expect(rows.length, "176 calc 行数守恒").toBe(23);
    const keys = rows.map((r) => String(r.inspection_parameter_code));
    expect(new Set(keys).size, "参数码无重复").toBe(keys.length);
  });

  it("⑧翻型十参数 link 归并唯一——default 旧卡 link 不得残留（resolveInterfaceByParam pool[0] 先落库先赢，残留=真卡被旧卡遮蔽）", () => {
    // 批F2 收官修正（用户上屏验收发现）：IP-0004/0007/0008/0218/0403 五参数
    // 旧 default 通用卡 link 未随批摘除，预览/数据录入归并 pool[0] 取先落库的
    // default → 新卡被遮蔽。IP-0568 挂 flyash 卡摘 default 先例同形。
    const bad: string[] = [];
    for (const [param, cardCode] of Object.entries(CARDS)) {
      const ls = interfaceLinks.filter((r) => r.inspection_parameter_code === param);
      if (ls.length !== 1) {
        bad.push(`${param} link 行数=${ls.length}（应恰 1）`);
        continue;
      }
      if (ls[0]!.param_interface_code !== cardCode)
        bad.push(
          `${param} 挂卡=${String(ls[0]!.param_interface_code)}（应 ${cardCode}）`,
        );
    }
    expect(bad, "翻型参数 link 遮蔽").toEqual([]);
  });
});
