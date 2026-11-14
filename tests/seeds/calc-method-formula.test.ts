// 种子不变式（批1 公式填充，2026-11-11 人审定稿；批D 裁定① 2026-11-12 Fm 键翻 kN
// 语境——formula 串补 * 1000，四镜像同 commit）：钢筋域 OBJ-SP01-P2 四参数
// （IP-0086/0087/0559/0560）的 calc 行 formula=定稿表达式、rounding_rule=新文案，
// 三镜像逐字一致且行集一致；域外行 formula 不得被误伤。
// 镜像真源方向（B1 Phase1 改）：shared/seeds 唯一源（管线直写）；vendor/generated
// 旧镜像面随 B1 Phase4 退役后从本测试面摘除。
import { describe, expect, it } from "vitest";
import vendorCalcMethods from "../../vendor/msw/src/seeds/inspection-calculation-method.json";
import generatedCalcRules from "../../src/data/generated/inspection-calculation-rule.json";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";

const snapshotCalcMethods = loadSharedSeedRaw("inspection_calculation_methods");

const EXPECTED: Record<string, { formula: string; roundingRule: string }> = {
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
};

type Row = Record<string, unknown>;
const OBJECT = "OBJ-SP01-P2";

// 归一化：vendor/generated 是 camelCase，src/seeds 快照是 snake_case；缺 formula 键视为 null。
function normalize(rows: unknown[], shape: "camel" | "snake") {
  return (rows as Row[]).map((r) => ({
    object: String(shape === "camel" ? r.inspectionObjectCode : r.inspection_object_code),
    parameter: String(
      shape === "camel" ? r.inspectionParameterCode : r.inspection_parameter_code,
    ),
    formula: r.formula === undefined ? null : (r.formula as string | null),
    roundingRule:
      (shape === "camel" ? r.roundingRule : r.rounding_rule) === undefined
        ? null
        : ((shape === "camel" ? r.roundingRule : r.rounding_rule) as string | null),
    specimenCount: Number(shape === "camel" ? r.specimenCount : r.specimen_count),
    sortOrder: Number(shape === "camel" ? r.sortOrder : r.sort_order),
    reportNameCode: ((shape === "camel" ? r.reportNameCode : r.report_name_code) ??
      null) as string | null,
  }));
}

const MIRRORS: Array<[string, ReturnType<typeof normalize>]> = [
  ["vendor", normalize(vendorCalcMethods as unknown[], "camel")],
  ["generated", normalize(generatedCalcRules as unknown[], "camel")],
  ["snapshot", normalize(snapshotCalcMethods as unknown[], "snake")],
];

const p2 = (rows: ReturnType<typeof normalize>) =>
  rows.filter((r) => r.object === OBJECT);

describe("种子不变式：钢筋域 calc 行公式填充（批1）", () => {
  it("用例1：OBJ-SP01-P2 域四参数行 formula/roundingRule 与定稿逐字相等（三镜像）", () => {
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

  it("用例2：三镜像全文件行集按 object+parameter+specimenCount+sortOrder+reportNameCode 多重集相等", () => {
    const key = (r: {
      object: string;
      parameter: string;
      specimenCount: number;
      sortOrder: number;
      reportNameCode: string | null;
    }) =>
      `${r.object}|${r.parameter}|${r.specimenCount}|${r.sortOrder}|${r.reportNameCode}`;
    const sets = MIRRORS.map(([name, rows]) => ({
      name,
      keys: rows.map(key).sort(),
    }));
    expect(sets[1]!.keys, `${sets[1]!.name} vs ${sets[0]!.name}`).toEqual(sets[0]!.keys);
    expect(sets[2]!.keys, `${sets[2]!.name} vs ${sets[1]!.name}`).toEqual(sets[1]!.keys);
  });

  it("用例2b：绝对计数护栏——每镜像全文件 21 行、OBJ-SP01-P2 域 11 行（键漂移防假绿）", () => {
    for (const [name, rows] of MIRRORS) {
      // 2026-11-13 批F：IP-0002 安定性新行（人裁收批）三镜像 +1 → 20→21；
      // 2026-11-14 批G：人裁放行 --write，calc +10（ce 补锚导入）三镜像 → 21→31
      expect(rows.length, `${name} 全文件行数`).toBe(31);
      expect(p2(rows).length, `${name} ${OBJECT} 域行数`).toBe(11);
    }
  });

  it("用例3：全域扫描——formula 非空的行必属定稿四参数（其余行不得被扰动）", () => {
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
    expect(touched, "formula 非空 ⇒ parameter ∈ 定稿四参数").toEqual([]);
  });
});
