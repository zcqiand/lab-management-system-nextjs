// 批 P2 Task 3：batch-plan manifest 校验 + dry-run 渲染钉。
// validateBatchPlan 收集**全部**错误（禁提前 return 短路）；renderDryRun
// 纯字符串拼接零执行（Phase 3 runner 消费同一 schema，本批只铺轨）。
import { describe, expect, it } from "vitest";
import {
  renderDryRun,
  validateBatchPlan,
  type BatchPlan,
} from "@/lib/standard-gen/batch-plan";

const good: BatchPlan = {
  batch: "批P3-demo",
  domain: "ce",
  standards: ["GB 175-2023"],
  steps: [
    {
      step: "2",
      name: "tech-req dry-run",
      cmd: "npm run tech-req:import -- candidates.json --domain ce",
      expect: "acceptedNew=N 且零拒收",
    },
    {
      step: "6",
      name: "seed:db",
      cmd: "npm run seed:db",
      expect: "OK 行数与种子行数一致",
    },
  ],
};

describe("validateBatchPlan", () => {
  it("合法最小 plan → 错误空", () => {
    expect(validateBatchPlan(good)).toEqual([]);
  });
  it("batch 缺失/空串 → 错误含字段名", () => {
    const errs = validateBatchPlan({ ...good, batch: "" });
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.some((e) => e.includes("batch"))).toBe(true);
  });
  it("domain 空串 → 错误含字段名", () => {
    const errs = validateBatchPlan({ ...good, domain: "" });
    expect(errs.some((e) => e.includes("domain"))).toBe(true);
  });
  it("standards 空数组 → 错误含字段名", () => {
    const errs = validateBatchPlan({ ...good, standards: [] });
    expect(errs.some((e) => e.includes("standards"))).toBe(true);
  });
  it("steps 空 → 错误含字段名", () => {
    const errs = validateBatchPlan({ ...good, steps: [] });
    expect(errs.some((e) => e.includes("steps"))).toBe(true);
  });
  it("step 缺 cmd 与 expect → 两错都收（一次全收不短路）", () => {
    const errs = validateBatchPlan({
      ...good,
      steps: [{ step: "2", name: "x", cmd: "", expect: "" }],
    });
    expect(errs.some((e) => e.includes("cmd"))).toBe(true);
    expect(errs.some((e) => e.includes("expect"))).toBe(true);
    expect(errs.length).toBeGreaterThanOrEqual(2);
  });
});

describe("renderDryRun", () => {
  it("首行声明不执行；逐 step 三行；尾行 steps 总数", () => {
    const out = renderDryRun(good);
    const lines = out.split("\n");
    expect(lines[0]).toBe("batch-plan dry-run（不执行）");
    expect(out).toContain("Step 2 tech-req dry-run");
    expect(out).toContain("cmd: npm run tech-req:import -- candidates.json --domain ce");
    expect(out).toContain("expect: acceptedNew=N 且零拒收");
    expect(out).toContain("共 2 steps");
  });
});
