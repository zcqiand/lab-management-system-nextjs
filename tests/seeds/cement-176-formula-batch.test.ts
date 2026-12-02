// 批F3（formula 卡采集字段化 + 中间量撤码，2026-11-21 人裁两答）种子护栏。
// 范围（人裁为界，禁扩）：①29 中间量 IP（IP-0648~0676）撤出字典/junction/std-bind
// ——检测参数面只留标准规定的报告/评定量（破坏荷载 kN 类比裁定）②8 calc 串
// 中间量引用 IP 码→卡字段键（IP-0007/0636 引真实参数不动）③10 张 formula 卡
// v1→v2：8 卡加采集输入列（field=字段键，列序=映射表序，computed 列之前）
// ④回归锚数值逐位不变（只改键形不改数学）。
// 人裁边界钉：曲线族 12 行 + IP-0631 维持 manual（挂账另批，禁顺手翻）；
// 烧失量校正面式(30) 挂账另批。公式真源=calc 行 remark。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";
import { formulaIdents } from "@/lib/calc-engine/parser";
import { checkFormulaEngine } from "../helpers/formula-engine-check";
import { buildCalcEvaluateRequest } from "@/features/data-entry/models/calc-request";
// 批M 迁移适配：SeedCounts 真源已迁 rules（src/lib/standard-gen/seed-counts.ts），
// 本测试只读 total 计数——形状内联（改形须双边同步）。
type SeedCounts = {
  parameters: { total: number };
  object_parameters: { total: number };
  standard_parameters: { total: number };
  technical_requirements: { total: number; by_standard: Record<string, number> };
  calculation_methods: { total: number; by_standard: Record<string, number> };
};

type Row = Record<string, unknown>;

// 批 P1-A：junction/std-bind 全局盘点钉改读快照（种子变了不重生成快照即红，
// 自洽测试在 seed-counts-snapshot.test.ts）。
const HERE = dirname(fileURLToPath(import.meta.url));
const snapshot = JSON.parse(
  readFileSync(resolve(HERE, "seed-counts.snapshot.json"), "utf8"),
) as SeedCounts;

const params = loadSharedSeedRaw("inspection_parameters") as Row[];
const junctions = loadSharedSeedRaw("inspection_object_parameters") as Row[];
const stdBinds = loadSharedSeedRaw("inspection_standard_parameters") as Row[];
const calcRows = loadSharedSeedRaw("inspection_calculation_methods") as Row[];
const interfaces = loadSharedSeedRaw("inspection_param_interfaces") as Row[];
const interfaceLinks = loadSharedSeedRaw("inspection_param_interface_links") as Row[];

const STD = "GB/T 176-2025";

// —— 29 中间量 IP→卡字段键映射（SSOT=批F3 计划映射表；键须标识符安全，
// `T'` 不合法故 T_FCaO 形；label=计划语义列原文，采集列 label 用）——
export const F3_FIELD_KEYS: Record<
  string,
  { key: string; label: string; unit: string | null }
