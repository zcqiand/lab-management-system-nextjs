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
    (q.items as Record<string, unknown>[])[0]!.std = "";
    (q.items as Record<string, unknown>[])[0]!.domain = "";
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("std"))).toBe(true);
    expect(errs.some((e) => e.includes("domain"))).toBe(true);
  });

  it("candidates 非空数组", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0]!.candidates = [];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("candidates"))).toBe(true);
  });

  it("tool 三值枚举,未知 tool 报错", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0]!.candidates = [
      { tool: "specimen-config", candidatesPath: "_work/c.json" },
    ];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("tool"))).toBe(true);
  });

  it("calc-method 缺 regressionPath 报阻", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0]!.candidates = [
      { tool: "calc-method", candidatesPath: "_work/c.json" },
    ];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("regressionPath"))).toBe(true);
  });

  it("tech-req 带 regressionPath 冗余报错(防呆)", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0]!.candidates = [
      {
        tool: "tech-req",
        candidatesPath: "_work/c.json",
        regressionPath: "_work/r.json",
      },
    ];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("regressionPath"))).toBe(true);
  });

  it("同 item 内重复 tool candidate 报错(终审 minor#7:防同工具双跑)", () => {
    const q = minQueue() as Record<string, unknown>;
    (q.items as Record<string, unknown>[])[0]!.candidates = [
      { tool: "tech-req", candidatesPath: "_work/a.json" },
      { tool: "tech-req", candidatesPath: "_work/b.json" },
    ];
    const errs = validateQueue(q);
    expect(errs.some((e) => e.includes("重复 tool"))).toBe(true);
  });

  it("多错误收集一次返回(>=2 条)", () => {
    const errs = validateQueue({ batch: "", items: [] });
    expect(errs.length).toBeGreaterThanOrEqual(2);
  });
});

// 批R20 Task 4:停点决策纯函数 decideItem。
// 判据(任一命中即停,理由逐条):rejectedCount>0 / medCount>0 /
// supersededCodes.length>0 / retiredCount>0(保守停)。reason 格式
// <tool>: <判据>=<值>(停点语义);空 summaries 防御性 proceed。
import { decideItem } from "../../src/lib/standard-gen/queue-runner";
import type { ImportSummary } from "../../src/lib/standard-gen/import-summary";

function summary(over: Partial<ImportSummary>): ImportSummary {
  return {
    tool: "tech-req",
    acceptedNew: 0,
    skippedExisting: 0,
    medCount: 0,
    rejectedCount: 0,
    retiredCount: 0,
    supersededCodes: [],
    ...over,
  } as ImportSummary;
}

describe("decideItem(批R20 Task 4)", () => {
  it("全零 summaries -> proceed", () => {
    expect(decideItem([summary({})])).toEqual({ proceed: true });
  });

  it("空 summaries -> proceed(防御)", () => {
    expect(decideItem([])).toEqual({ proceed: true });
  });

  it("rejectedCount>0 -> stop 且 reason 含 tool 名", () => {
    const d = decideItem([summary({ tool: "tech-req", rejectedCount: 3 })]);
    expect(d.proceed).toBe(false);
    if (!d.proceed) {
      expect(d.stopReasons.length).toBe(1);
      expect(d.stopReasons[0]).toContain("tech-req");
      expect(d.stopReasons[0]).toContain("rejectedCount=3");
    }
  });

  it("medCount>0 -> stop", () => {
    const d = decideItem([summary({ tool: "calc-method", medCount: 1 })]);
    expect(d.proceed).toBe(false);
    if (!d.proceed) expect(d.stopReasons[0]).toContain("medCount=1");
  });

  it("supersededCodes 非空 -> stop(真实换版=人裁②)", () => {
    const d = decideItem([
      summary({ tool: "interface-config", supersededCodes: ["ABC-001"] }),
    ]);
    expect(d.proceed).toBe(false);
    if (!d.proceed) expect(d.stopReasons[0]).toContain("supersededCodes");
  });

  it("retiredCount>0 -> stop(退役翻转保守停)", () => {
    const d = decideItem([summary({ retiredCount: 2 })]);
    expect(d.proceed).toBe(false);
    if (!d.proceed) expect(d.stopReasons[0]).toContain("retiredCount=2");
  });

  it("多判据叠加 -> 多条 reason 逐条列出", () => {
    const d = decideItem([
      summary({ tool: "tech-req", rejectedCount: 1, medCount: 2 }),
      summary({
        tool: "calc-method",
        medCount: 1,
        supersededCodes: ["X-1"],
      }),
    ]);
    expect(d.proceed).toBe(false);
    if (!d.proceed) expect(d.stopReasons.length).toBe(4);
  });
});
