import { describe, it, expect } from "vitest";
import { runAlgorithm } from "@/features/data-entry/models/algorithms";

/**
 * 2026-11-10 人裁第二波：断后伸长率 / 最大力总伸长率 / 强屈比 / 超强比 四界面
 * 改结构化表格（原始标距/断后标距 录入 → 逐行计算；比值跨记录联立）。
 * 算法层契约：
 *  - elongation：标距口径（gaugeLengths/fractureLengths）优先，手输百分比回退
 *  - agt（variant）：同标距口径，最大力总伸长率
 *  - super_ratio（variant）：仅 屈服实测/标准屈服，不吃抗拉
 */

const baseCtx = {
  values: {} as Record<string, unknown>,
  params: {} as Record<string, unknown>,
  specimenCount: 2,
  techReq: undefined,
  techReqId: "",
  techReqLabel: "",
  crossRecord: undefined,
};

describe("elongation 标距口径", () => {
  it("gaugeLengths+fractureLengths → 逐行 (Lu-L0)/L0×100（round 0.5）", () => {
    const out = runAlgorithm(
      {
        field: "strengths",
        algorithm: "elongation",
        from: ["gaugeLengths", "fractureLengths"],
        label: "断后伸长率 (%)",
      },
      {
        ...baseCtx,
        values: { gaugeLengths: [100, 100], fractureLengths: [110, 115] },
      },
    );
    const strengths = out.data["strengths"] as number[];
    expect(strengths).toEqual([10, 15]);
    expect(out.data["mean"]).toBe(12.5);
    expect(out.display).toBe("12.5");
  });

  it("无标距输入 → 回退手输 elongations 百分比（旧卡兼容）", () => {
    const out = runAlgorithm(
      {
        field: "strengths",
        algorithm: "elongation",
        from: ["elongations"],
        label: "断后伸长率 (%)",
      },
      { ...baseCtx, values: { elongations: [8.5, 9] } },
    );
    expect(out.data["strengths"]).toEqual([8.5, 9]);
  });

  it("某行标距 ≤0 → 该行 0，有效行照算", () => {
    const out = runAlgorithm(
      {
        field: "strengths",
        algorithm: "elongation",
        from: ["gaugeLengths", "fractureLengths"],
        label: "断后伸长率 (%)",
      },
      { ...baseCtx, values: { gaugeLengths: [100, 0], fractureLengths: [110, 0] } },
    );
    expect(out.data["strengths"]).toEqual([10, 0]);
  });
});

describe("agt 最大力总伸长率（variant 派发）", () => {
  it("agt → 同标距口径逐行计算", () => {
    const out = runAlgorithm(
      {
        field: "strengths",
        algorithm: "elongation",
        variant: "agt",
        from: ["gaugeLengths", "fractureLengths"],
        label: "最大力总伸长率 (%)",
      },
      { ...baseCtx, values: { gaugeLengths: [100, 100], fractureLengths: [109, 112] } },
    );
    expect(out.data["strengths"]).toEqual([9, 12]);
    expect(out.data["mean"]).toBe(10.5);
  });
});

describe("super_ratio 超强比（仅 实测屈服/标准屈服）", () => {
  const cr = {
    tensileStrengths: [540, 550],
    yieldStrengths: [420, 430],
    specStandardYield: 400,
  };
  it("即使抗拉存在也只算 屈服/spec（不吃 tensile）", () => {
    const out = runAlgorithm(
      {
        field: "strengths",
        algorithm: "auto_calc_ratio",
        variant: "super_ratio",
        from: [],
        label: "超强比",
      },
      { ...baseCtx, crossRecord: cr },
    );
    expect(out.data["superRatios"]).toEqual([1.05, 1.08]);
    expect(out.data["mean"]).toBe(1.07);
  });

  it("缺 spec → 全 0 不炸", () => {
    const out = runAlgorithm(
      {
        field: "strengths",
        algorithm: "auto_calc_ratio",
        variant: "super_ratio",
        from: [],
        label: "超强比",
      },
      { ...baseCtx, crossRecord: { tensileStrengths: [540], yieldStrengths: [420] } },
    );
    expect(out.data["superRatios"]).toEqual([0]);
  });
});

describe("yield_ratio 强屈比（既有 auto，回归锁定）", () => {
  it("抗拉/屈服逐行比值 round 0.01", () => {
    const out = runAlgorithm(
      {
        field: "strengths",
        algorithm: "auto_calc_ratio",
        variant: "yield_ratio",
        from: [],
        label: "强屈比",
      },
      {
        ...baseCtx,
        crossRecord: {
          tensileStrengths: [540, 550],
          yieldStrengths: [420, 430],
          specStandardYield: 400,
        },
      },
    );
    expect(out.data["strengths"]).toEqual([1.29, 1.28]);
  });
});
