// 一致性测试（批 2）：spec §批2——解析批 1 填充的种子表达式，喂同一组输入，
// 与 REGISTRY 代码结果逐位对照。公式原文取自种子唯一源（公式被改即红；
// B1 Phase4 Task 13：vendor 镜像退役，锚切 shared/seeds）。
// 用例 4 = GB/T 8170 偏差钉住（spec §9-1 已确认偏差）：引擎五成双 / 现行代码 half-up。
// 批 3a 修 half-up 时：code 断言 1.13 → 1.12，本用例转为全等价（开门钥匙）。
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../../helpers/shared-seeds";
import { REGISTRY } from "@/features/data-entry/models/algorithms";
import type { AlgorithmContext } from "@/features/data-entry/models/algorithms";
import { evaluateFormula } from "@/lib/calc-engine/evaluate";
import type { CalcOutput } from "@/lib/calc-engine/types";

type Row = Record<string, unknown>;

const calcMethods = loadSharedSeedRaw("inspection_calculation_methods");

// 从种子取 formula 原文（parameter + sortOrder 选行）。
// 账 44（2026-11-18 人裁）：228.1 双胞胎孪生行已删 null 报告名行——IP-0087 唯一行
// = RN-102-2（sort 16，remark 带 JGJ 机械连接尾注），formula 原文与旧 sort=4 行逐字节相同。
function seedFormula(parameter: string, sortOrder: number): string {
  const row = (calcMethods as Row[]).find(
    (r) => r.inspection_parameter_code === parameter && r.sort_order === sortOrder,
  );
  if (!row || typeof row.formula !== "string" || row.formula.length === 0) {
    throw new Error(`seed formula missing for ${parameter} sort=${sortOrder}`);
  }
  return row.formula;
}

function ctx(overrides: Partial<AlgorithmContext>): AlgorithmContext {
  return {
    values: {},
    params: {},
    techReq: undefined,
    techReqId: "",
    techReqLabel: "",
    crossRecord: undefined,
    formulaInput: undefined,
    ...overrides,
  };
}

function engineStrengths(
  formula: string,
  contexts: Record<string, number>[],
): CalcOutput {
  return evaluateFormula({ formula, contexts });
}

/** 双侧非全零哨兵（防双双挂零假绿）。 */
function expectNonZero(values: unknown[]): void {
  expect(values.some((v) => typeof v === "number" && v > 0)).toBe(true);
}

describe("一致性：种子公式 × REGISTRY 代码", () => {
  it("用例1 强度：steel_tensile 逐位等价", () => {
    const loads = [82.4, 96.15, 63.8];
    const dias = [25, 25, 25];
    const code = REGISTRY["steel_tensile"]!(ctx({ values: { loads, diameters: dias } }));
    // 批D 裁定① 后 Fm 键语义=kN（与 REGISTRY loads 同语境，公式内 ×1000）
    const engine = engineStrengths(seedFormula("IP-0087", 16), [
      { Fm: 82.4, d: 25 },
      { Fm: 96.15, d: 25 },
      { Fm: 63.8, d: 25 },
    ]);
    const codeStrengths = code.data["strengths"] as unknown[];
    expect(codeStrengths).toEqual(engine.strengths);
    expectNonZero(codeStrengths);
  });

  it("用例2 强屈比：yield_ratio 联立自动逐位等价", () => {
    const t = [561.1, 583.6];
    const y = [412.3, 445.2];
    const code = REGISTRY["yield_ratio"]!(
      ctx({ crossRecord: { tensileStrengths: t, yieldStrengths: y } }),
    );
    const engine = engineStrengths(seedFormula("IP-0559", 9), [
      { Rm: 561.1, ReH: 412.3 },
      { Rm: 583.6, ReH: 445.2 },
    ]);
    const codeStrengths = code.data["strengths"] as unknown[];
    expect(codeStrengths).toEqual(engine.strengths);
    expectNonZero(codeStrengths);
  });

  it("用例3 超强比：super_ratio 联立自动逐位等价", () => {
    const y = [412.3, 445.2];
    const code = REGISTRY["super_ratio"]!(
      ctx({
        crossRecord: { yieldStrengths: y, specStandardYield: 400 },
      }),
    );
    const engine = engineStrengths(seedFormula("IP-0560", 10), [
      { ReH: 412.3, ReH_spec: 400 },
      { ReH: 445.2, ReH_spec: 400 },
    ]);
    // super_ratio 的 data 键 = superRatios（2026-11-10 人裁：与 yield_ratio strengths 防撞键）
    const codeStrengths = code.data["superRatios"] as unknown[];
    expect(codeStrengths).toEqual(engine.strengths);
    expectNonZero(codeStrengths);
  });

  it("用例4 偏差钉住：1.125 五成双=1.12 vs half-up=1.13（批 3a 修 half-up 后 code 断言改 1.12）", () => {
    // 强屈比 tie：Rm=450/ReH=400 精确 1.125。
    // Phase 2 注：ctx.specimenCount 已退役——count 由 manual.length（values.ratios）
    // 驱动，钉单试件形状须显式给 1 长度 ratios。
    const engine = engineStrengths(seedFormula("IP-0559", 9), [{ Rm: 450, ReH: 400 }]);
    expect(engine.strengths).toEqual([1.12]);
    const code = REGISTRY["yield_ratio"]!(
      ctx({
        values: { ratios: [0] },
        crossRecord: { tensileStrengths: [450], yieldStrengths: [400] },
      }),
    );
    expect(code.data["strengths"]).toEqual([1.13]);
    // 超强比 tie：ReH=405/ReH_spec=360 同 1.125
    const engineSuper = engineStrengths(seedFormula("IP-0560", 10), [
      { ReH: 405, ReH_spec: 360 },
    ]);
    expect(engineSuper.strengths).toEqual([1.12]);
    const codeSuper = REGISTRY["super_ratio"]!(
      ctx({
        values: { ratios: [0] },
        crossRecord: { yieldStrengths: [405], specStandardYield: 360 },
      }),
    );
    expect(codeSuper.data["superRatios"]).toEqual([1.13]);
  });
});