> = {
  "IP-0648": { key: "V44", label: "空白滴定消耗体积", unit: "mL" },
  "IP-0649": { key: "V43", label: "试样滴定消耗体积", unit: "mL" },
  "IP-0650": { key: "m50", label: "试料质量", unit: "g" },
  "IP-0651": { key: "m14", label: "灼烧后沉淀质量", unit: "g" },
  "IP-0652": { key: "m014", label: "空白灼烧后沉淀质量", unit: "g" },
  "IP-0653": { key: "m13", label: "试料质量（SO₃）", unit: "g" },
  "IP-0654": { key: "m", label: "试料质量（烧失量）", unit: "g" },
  "IP-0655": { key: "m1", label: "灼烧后试料质量", unit: "g" },
  "IP-0656": { key: "m16", label: "不溶物灼烧后质量", unit: "g" },
  "IP-0657": { key: "m016", label: "不溶物空白灼烧后质量", unit: "g" },
  "IP-0658": { key: "m15", label: "不溶物试料质量", unit: "g" },
  "IP-0659": {
    key: "T_FCaO",
    label: "苯甲酸-无水乙醇滴定度（游离钙）",
    unit: "mg/mL",
  },
  "IP-0660": { key: "V47", label: "游离钙滴定消耗体积", unit: "mL" },
  "IP-0661": { key: "m58", label: "游离钙试料质量", unit: "g" },
  "IP-0662": { key: "T_Al2O3", label: "EDTA对三氧化二铝滴定度", unit: "mg/mL" },
  "IP-0663": { key: "V24", label: "滴铁消耗体积", unit: "mL" },
  "IP-0664": { key: "V25", label: "滴铝消耗体积", unit: "mL" },
  "IP-0665": { key: "V024", label: "滴铁空白消耗体积", unit: "mL" },
  "IP-0666": { key: "V025", label: "滴铝空白消耗体积", unit: "mL" },
  "IP-0667": { key: "T_CaO", label: "EDTA对氧化钙滴定度", unit: "mg/mL" },
  "IP-0668": { key: "V26", label: "钙滴定消耗体积", unit: "mL" },
  "IP-0669": { key: "V026", label: "钙空白消耗体积", unit: "mL" },
  "IP-0670": { key: "m17", label: "基准法试样溶液试料质量", unit: "g" },
  "IP-0671": { key: "V28", label: "加入碘酸钾标准滴定溶液体积", unit: "mL" },
  "IP-0672": { key: "V29", label: "硫代硫酸钠滴定消耗体积", unit: "mL" },
  "IP-0673": { key: "V028", label: "空白加入碘酸钾体积", unit: "mL" },
  "IP-0674": { key: "V029", label: "空白硫代硫酸钠消耗体积", unit: "mL" },
  "IP-0675": { key: "m31", label: "硫化物试料质量", unit: "g" },
  "IP-0676": { key: "K2", label: "碘酸钾与硫代硫酸钠体积比", unit: null },
  // MgO 三参数三卡批（2026-11-25 人批）：三法采集字段键（式39/式61/式62）。
  // 无 IP 码（卡局部采集列，不入字典——同 29 中间量撤码纪律）。
  "MgO-T": { key: "T_MgO", label: "EDTA对氧化镁滴定度", unit: "mg/mL" },
  "MgO-V37": { key: "V37", label: "钙镁合量滴定消耗体积（试样）", unit: "mL" },
  "MgO-V037": { key: "V037", label: "钙镁合量滴定消耗体积（空白）", unit: "mL" },
  "MgO-V38": { key: "V38", label: "滴钙消耗体积（试样）", unit: "mL" },
  "MgO-V038": { key: "V038", label: "滴钙消耗体积（空白）", unit: "mL" },
  "MgO-m23": { key: "m23", label: "试料质量（氧化镁）", unit: "g" },
  "MgO-wMnO": { key: "wMnO", label: "氧化锰含量 w(MnO)", unit: "%" },
  "MgO-c5": { key: "c5", label: "工作曲线查得氧化镁浓度", unit: "mg/L" },
  "MgO-n2": { key: "n2", label: "分取倍数", unit: null },
  "MgO-m27": { key: "m27", label: "试料质量（原子吸收）", unit: "g" },
  // 碱含量直录批（2026-11-26 人批指令）：式(42)/(43)/(44) 卡局部采集字段键
  //（无 IP 码——IP-0626/0627 保持批CE5/CE8 语料面独立参数不动，碱卡不再引用）。
  r1: { key: "r1", label: "工作曲线查得氧化钾浓度 ρ1", unit: "μg/mL" },
  r2: { key: "r2", label: "工作曲线查得氧化钠浓度 ρ2", unit: "μg/mL" },
  m30: { key: "m30", label: "试料质量（碱含量）", unit: "g" },
};

