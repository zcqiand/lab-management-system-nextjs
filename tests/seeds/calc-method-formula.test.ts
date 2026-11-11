// 种子不变式（批1 公式填充，2026-11-11 人审定稿）：钢筋域 OBJ-SP01-P2 四参数
// （IP-0086/0087/0559/0560）的 calc 行 formula=定稿表达式、rounding_rule=新文案，
// 三镜像逐字一致且行集一致；域外行 formula 不得被误伤。
// 镜像真源方向：vendor（灌库）→ generated → src/seeds（快照）。
import { describe, expect, it } from "vitest";
import vendorCalcMethods from "../../vendor/msw/src/seeds/inspection-calculation-method.json";
import generatedCalcRules from "../../src/data/generated/inspection-calculation-rule.json";
import snapshotCalcMethods from "../../src/seeds/inspection_calculation_methods.json";

const EXPECTED: Record<string, { formula: string; roundingRule: string }> = {
  "IP-0086": {
    formula: "ROUND_HALF_EVEN(Fm / (PI() * d^2 / 4), 1)",
    roundingRule: "GB/T 8170 修约到 1（五成双）",
  },
  "IP-0087": {
    formula: "ROUND_HALF_EVEN(Fm / (PI() * d^2 / 4), 1)",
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

  it("用例2：三镜像 OBJ-SP01-P2 域行集按 object+parameter+specimenCount+sortOrder 多重集相等", () => {
    const key = (r: { parameter: string; specimenCount: number; sortOrder: number }) =>
      `${OBJECT}|${r.parameter}|${r.specimenCount}|${r.sortOrder}`;
    const sets = MIRRORS.map(([name, rows]) => ({
      name,
      keys: p2(rows).map(key).sort(),
    }));
    const [vendorSet, generatedSet, snapshotSet] = sets;
    expect(vendorSet.keys).toEqual(generatedSet.keys);
    expect(generatedSet.keys).toEqual(snapshotSet.keys);
  });

  it("用例3：域外同算法键行（IP-0150/0151/0152/0153/0155）formula 仍为 null/缺失", () => {
    const touched: string[] = [];
    for (const [name, rows] of MIRRORS) {
      for (const r of p2(rows)) {
        if (r.parameter in EXPECTED) continue;
        if (r.formula !== null)
          touched.push(`${name} ${r.parameter}: formula=${JSON.stringify(r.formula)}`);
      }
    }
    expect(touched, "本批只填四参数，域外行 formula 不得被扰动").toEqual([]);
  });
});
