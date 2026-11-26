// 批R20 Task 3:queue schema + validateQueue(先红后绿)。
// 账 7 Phase 3(E runner)铺轨——校验纪律照 batch-plan(收集全部错误一次返回)。
import { describe, expect, it } from "vitest";
import { validateQueue } from "../../src/lib/standard-gen/queue-runner";

function minQueue(): unknown {
  return {
    batch: "r20-smoke",
    items: [
      {
        std: "GB/T 2653-2026",
        domain: "brick",
        candidates: [{ tool: "tech-req", candidatesPath: "_work/c.json" }],
      },
    ],
  };
}

describe("validateQueue(批R20 Task 3)", () => {
  it("合法最小 queue -> 零错误", () => {
    expect(validateQueue(minQueue())).toEqual([]);
  });

  it("batch 非空串必传", () => {
    const q = minQueue() as Record<string, unknown>;
    q.batch = "";
    const errs = validateQueue(q);
    expect(errs.length).toBeGreaterThanOrEqual(1);
    expect(errs.every((e) => e.startsWith("queue:"))).toBe(true);
  });

  it("items 非空数组", () => {
    const q = minQueue() as Record<string, unknown>;
    q.items = [];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("items"))).toBe(true);
  });

  it("item std/domain 非空串", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0].std = "";
    (q.items as Record<string, unknown>[])[0].domain = "";
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("std"))).toBe(true);
    expect(errs.some((e) => e.includes("domain"))).toBe(true);
  });

  it("candidates 非空数组", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0].candidates = [];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("candidates"))).toBe(true);
  });

  it("tool 三值枚举,未知 tool 报错", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0].candidates = [
      { tool: "specimen-config", candidatesPath: "_work/c.json" },
    ];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("tool"))).toBe(true);
  });

  it("calc-method 缺 regressionPath 报阻", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0].candidates = [
      { tool: "calc-method", candidatesPath: "_work/c.json" },
    ];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("regressionPath"))).toBe(true);
  });

  it("tech-req 带 regressionPath 冗余报错(防呆)", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0].candidates = [
      {
        tool: "tech-req",
        candidatesPath: "_work/c.json",
        regressionPath: "_work/r.json",
      },
    ];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("regressionPath"))).toBe(true);
  });

  it("多错误收集一次返回(>=2 条)", () => {
    const errs = validateQueue({ batch: "", items: [] });
    expect(errs.length).toBeGreaterThanOrEqual(2);
  });
});
