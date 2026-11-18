import { describe, expect, it } from "vitest";
import {
  mergeAppendOnly,
  runCalcMethodPipeline,
  type CalcMethodCandidate,
  type CalcMethodSeedRow,
} from "@/lib/standard-gen/calc-method-pipeline";

// 批C Task 5：append-only 编排。fixture max sort_order=30（现行种子 max=22，
// 测试值独立构造验证 max+10 语义）。
const NOW = "2026-11-12T10:00:00+08:00";

const row = (over: Partial<CalcMethodSeedRow> = {}): CalcMethodSeedRow => ({
  inspection_object_code: "OBJ-SP01-P2",
  inspection_parameter_code: "IP-0559",
  testing_standard_code: "GB/T 228.1-2021",
  report_name_code: null,
  algorithm_type: "auto_calc_ratio",
  formula: "ROUND_HALF_EVEN(Rm / ReH, 2)",
  conditions: null,
  rounding_rule: "GB/T 8170 修约到 0.01（五成双）",
  remark: "强屈比",
  sort_order: 10,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...over,
});

const cand = (r: CalcMethodSeedRow): CalcMethodCandidate => ({
  row: r,
  confidence: "HIGH",
  evidence: "锚",
});

const keyOf = (r: CalcMethodSeedRow) =>
  `${r.inspection_parameter_code}|${r.testing_standard_code}`;

// Ruling（ledger Task 5）：mergeAppendOnly 泛型 T 无 sort_order（P3 interfaces 行
// 7 键无此列）——max+10 与时间戳都在 stamp 闭包内落，merge 只做键集 skip/append。
const stampCalc = (maxBase: number) => (r: CalcMethodSeedRow, now: string) => ({
  ...r,
  sort_order: maxBase + 10,
  created_at: now,
  updated_at: now,
});

describe("mergeAppendOnly（批C Task 5）", () => {
  it("⑥ 同键已存在 → skip 且原行逐键不动（含 remark/sort_order）", () => {
    const existing = row({
      inspection_parameter_code: "IP-9999",
      sort_order: 30,
      remark: "原备注",
    });
    const incoming = row({
      inspection_parameter_code: "IP-9999",
      sort_order: 0,
      remark: "生成备注",
    });
    const result = mergeAppendOnly(
      [incoming],
      [row({ sort_order: 10 }), existing],
      keyOf,
      NOW,
      stampCalc(30),
    );
    expect(result.acceptedNew).toBe(0);
    expect(result.skippedExisting).toBe(1);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[1]).toEqual(existing); // 逐键不动
  });

  it("⑥b 新键 → sort_order=max+10（30→40）、时间戳=now", () => {
    const fresh = row({ inspection_parameter_code: "IP-0700", sort_order: 0 });
    const result = mergeAppendOnly(
      [fresh],
      [row({ inspection_parameter_code: "IP-9999", sort_order: 30 })],
      keyOf,
      NOW,
      stampCalc(30),
    );
    expect(result.acceptedNew).toBe(1);
    expect(result.rows).toHaveLength(2);
    const appended = result.rows[1];
    if (!appended) throw new Error("append 行缺失");
    expect(appended.sort_order).toBe(40);
    expect(appended.created_at).toBe(NOW);
    expect(appended.updated_at).toBe(NOW);
  });
});

describe("runCalcMethodPipeline · 端到端（批C Task 5）", () => {
  it("⑦ 1 新键 HIGH + 1 同键已存在 → report 逐字段", () => {
    const currentRows = [row({ inspection_parameter_code: "IP-0559", sort_order: 22 })];
    const candidates = [
      cand(row({ inspection_parameter_code: "IP-0700", sort_order: 0 })),
      cand(row({ inspection_parameter_code: "IP-0559", sort_order: 0 })),
    ];
    const result = runCalcMethodPipeline(candidates, currentRows, NOW, {
      allowedFormulaKeys: ["Rm", "ReH", "ReH_spec", "Fm", "d"],
    });
    expect(result.rows).toHaveLength(2); // current 1 + 新键 append 1（同键 skip 不增行）
    expect(result.report.acceptedNew).toBe(1);
    expect(result.report.skippedExisting).toBe(1);
    expect(result.report.medCount).toBe(0);
    expect(result.report.rejected).toHaveLength(0);
    const appended = result.rows[1];
    if (!appended) throw new Error("append 行缺失");
    expect(appended.inspection_parameter_code).toBe("IP-0700");
    expect(appended.sort_order).toBe(32); // max 22 + 10
    expect(appended.created_at).toBe(NOW);
  });

  // 批M（2026-11-18）：calcMethodKey 两键（param|std）实现漂移修正——DB PK=
  // (obj,param,std) 三键（schema.ts V018 批H 注记），runbook 亦载三键；两键把
  // 同参同标不同对象（批M P8+SP07-P13 首撞）误判 skip。判重对齐 DB PK 三键。
  it("⑧ 三键判重：同 param|std 不同 object 两候选 → 双双 append", () => {
    const candidates = [
      cand(
        row({
          inspection_object_code: "OBJ-SP01-P8",
          inspection_parameter_code: "IP-0055",
          testing_standard_code: "JGJ/T 70-2009",
          algorithm_type: "manual",
          formula: null,
        }),
      ),
      cand(
        row({
          inspection_object_code: "OBJ-SP07-P13",
          inspection_parameter_code: "IP-0055",
          testing_standard_code: "JGJ/T 70-2009",
          algorithm_type: "manual",
          formula: null,
        }),
      ),
    ];
    const result = runCalcMethodPipeline(candidates, [], NOW, {
      allowedFormulaKeys: [],
    });
    expect(result.rows).toHaveLength(2);
    expect(result.report.acceptedNew).toBe(2);
    expect(result.report.skippedExisting).toBe(0);
    expect(result.report.rejected).toHaveLength(0);
  });

  it("⑧b 同 object|param|std 批内重复 → 首行 append 次行 skip（append-only 不回退）", () => {
    const dup = () =>
      cand(
        row({
          inspection_object_code: "OBJ-SP01-P8",
          inspection_parameter_code: "IP-0223",
          testing_standard_code: "JGJ/T 70-2009",
          algorithm_type: "manual",
          formula: null,
        }),
      );
    const result = runCalcMethodPipeline([dup(), dup()], [], NOW, {
      allowedFormulaKeys: [],
    });
    expect(result.rows).toHaveLength(1);
    expect(result.report.acceptedNew).toBe(1);
    expect(result.report.skippedExisting).toBe(1);
  });
});
