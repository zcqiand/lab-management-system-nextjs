// calc 请求组装器（POST /api/calc/evaluate 备料面，R3 spec G3 → 2026-11-24 查找式改形）。
//
// contexts 形状与 rules 引擎语义对齐（Record<string, number>[]）：
//   标量 formula → 单 context（undefined 键剔除 = rules extToContext 只收有限数）；
//   比值 formula（种子键面 Rm/ReH/ReH_spec）→ CrossRecordInput 数组逐组展开，
//   一组一 context（每组 = 一个试件组）；非有限值所在组剔除。
// 查找式 wire：请求体 = {parameterCode, judgmentStandardCode, testingStandardCode?,
// contexts, sample?}——formula/techReq/resultNonNegative 三键退役（服务端按行读）。
// 2026-11-25 人裁双标准解耦：judgmentStandardCode（判定依据，tech_req 选行键）必带；
// testingStandardCode（检测依据，calc_methods 选行键）可空——缺省 ⇒ 键省略，
// 服务端按参数兜底选行（obj 升序首个）；sample 四键全空 ⇒ 键省略（请求 JSON 稳定）。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { describe, expect, it } from "vitest";

import { buildCalcEvaluateRequest } from "@/features/data-entry/models/calc-request";

const paramResultValueOf = (map: Record<string, number>) => (code: string) => map[code];

describe("calc 请求组装器（查找式 wire，2026-11-24）", () => {
  it("标量 formula 组单 context，undefined 键剔除（rules extToContext 语义）", () => {
    const req = buildCalcEvaluateRequest({
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB/T 176-2025",
      formula: "Rm/(π*d)",
      paramResultValue: paramResultValueOf({ Rm: 500, d: 18, 缺: undefined as never }),
    });
    expect(req.parameterCode).toBe("IP-0568");
    expect(req.judgmentStandardCode).toBe("GB 175-2023");
    expect(req.testingStandardCode).toBe("GB/T 176-2025");
    expect(req.contexts).toEqual([{ Rm: 500, d: 18 }]);
    expect("formula" in req).toBe(false);
    expect("techReq" in req).toBe(false);
    expect("resultNonNegative" in req).toBe(false);
    expect("sample" in req).toBe(false);
  });

  it("双标准解耦（2026-11-25 人裁）：检测依据缺省 → 请求体不带该键，判定依据必带", () => {
    const req = buildCalcEvaluateRequest({
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      formula: "1.773 * 5.00 * (V44 - V43) / (m50 * 1000) * 100",
      paramResultValue: paramResultValueOf({ V44: 11, V43: 10, m50: 0.5 }),
    });
    expect(req.judgmentStandardCode).toBe("GB 175-2023");
    expect(
      "testingStandardCode" in req,
      "检测依据可空——缺省键省略，服务端按参数兜底选 calc_methods 行",
    ).toBe(false);
  });

  it("强屈比 formula 按组展开：tensile/yield 逐位配对成三组 context", () => {
    const req = buildCalcEvaluateRequest({
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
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
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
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
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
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
      parameterCode: "IP-0087",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
      formula: "IP-0087",
      extBag: { "IP-0087": 20 },
      paramResultValue: paramResultValueOf({ "IP-0087": 25 }),
    });
    expect(req.contexts).toEqual([{ "IP-0087": 25 }]);
  });

  it("sample 四键有值 → 原样进请求体（specification→spec 映射在页面装配层）", () => {
    const req = buildCalcEvaluateRequest({
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
      formula: "Rm/(π*d)",
      paramResultValue: paramResultValueOf({ Rm: 500, d: 18 }),
      sample: { brand: "B1", grade: "G1", spec: "S1", model: "M1" },
    });
    expect(req.sample).toEqual({ brand: "B1", grade: "G1", spec: "S1", model: "M1" });
  });

  it("sample 四键全空/缺省 → 请求体无 sample 键（JSON 稳定，去重键不抖）", () => {
    const req = buildCalcEvaluateRequest({
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
      formula: "Rm/(π*d)",
      paramResultValue: paramResultValueOf({ Rm: 500, d: 18 }),
      sample: { brand: "", grade: undefined, spec: "", model: undefined },
    });
    expect("sample" in req).toBe(false);
    const req2 = buildCalcEvaluateRequest({
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
      formula: "Rm/(π*d)",
      paramResultValue: paramResultValueOf({ Rm: 500, d: 18 }),
    });
    expect("sample" in req2).toBe(false);
  });

  it("sample 部分键有值 → 只带非空键（空串/undefined 剔除）", () => {
    const req = buildCalcEvaluateRequest({
      parameterCode: "IP-0568",
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB 175-2023",
      formula: "Rm/(π*d)",
      paramResultValue: paramResultValueOf({ Rm: 500, d: 18 }),
      sample: { brand: "B1", grade: undefined, spec: "", model: "M1" },
    });
    expect(req.sample).toEqual({ brand: "B1", model: "M1" });
  });
});
