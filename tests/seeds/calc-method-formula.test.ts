// 种子不变式（批1 公式填充，2026-11-11 人审定稿；批D 裁定① 2026-11-12 Fm 键翻 kN
// 语境——formula 串补 * 1000，四镜像同 commit）：钢筋域 OBJ-SP01-P2 四参数
// （IP-0086/0087/0559/0560）的 calc 行 formula=定稿表达式、rounding_rule=新文案。
// 挂账 58（2026-11-19 人批三决定）：IP-0568 粉煤灰总量行 manual→formula（第五参数，
// ident 键=IP 码，OBJ-SP01-P7，GB/T 1596-2017 7.3 三输入合成）。
// B1 Phase4 Task 13：vendor/generated 旧镜像面已退役，不变式收敛 shared/seeds
// 单面（同 retest-mode-seeds 先例，头注释预授权）。
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";
// §8.6 钉锚集合真源（method 40 ∪ 白名单 3）在判定挂链快照护栏内，
// calc 面不变量跨测试模块消费同源集合。
import {
  METHOD_TESTING_STANDARDS,
  WHITELIST_DUAL_CHAIN_STANDARDS,
} from "./judgment-link-snapshot.test";

const snapshotCalcMethods = loadSharedSeedRaw("inspection_calculation_methods");

const EXPECTED: Record<string, { formula: string; roundingRule: string | null }> = {
  "IP-0086": {
    formula: "ROUND_HALF_EVEN(Fm * 1000 / (PI() * d^2 / 4), 0)",
    roundingRule: "GB/T 8170 修约到 1（五成双）",
  },
  "IP-0087": {
    formula: "ROUND_HALF_EVEN(Fm * 1000 / (PI() * d^2 / 4), 0)",
    roundingRule: "GB/T 8170 修约到 1（五成双）",
  },
  "IP-0559": {
    formula: "ROUND_HALF_EVEN(Rm / ReH, 2)",
    roundingRule: "GB/T 8170 修约到 0.01（五成双）",
  },
  "IP-0560": {
    formula: "ROUND_HALF_EVEN(ReH / ReH_spec, 2)",
    roundingRule: "GB/T 8170 修约到 0.01（五成双）",
  },
  // 挂账 58：粉煤灰总量=三输入合成（ident 键=IP 码直做，运行时 evaluateFormula
  // 求值；无独立修约面 → roundingRule=null）。verdict 由 autoVerdict 对照 techReq。
  "IP-0568": {
    formula: "IP-0621 + IP-0622 + IP-0623",
    roundingRule: null,
  },
  // 批F2（挂账 75，2026-11-21 人裁三答）：GB/T 176-2025 化学面十行 manual→formula
  // （OBJ-SP01-P1；ident=新采集/配置 IP 码 0648~0676 + 现行 IP-0622/0626/0627/
  // 0634/0635；采集值立码码面路）。钉值/回归锚/边界钉在 cement-176-formula-batch
  // 护栏（本文件只守全域不变式）。
  "IP-0004": {
    formula: "1.773 * 5.00 * (V44 - V43) / (m50 * 1000) * 100",
    roundingRule: null,
  },
  "IP-0008": {
    formula: "(m14 - m014) * 0.343 / m13 * 100",
    roundingRule: null,
  },
  "IP-0218": {
    formula: "(m - m1) / m * 100",
    roundingRule: null,
  },
  "IP-0385": {
    formula: "(m16 - m016) / m15 * 100",
    roundingRule: null,
  },
  "IP-0403": {
    formula: "T_FCaO * V47 / (m58 * 1000) * 100",
    roundingRule: null,
  },
  "IP-0623": {
    formula:
      "T_Al2O3 * ((V24 + V25) - (V024 + V025)) * 10 / (m17 * 1000) * 100 - 0.639 * IP-0622",
    roundingRule: null,
  },
  "IP-0624": {
    formula: "T_CaO * (V26 - V026) * 10 / (m17 * 1000) * 100",
    roundingRule: null,
  },
  "IP-0628": {
    formula: "0.4810 * ((V28 - K2 * V29) - (V028 - K2 * V029)) / (m31 * 1000) * 100",
    roundingRule: null,
  },
  // 碱含量直录批（2026-11-26 人批指令）：撤批F2 跨 IP 引用，翻卡局部采集键直录型
  //（GB/T 176-2025 式(42)/(43)/(44)；锚位/钉值面在 cement-176-formula-batch 护栏）。
  "IP-0007": {
    formula:
      "r2 * 100 / (m30 * 1000000) * 100 + 0.658 * r1 * 100 / (m30 * 1000000) * 100",
    roundingRule: null,
  },
  "IP-0636": {
    formula: "IP-0635 + 0.658 * IP-0634",
    roundingRule: null,
  },
  // MgO 三参数三卡批（2026-11-25 人批）：GB/T 176-2025 三法（式39/式61/式62），
  // 锚位/字段键/钉值面在 cement-176-formula-batch 护栏。
  "IP-0006": {
    formula: "T_MgO * ((V37 - V037) - (V38 - V038)) * 10 / (m23 * 1000) * 100",
    roundingRule: null,
  },
  "IP-0678": {
    formula: "c5 * 100 * n2 / (m27 * 1000000) * 100",
    roundingRule: null,
  },
  "IP-0679": {
    formula:
      "T_MgO * ((V37 - V037) - (V38 - V038)) * 10 / (m23 * 1000) * 100 - 0.57 * wMnO",
    roundingRule: null,
  },
};

