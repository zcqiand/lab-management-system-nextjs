// 负值物理有效性守卫种子护栏（2026-11-24 人批「② +① 执行」，spec
// xr-code-suite/docs/superpowers/specs/2026-11-24-calc-negative-guard-design.md
// 裁定 2）：formula 行求值结果物理非负（组分质量分数/百分率族），conditions
// 必须携带 `{"resultNonNegative":true}` 旗标——rules evaluate/records 双路径
// 据此阻断判定（NEGATIVE_RESULT + verdict ""）。旗标只在 formula 行出现：
// 未来出现合法带符号 formula 行（差值类）时，本测试变更是人批时刻，禁顺手扩面。
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";

type Row = Record<string, unknown>;

const calcRows = loadSharedSeedRaw("inspection_calculation_methods") as Row[];

const FLAG_JSON = '{"resultNonNegative":true}';

describe("calc_methods 种子：resultNonNegative 旗标面（formula 行不变式）", () => {
  it("algorithm_type=formula 行必须带 resultNonNegative 旗标", () => {
    const formulas = calcRows.filter((r) => r.algorithm_type === "formula");
    expect(formulas.length).toBeGreaterThan(0);
    const missing = formulas.filter((r) => r.conditions !== FLAG_JSON);
    expect(missing).toEqual([]);
  });

  it("旗标只在 formula 行出现（非 formula 行禁带——范围钉死防顺手扩）", () => {
    const offenders = calcRows.filter(
      (r) => r.algorithm_type !== "formula" && r.conditions === FLAG_JSON,
    );
    expect(offenders).toEqual([]);
  });
});