// —— calc 八串改写定稿（中间量引用=卡字段键；所有二元符两侧带空格；
// IP-0636 引真实参数 IP-0634/0635 不动；IP-0007 已翻直录型——碱含量直录批
// 2026-11-26 人批指令撤批F2 跨 IP 引用面）——
export const F3_FORMULAS: Record<string, string> = {
  "IP-0004": "1.773 * 5.00 * (V44 - V43) / (m50 * 1000) * 100",
  "IP-0008": "(m14 - m014) * 0.343 / m13 * 100",
  "IP-0218": "(m - m1) / m * 100",
  "IP-0385": "(m16 - m016) / m15 * 100",
  "IP-0403": "T_FCaO * V47 / (m58 * 1000) * 100",
  "IP-0623":
    "T_Al2O3 * ((V24 + V25) - (V024 + V025)) * 10 / (m17 * 1000) * 100 - 0.639 * IP-0622",
  "IP-0624": "T_CaO * (V26 - V026) * 10 / (m17 * 1000) * 100",
  "IP-0628": "0.4810 * ((V28 - K2 * V29) - (V028 - K2 * V029)) / (m31 * 1000) * 100",
  "IP-0007":
    "r2 * 100 / (m30 * 1000000) * 100 + 0.658 * r1 * 100 / (m30 * 1000000) * 100",
  "IP-0636": "IP-0635 + 0.658 * IP-0634",
  // MgO 三参数三卡批（2026-11-25 人批）：GB/T 176-2025 三法翻型/立行
  //（式61 差减法 = IP-0006 翻型；式39 = IP-0678；式62 = IP-0679 锰校正）。
  "IP-0006": "T_MgO * ((V37 - V037) - (V38 - V038)) * 10 / (m23 * 1000) * 100",
  "IP-0678": "c5 * 100 * n2 / (m27 * 1000000) * 100",
  "IP-0679":
    "T_MgO * ((V37 - V037) - (V38 - V038)) * 10 / (m23 * 1000) * 100 - 0.57 * wMnO",
};

// —— 数值回归锚（十 case；R3 前锚在本地 evaluateFormula 逐位，R3 渲染面改服务
// 端求值后改锚「hook 组装面」：buildCalcEvaluateRequest 组出的 contexts 与回归
// cross 逐键全等——键形=字段键，混键串 IP-0623 同串含真实参数 IP-0622。数值
// 真值锚随渲染面退役移到 rules 侧（R2 calc:import 回归门 引擎↔REGISTRY 逐位
// 等价 + rules tests/lib/calc-engine 引擎单测）；expected 保留作对照注释面）——
const REGRESSION: Array<{
  param: string;
  cross: Record<string, number>;
  expected: number;
}> = [
  { param: "IP-0004", cross: { V44: 11, V43: 10, m50: 0.5 }, expected: 1.773 },
  {
    param: "IP-0008",
    cross: { m14: 0.105, m014: 0.0002, m13: 0.5 },
    expected: 7.18928,
  },
  { param: "IP-0218", cross: { m: 1, m1: 0.965 }, expected: 3.5 },
  {
    param: "IP-0385",
    cross: { m16: 0.25, m016: 0.005, m15: 1 },
    expected: 24.5,
  },
  { param: "IP-0403", cross: { T_FCaO: 1.5, V47: 8, m58: 0.5 }, expected: 2.4 },
  {
    param: "IP-0623",
    cross: {
      T_Al2O3: 1.2,
      V24: 5,
      V25: 10,
      V024: 0.5,
      V025: 1,
      m17: 0.5,
      "IP-0622": 2,
    },
    expected: 31.122,
  },
  {
    param: "IP-0624",
    cross: { T_CaO: 2, V26: 12, V026: 0.5, m17: 0.5 },
    expected: 46,
  },
  {
    param: "IP-0628",
    cross: { V28: 15, V29: 10, V028: 14, V029: 10, K2: 1.05, m31: 0.5 },
    expected: 0.0962,
  },
  // 碱含量直录批钉值（2026-11-26）：ρ1=25/ρ2=10/m30=0.5 → w(K2O)=0.5%、
  // w(Na2O)=0.2%、w(R2O)=0.2+0.658×0.5=0.529。
  {
    param: "IP-0007",
    cross: { r2: 10, m30: 0.5, r1: 25 },
    expected: 0.529,
  },
  { param: "IP-0636", cross: { "IP-0635": 0.21, "IP-0634": 0.44 }, expected: 0.49952 },
  // MgO 三参数三卡批（2026-11-25 人批）：式61 T=1.2 → 8.0；式39 → 10.0；
  // 式62 = 式61 − 0.57×2.0 → 6.86。
  {
    param: "IP-0006",
    cross: { T_MgO: 1.2, V37: 12, V037: 0.5, V38: 8, V038: 0.5, m23: 0.5 },
    expected: 8,
  },
  { param: "IP-0678", cross: { c5: 10, n2: 50, m27: 0.5 }, expected: 10 },
  {
    param: "IP-0679",
    cross: {
      T_MgO: 1.2,
      V37: 12,
      V037: 0.5,
      V38: 8,
      V038: 0.5,
      m23: 0.5,
      wMnO: 2,
    },
    expected: 6.86,
  },
];