type Row = Record<string, unknown>;
const OBJECT = "OBJ-SP01-P2";

// 归一化：shared/seeds 是 snake_case；缺 formula 键视为 null。
function normalize(rows: unknown[]) {
  return (rows as Row[]).map((r) => ({
    object: String(r.inspection_object_code),
    parameter: String(r.inspection_parameter_code),
    formula: r.formula === undefined ? null : (r.formula as string | null),
    roundingRule: (r.rounding_rule ?? null) as string | null,
    sortOrder: Number(r.sort_order),
  }));
}

const MIRRORS: Array<[string, ReturnType<typeof normalize>]> = [
  ["snapshot", normalize(snapshotCalcMethods as unknown[])],
];

const p2 = (rows: ReturnType<typeof normalize>) =>
  rows.filter((r) => r.object === OBJECT);

describe("种子不变式：钢筋域 calc 行公式填充（批1）", () => {
  it("用例1：OBJ-SP01-P2 域四参数行 formula/roundingRule 与定稿逐字相等（shared 唯一源）", () => {
    const bad: string[] = [];
    for (const [name, rows] of MIRRORS) {
      for (const r of p2(rows)) {
        const exp = EXPECTED[r.parameter];
        if (!exp) continue;
        if (r.formula !== exp.formula || r.roundingRule !== exp.roundingRule) {
          bad.push(
            `${name} ${r.parameter} (sort ${r.sortOrder}): formula=${JSON.stringify(r.formula)} rounding=${JSON.stringify(r.roundingRule)}`,
          );
        }
      }
    }
    expect(bad, "公式/修约文案与定稿不一致").toEqual([]);
  });

  it("用例2b：绝对计数护栏——全文件 61 行、OBJ-SP01-P2 域 13 行（键漂移防假绿）", () => {
    for (const [name, rows] of MIRRORS) {
      // 2026-11-13 批F：IP-0002 安定性新行（人裁收批）+1 → 20→21；
      // 2026-11-14 批G：人裁放行 --write，calc +10（ce 补锚导入）→ 21→31；
      // 2026-11-16 REQ-2026-039 §8.4：IP-0003 GB 175-2023 行删（17671 行已在）
      // → 31→30；
      // 2026-11-17 批R2：JGJ 107-2016 calc 三行（IP-0087/0154/0151，全 P2）
      // → 30→33 / 11→14；
      // 2026-11-18 批R3：GB 13788-2024 IP-0153 重量偏差 manual 单行（P2，
      // 7.5 式(3) 锚 + 表4 挂面）→ 33→34 / 14→15；
      // 2026-11-18 批CE2：GB/T 8074-2008 IP-0548 比表面积 manual 单行（P1，
      // 8.1-8.3 式(2)-(7) 锚 + 8.4.1 修约面）→ 34→35（P1 域计数无钉）
      // 2026-11-18 批S2：GB/T 50123-2019 土工域立域 calc 两行（P9，IP-0226
      // 最大干密度 13.4.2+13.4.4 锚 / IP-0227 最优含水率 13.4.1+13.4.4+5.2.3 锚）
      // → 35→37（P9 域计数无钉；IP-0228 压实系数 50123 无算式面零硬凑）
      // 2026-11-18 批B：砖砌块域 calc 十行（P4，2542×3 / 4111×3 / 11969×4，
      // IP-0055/0056/0059/0189/0195 × 三方法标公式面锚）
      // → 37→47（P4 域计数无钉）
      // 2026-11-18 批WP：防水域立域 calc 五行（P10-防水涂料×16777 三行 IP-0034/
      // 0045/0057 + P10-防水卷材×328.8 两行 IP-0010/0011，prose 计算面锚）
      // → 47→52（P10 域计数无钉）
      // 2026-11-18 批M：砂浆域立域 calc 十一行（P8 砂浆×70 四行 IP-0055/0001/
      // 0225/0223 + SP07-P13×70 同四行 + SP05-P1/P4/P5×70 拉伸粘结 IP-0296 三行，
      // 公式面 2 锚 + prose 计算面 3 锚）
      // → 52→63（P2 域计数无钉）
      // 2026-11-18 账 44 人裁收口：228.1 双胞胎变体行删 null 报告名孪生两行
      // （IP-0086/0087 各留 RN-102-2 行，seeds↔DB 全等面恢复，dedupe 零丢）
      // → 63→61 / 15→13
      // 2026-11-18 批CE4：GB/T 176-2025 化学成分 calc 三行（P1，挂账 53① 人批——
      // IP-0006 氧化镁 6.11.3/6.30.2 式(39)/(61)/(62) + IP-0385 不溶物 6.6.3 式(32)
      // + IP-0403 游离氧化钙 6.42.3-6.45.3 式(75)-(78)，均 manual 公式进 remark）
      // → 61→64（P1 域计数无钉）
      // 2026-11-19 批CE8：GB/T 176-2025 calc 16 码 31 式转录（P1，IP-0621~0636，
      // manual 公式进 remark；基准法+代用法双面）+ GB/T 1596-2017 IP-0568 总量
      // 三输入合成行（P7，1596 7.3 锚）→ 64→81（P1 域计数无钉）
      // 2026-11-19 批54：GB/T 1346-2024 标准稠度用水量立码 IP-0638 calc 三行
      // （P1，manual 公式进 remark：8.3 试杆/9.3.3 调整水量/9.3.4 式(1)）→ 81→84
      // 2026-11-19 挂账 58：IP-0568 总量行 manual→formula（行数不变，formula 面
      // 由 manual+remark 转 formula 串，见 calc-method-formula 定稿五参数）
      // 2026-11-21 批F2：GB/T 176-2025 化学面十行 manual→formula（行数不变，
      // 翻型 in-place 只动 algorithm_type/formula/remark/updated_at，见
      // cement-176-formula-batch 护栏；曲线族 12 行+IP-0631 维持 manual 人裁边界）
      // 2026-11-25 A 批：直录参数判定缺口（人批）——IP-0550/0551/0552（GB/T 1346-2024）
      // + IP-0549（GB/T 1345-2026）manual 四行 → 84→88（P1 域计数无钉）
      // 2026-11-25 MgO 三参数三卡批（人批「② 三参数三卡」）：IP-0006 翻型
      // + IP-0678/0679 新行（GB/T 176-2025 三法，P1）→ 88→90（P1 域计数无钉）
      expect(rows.length, `${name} 全文件行数`).toBe(90);
      expect(p2(rows).length, `${name} ${OBJECT} 域行数`).toBe(13);
    }
  });

  it("用例4：calc 行 testing_standard_code ∈ method ∪ 白名单（REQ-2026-039 §8.6#3 防复发不变量）", () => {
    // method 集合（40）真源 _work/standard-kind-draft.md，机械生成内联；
    // 白名单（4）= §8.3 双链混合型 + 批R2 JGJ 107-2016（判定+试验真双链）；
    // GB/T 50082-2009 = §5 版本错位挂账显式例外。
    const allowed = new Set([
      ...METHOD_TESTING_STANDARDS,
      ...WHITELIST_DUAL_CHAIN_STANDARDS,
      "GB/T 50082-2009",
    ]);
    const bad: string[] = [];
    const rawRows = snapshotCalcMethods as unknown as Row[];
    for (const r of rawRows) {
      const std = String(r.testing_standard_code ?? "");
      if (!allowed.has(std)) {
        bad.push(`${r.inspection_object_code} ${r.inspection_parameter_code}: ${std}`);
      }
    }
    expect(bad, "calc 行锚定 verdict 标准（∉ method ∪ 白名单）").toEqual([]);
  });

  it("用例3：全域扫描——formula 非空的行必属定稿十五参数（其余行不得被扰动）", () => {
    const touched: string[] = [];
    for (const [name, rows] of MIRRORS) {
      for (const r of rows) {
        if (r.formula === null) continue;
        if (!(r.parameter in EXPECTED))
          touched.push(
            `${name} ${r.object} ${r.parameter}: formula=${JSON.stringify(r.formula)}`,
          );
      }
    }
    expect(touched, "formula 非空 ⇒ parameter ∈ 定稿十五参数").toEqual([]);
  });
});
