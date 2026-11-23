// calc 请求组装器（POST /api/calc/evaluate 备料面，R3 spec G3）。
//
// contexts 形状与 rules 引擎语义对齐（Record<string, number>[]）：
//   标量 formula → 单 context（undefined 键剔除 = rules extToContext 只收有限数）；
//   比值 formula（种子键面 Rm/ReH/ReH_spec）→ CrossRecordInput 数组逐组展开，
//   一组一 context（每组 = 一个试件组）；非有限值所在组剔除。
// techReq 选取镜像 rules I02（calc.ts:119-123）：verified 优先、sortOrder 升序、首行。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { describe, expect, it } from "vitest";

import {
  buildCalcEvaluateRequest,
  pickTechReqRef,
} from "@/features/data-entry/models/calc-request";
import type { TechnicalRequirementRow } from "@/features/data-entry/models/types";

const paramResultValueOf = (map: Record<string, number>) => (code: string) =>
  map[code];

function row(
  overrides: Partial<TechnicalRequirementRow> & { id: string },
): TechnicalRequirementRow {
  return {
    inspectionObjectCode: "OBJ-SP01-P2",
    inspectionParameterCode: "IP-0559",
    judgmentStandardCode: "GB/T 228.1-2021",
    valueType: "number",
    comparison: "≤",
    judgmentMode: "automatic",
    verificationStatus: "verified",
    sortOrder: 10,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  } as TechnicalRequirementRow;
}

describe("calc 请求组装器（R3 spec G3）", () => {
  it("标量 formula 组单 context，undefined 键剔除（rules extToContext 语义）", () => {
    const req = buildCalcEvaluateRequest({
      formula: "Rm/(π*d)",
      paramResultValue: paramResultValueOf({ Rm: 500, d: 18, 缺: undefined as never }),
    });
    expect(req.formula).toBe("Rm/(π*d)");
    expect(req.contexts).toEqual([{ Rm: 500, d: 18 }]);
    expect("techReq" in req).toBe(false);
  });

  it("强屈比 formula 按组展开：tensile/yield 逐位配对成三组 context", () => {
    const req = buildCalcEvaluateRequest({
      formula: "ROUND_HALF_EVEN(Rm / ReH, 2)",
      paramResultValue: paramResultValueOf({}),
      crossRecord: {
        tensileStrengths: [542, 538, 545],
        yieldStrengths: [431, 429, 430],
        specStandardYield: 400,
      },
    });
    expect(req.contexts).toEqual([
      { Rm: 542, ReH: 431 },
      { Rm: 538, ReH: 429 },
      { Rm: 545, ReH: 430 },
    ]);
  });

  it("超强比 formula 按组展开：yield/标准屈服逐位配对，标准值逐组复用", () => {
    const req = buildCalcEvaluateRequest({
      formula: "ROUND_HALF_EVEN(ReH / ReH_spec, 2)",
      paramResultValue: paramResultValueOf({}),
      crossRecord: {
        yieldStrengths: [431, 429],
        specStandardYield: 400,
      },
    });
    expect(req.contexts).toEqual([
      { ReH: 431, ReH_spec: 400 },
      { ReH: 429, ReH_spec: 400 },
    ]);
  });

  it("数组含非有限值的组剔除（脏值不进引擎）", () => {
    const req = buildCalcEvaluateRequest({
      formula: "ROUND_HALF_EVEN(Rm / ReH, 2)",
      paramResultValue: paramResultValueOf({}),
      crossRecord: {
        tensileStrengths: [542, NaN, 545],
        yieldStrengths: [431, 429, 430],
      },
    });
    expect(req.contexts).toEqual([
      { Rm: 542, ReH: 431 },
      { Rm: 545, ReH: 430 },
    ]);
  });

  it("跨参数值脏优先：页面 dirty 链值压过已存 ext 同键", () => {
    const req = buildCalcEvaluateRequest({
      formula: "IP-0087",
      extBag: { "IP-0087": 20 },
      paramResultValue: paramResultValueOf({ "IP-0087": 25 }),
    });
    expect(req.contexts).toEqual([{ "IP-0087": 25 }]);
  });

  it("techReq 选取镜像复现侧：verified 优先、sortOrder 升序取首行", () => {
    const picked = pickTechReqRef([
      row({ id: "un-1", verificationStatus: "reviewed", sortOrder: 1, comparison: "≥" }),
      row({ id: "v-10", verificationStatus: "verified", sortOrder: 10, minValue: 400 }),
    ]);
    expect(picked).toEqual({
      comparison: "≤",
      minValue: 400,
      maxValue: undefined,
      valueType: "number",
    });
    const firstOfVerified = pickTechReqRef([
      row({ id: "v-1", sortOrder: 1, minValue: 1 }),
      row({ id: "v-10", sortOrder: 10, minValue: 2 }),
    ]);
    expect(firstOfVerified).toEqual({
      comparison: "≤",
      minValue: 1,
      maxValue: undefined,
      valueType: "number",
    });
  });

  it("带 techReq 行时请求携带判定参照子集", () => {
    const req = buildCalcEvaluateRequest({
      formula: "Rm/(π*d)",
      paramResultValue: paramResultValueOf({ Rm: 500, d: 18 }),
      techReq: row({ id: "v-1", minValue: 400, maxValue: 500 }),
    });
    expect(req.techReq).toEqual({
      comparison: "≤",
      minValue: 400,
      maxValue: 500,
      valueType: "number",
    });
  });
});