// 人裁边界钉：翻型后仍须 manual 的十二行（曲线族 12 + 0631 遗漏挂账）。
// IP-0006 曾在此列——MgO 三参数三卡批（2026-11-25 用户拍板「② 三参数三卡」）
// 人批翻出，六行钉面随之减员。
const MUST_STAY_MANUAL = [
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

// —— 卡模板十张（v2 形；computed.from 与 formulaIdents 全等）——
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
  // MgO 三参数三卡批（2026-11-25 人批）：三法各一卡；IP-0006 旧 default link
  // 随批重指（同批 F2 五参数先例）。
  "IP-0006": "cement-chem-mgo-edta",
  "IP-0678": "cement-chem-mgo-aas",
  "IP-0679": "cement-chem-mgo-mn",
};

// 每卡采集输入列（field 键列序=映射表序；混键串的 IP-0622 是真实参数，
// 走跨参数记录，不出采集列）。
const CARD_INPUT_FIELDS: Record<string, string[]> = Object.fromEntries(
  Object.entries(CARDS).map(([param]) => {
    const fields = formulaIdents(F3_FORMULAS[param]!)
      .filter((i) => !/^IP-\d+$/.test(i))
      .map((i) => {
        const entry = Object.values(F3_FIELD_KEYS).find((e) => e.key === i);
        if (!entry) throw new Error(`字段键 ${i} 不在 F3_FIELD_KEYS 映射表`);
        return entry.key;
      });
    // 去重保序（映射表序=插入序）
    return [param, [...new Set(fields)]];
  }),
);

const codeSet = new Set(params.map((r) => String(r.code)));
const fieldKeySet = new Set(Object.values(F3_FIELD_KEYS).map((e) => e.key));
const WITH_COLLECTION = Object.entries(CARD_INPUT_FIELDS).filter(
  ([, fields]) => fields.length > 0,
);

describe("批F3：formula 卡采集字段化 + 中间量撤码种子护栏", () => {
  it("①29 中间量 IP 不在字典（675→646→647 批R15 IP-0677 立码；647→649 MgO 三参数三卡批 IP-0678/0679 立码；649→650 批R25 IP-0680 云母含量立码）——检测参数面只留标准规定的报告/评定量", () => {
    // 2026-11-25 批R15：+1（IP-0677 反复弯曲次数，初立 IP-0648 撞本批退役段改号）→ 646→647
    // 2026-11-25 MgO 三参数三卡批：+2（IP-0678/0679 三法立码，IP-0006 改名带方法名）→ 647→649
    // 2026-11-27 批R25：+1（IP-0680 云母含量 %，JG/T 494-2016 表3，人裁⑤立码）→ 649→650
    // 2026-11-27 批R30：+1（IP-0685 吸铵值新码，GB/T 51003-2014 表4.1.7 沸石粉，
    // shared 1c805da「counts 771/655/949」）→ 650→655（本钉面批R30 漏改，批R31 补钉）
    // 2026-11-28 批R34：IP-0686~0689 wp 域 4 参（GB 12952-2011 表2，随批立码）→ 655→659
    // 2026-11-28 批R34批2：IP-0690~0698 wp 域 9 参（GB 18173.1-2012 表5/表6，随批立码）→ 659→668
    // 2026-11-28 批R34批3：IP-0699~0705 wp 域 7 参（GB 18445-2012 表1/表2，随批立码）→ 668→675
    // 2026-11-28 批R34批4：IP-0706~0717 wp 域 12 参（GB/T 19250-2013 表1-3，随批立码）→ 675→687
    // 2026-11-28 批R34批5：IP-0718 wp 域 1 参（GB/T 23445-2009 表1 浸水处理拉伸强度保持率，随批立码）→ 687→688
    // 2026-11-29 批R34批6：IP-0719~0730 wp 域 12 参（GB/T 23457-2025/2017 表2 双版，随批立码）→ 688→700
    // 2026-11-29 批R34批7：IP-0731~0735 wp 域 5 参（JC/T 984-2011 表1：抗渗三形态+28d 粘结+耐碱性，随批立码）→ 700→705
    // 2026-11-29 批R34批8：IP-0736~0744 wp 域 9 参（GB 18242-2008 表2，随批立码）→ 705→714
    // 2026-11-29 批R34批9：IP-0745 脆性温度 ℃ / IP-0746 橡胶与金属粘合 wp 域 2 参（GB/T 18173.2-2014 表3，随批立码）→ 714→716
    // 2026-11-29 批R34批10：IP-0747 高温流淌性 / IP-0748 低温试验 wp 域 2 参（GB/T 18173.3-2014 表3，随批立码）→ 716→718
    // 2026-11-29 批R34人裁1：+IP-0749 片状颗粒含量/IP-0750 岩石抗压强度/IP-0751 坍落度经时变化量/IP-0752 含气量经时变化量 4 参 −IP-0097/IP-0564 2 码（合一/拆双码）→ 718→720
    // 2026-11-30 批R36 治理批：+IP-0753 pH值（拌合用水）pH/IP-0754 可溶物含量（拌合用水）mg/L wp 域 2 参（JGJ 63-2006 表3.1.1，随批立码）→ 720→722
    // 2026-11-30 批R37b：+IP-0755 限制膨胀率（水中 7 d）/% +IP-0756 限制膨胀率（空气中 21 d）/%（GB/T 23439-2017 表1(续)，固化条件轴立码）→ 722→724
    // 2026-12-01 批R49：−IP-0012 低温柔度（与 IP-0022 同语义重复条目退役，字典本体摘除）→ 724→723
    // 2026-12-02 卷材涂料规格轴批：+IP-0757 最大拉伸强度 MPa（JC/T 483 IP-0023 拉伸粘结性双子指标拆码新立码）→ 723→724
    // 2026-12-02 IP-0715 拆码批：+IP-0758 可溶性铅/+IP-0759 可溶性镉/+IP-0760 可溶性铬/+IP-0761 可溶性汞（GB/T 19250-2013 表3 元素拆码）−IP-0715 可溶性重金属（拆码后零引用摘码）→ 724→727
    expect(
      params.length,
      "字典总数 675→646→647→649→650→655→659→668→675→687→688→700→705→714→716→718→720→722→724→723→724→727",
    ).toBe(727);
    const leaked = Object.keys(F3_FIELD_KEYS).filter((c) => codeSet.has(c));
    expect(leaked, "中间量残留字典").toEqual([]);
  });

  it("②junction/std-bind 无 29 码（junction 950→921→923：批R15 +2；923→929：MgO 批 +6；std-bind 581→552 不变；552→558：MgO 批 +6）", () => {
    const bad: string[] = [];
    for (const code of Object.keys(F3_FIELD_KEYS)) {
      const js = junctions.filter((r) => r.inspection_parameter_code === code);
      if (js.length !== 0) bad.push(`${code} junction 残留=${js.length}`);
      const bs = stdBinds.filter((r) => r.inspection_parameter_code === code);
      if (bs.length !== 0) bad.push(`${code} std-bind 残留面`);
    }
    expect(
      junctions.length,
      "junction 总数 950→921→923（批R15 P2×IP-0100/P2×IP-0677）；923→929（MgO 批 IP-0678/0679 ×3 对象镜像）；929→949（批R28 +12 批R30 +1，shared 1c805da）",
    ).toBe(snapshot.object_parameters.total);
    expect(
      stdBinds.length,
      "std-bind 总数 581→552（批R15 零触碰，20065 先例同形）；552→558（MgO 批 ×3 标准镜像：GB175/176 各 +2、JCT600 +2 无独立钉）",
    ).toBe(snapshot.standard_parameters.total);
    expect(bad, "junction/std-bind 残留面").toEqual([]);
  });

  it("③calc 八串字段键形钉值 + 引擎门过（allowedKeys=字典码面∪字段键集）", () => {
    const bad: string[] = [];
    const allowedKeys = [...codeSet, ...fieldKeySet];
    for (const [param, formula] of Object.entries(F3_FORMULAS)) {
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
      const failure = checkFormulaEngine(formula, allowedKeys);
      if (failure) bad.push(`${param} 引擎门 ${failure.code}: ${failure.detail}`);
    }
    expect(bad, "calc 八串翻型面").toEqual([]);
  });

  it("③b 数值回归锚（R3 组装面：hook 组出 contexts 与回归 cross 逐键全等；数值真值锚已随求值面迁 rules 侧）", () => {
    const bad: string[] = [];
    for (const c of REGRESSION) {
      const formula = F3_FORMULAS[c.param]!;
      const req = buildCalcEvaluateRequest({
        parameterCode: c.param,
        judgmentStandardCode: STD,
        testingStandardCode: STD,
        formula,
        paramResultValue: (code) => c.cross[code],
      });
      if (req.contexts.length !== 1) {
        bad.push(`${c.param} contexts 组数=${req.contexts.length} ≠ 1`);
        continue;
      }
      const ctx = req.contexts[0]!;
      const wantKeys = Object.keys(c.cross).sort();
      const gotKeys = Object.keys(ctx).sort();
      if (JSON.stringify(gotKeys) !== JSON.stringify(wantKeys))
        bad.push(`${c.param} 键面漂移 got=[${gotKeys}] want=[${wantKeys}]`);
      for (const [k, v] of Object.entries(c.cross)) {
        if (ctx[k] !== v) bad.push(`${c.param} ${k}: ${String(ctx[k])} ≠ ${String(v)}`);
      }
      void c.expected; // 数值真值锚在 rules 侧（R2 回归门）；此处保留数据面供对照
    }
    expect(bad, "hook 组装回归锚").toEqual([]);
  });

  it("④卡模板十三张 v2（碱含量卡 v3 直录批；computed 列 field=total + from=formulaIdents 全等；采集输入列=字段键集，列序=映射表序，位次在 computed 之前；MgO 三卡批 10→13）", () => {
    const bad: string[] = [];
    for (const [param, cardCode] of Object.entries(CARDS)) {
      const card = interfaces.find((r) => r.code === cardCode);
      if (!card) {
        bad.push(`${cardCode} 卡缺`);
        continue;
      }
      // 碱含量卡 v3（直录批 2026-11-26 真实换版 v2→v3），余卡 v2。
      if (card.version !== 2 && card.version !== 3)
        bad.push(`${cardCode} version=${String(card.version)}`);
      const config = card.config as {
        fields: Array<{ type: string; columns?: Array<Row> }>;
        computed: Array<Row>;
      };
      const columns = config.fields?.[0]?.columns ?? [];
      const computedIdx = columns.findIndex(
        (c) => c.mode === "computed" && c.algorithm === "formula",
      );
      const computedCol = columns[computedIdx];
      if (!computedCol || computedCol.field !== "total")
        bad.push(`${cardCode} computed 列形状`);
      const comp = config.computed?.[0];
      if (!comp || comp.algorithm !== "formula") bad.push(`${cardCode} computed 项形状`);
      // 去重判定键钉（终审 Minor 4，2026-11-22）：顶层 computed.field 与表内
      // computed 列同 field 且 algorithm==="formula" 是灰底盒去重条件
      // （DynamicFormRenderer）——顶层 field 漂移会静默去重失效（灰盒复现）。
      if (comp && computedCol && comp.field !== computedCol.field)
        bad.push(
          `${cardCode} 顶层 computed.field=${String(comp.field)} ≠ 列 field=${String(computedCol.field)}（去重判定键漂移）`,
        );
      const formula = F3_FORMULAS[param]!;
      const idents = formulaIdents(formula);
      if (JSON.stringify(comp?.from) !== JSON.stringify(idents))
        bad.push(
          `${cardCode} from=${JSON.stringify(comp?.from)} want=${JSON.stringify(idents)}`,
        );
      // 采集输入列：field 键集与列序全等；label=语义+单位后缀；位次在 computed 之前
      const wantFields = CARD_INPUT_FIELDS[param]!;
      const inputCols = columns.filter((c) => c.mode === "input");
      const gotFields = inputCols.map((c) => String(c.field));
      if (JSON.stringify(gotFields) !== JSON.stringify(wantFields))
        bad.push(
          `${cardCode} 采集列=${JSON.stringify(gotFields)} want=${JSON.stringify(wantFields)}`,
        );
      for (const col of inputCols) {
        const key = String(col.field);
        const entry = Object.values(F3_FIELD_KEYS).find((e) => e.key === key);
        if (!entry) continue;
        const wantLabel = entry.unit ? `${entry.label} (${entry.unit})` : entry.label;
        if (col.label !== wantLabel)
          bad.push(`${cardCode}.${key} label=${String(col.label)} want=${wantLabel}`);
      }
      if (computedIdx >= 0 && inputCols.some((c) => columns.indexOf(c) > computedIdx))
        bad.push(`${cardCode} 采集列须在 computed 列之前`);
      const link = interfaceLinks.find(
        (r) =>
          r.inspection_parameter_code === param && r.param_interface_code === cardCode,
      );
      if (!link) bad.push(`${param} link 缺`);
    }
    expect(
      WITH_COLLECTION.length,
      "带采集列卡数（11→12：碱含量直录批碱卡入采集列）",
    ).toBe(12);
    expect(bad, "卡模板面").toEqual([]);
  });

  it("⑤全域键二分——IP 形 idents ⊆ 字典码面；F3 十卡字段形 idents ⊆ 本卡采集列 field 集（混键串 IP-0623 同串两类键）", () => {
    const bad: string[] = [];
    for (const r of calcRows) {
      const f = r.formula;
      if (typeof f !== "string" || f === "") continue;
      for (const ident of formulaIdents(f)) {
        if (/^IP-\d+$/.test(ident) && !codeSet.has(ident))
          bad.push(`${String(r.inspection_parameter_code)} → ${ident}`);
      }
    }
    for (const [param, cardCode] of Object.entries(CARDS)) {
      const card = interfaces.find((r) => r.code === cardCode);
      const config = card?.config as
        | {
            fields: Array<{ type: string; columns?: Array<Row> }>;
          }
        | undefined;
      const inputFields = new Set(
        (config?.fields?.[0]?.columns ?? [])
          .filter((c) => c.mode === "input")
          .map((c) => String(c.field)),
      );
      for (const ident of formulaIdents(F3_FORMULAS[param]!)) {
        if (/^IP-\d+$/.test(ident)) continue;
        if (!inputFields.has(ident))
          bad.push(`${param} 字段键 ${ident} 不在 ${cardCode} 采集列`);
      }
    }
    expect(bad, "formula idents 键二分").toEqual([]);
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

  it("⑦GB/T 176-2025 calc 行面守恒——25 行不增不减不重（MgO 三参数三卡批 23→25：IP-0006 翻型 + IP-0678/0679 立行）", () => {
    const rows = calcRows.filter((r) => r.testing_standard_code === STD);
    expect(rows.length, "176 calc 行数守恒").toBe(25);
    const keys = rows.map((r) => String(r.inspection_parameter_code));
    expect(new Set(keys).size, "参数码无重复").toBe(keys.length);
  });

  it("⑧翻型十参数 link 归并唯一——default 旧卡 link 不得残留（resolveInterfaceByParam pool[0] 先落库先赢，残留=真卡被旧卡遮蔽）", () => {
    const bad: string[] = [];
    // 批R31（2026-11-27 人批裁④）：IP-0004 双 link（IP-0577 先例）——本卡
    // cement-chem-chloride 全局之外另挂海砂面 sea-sand-chloride @ RN-103-1
    // （作用域不同不遮蔽：RN-103-1 报告名下唯一命中），本卡挂卡仍断言在册。
    for (const [param, cardCode] of Object.entries(CARDS)) {
      const ls = interfaceLinks.filter((r) => r.inspection_parameter_code === param);
      if (param === "IP-0004") {
        if (ls.length !== 2) {
          bad.push(`${param} link 行数=${ls.length}（应 2：本卡+海砂卡）`);
          continue;
        }
        if (!ls.some((l) => l.param_interface_code === cardCode))
          bad.push(`${param} 缺本卡挂卡 ${cardCode}`);
        continue;
      }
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
