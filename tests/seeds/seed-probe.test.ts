// 批 P1-B（产线优化批 1）：通用 seeds↔DB 逐字段探针纯函数。
// 归一语义六钉（spec Review Focus 2：R15 指纹——探针逐字段断言方向/单位，
// 不止行数）：DB numeric 串判等 / "0"≠null / 缺行两向 / remark 严格 /
// 只比种子键集 / 键拼序与输出排序。
import { describe, expect, it } from "vitest";
import { probeTable, assertStdSurface } from "@/lib/standard-gen/seed-probe";

const KEYS = ["obj", "param", "std"];

describe("probeTable 对象列深比（jsonb 假阴性洞）", () => {
  it("config {a:1} vs {a:2} → FIELD_MISMATCH（String() 化 '[object Object]' 恒等曾不可见）", () => {
    const diffs = probeTable(
      [{ code: "C1", config: { a: 1, nest: { x: [1, 2] } } }],
      [{ code: "C1", config: { a: 2, nest: { x: [1, 2] } } }],
      ["code"],
    );
    expect(diffs).toEqual([
      {
        key: "C1",
        field: "config",
        kind: "FIELD_MISMATCH",
        seed: { a: 1, nest: { x: [1, 2] } },
        db: { a: 2, nest: { x: [1, 2] } },
      },
    ]);
  });
  it("深等（键序异形）→ 零 diff", () => {
    const diffs = probeTable(
      [{ code: "C1", config: { b: 2, a: 1 } }],
      [{ code: "C1", config: { a: 1, b: 2 } }],
      ["code"],
    );
    expect(diffs).toEqual([]);
  });
});

describe("probeTable 重复键护栏（静默折叠曾使缺行漂移不可见）", () => {
  it("键在任一侧 >1 行 → 单条 DUPLICATE_KEY（双侧计数），该键不再逐字段配对", () => {
    const diffs = probeTable(
      [
        { obj: "O1", param: "P1", std: "S1", min_value: 30 },
        { obj: "O1", param: "P1", std: "S1", min_value: 35 },
      ],
      [{ obj: "O1", param: "P1", std: "S1", min_value: 30 }],
      KEYS,
    );
    expect(diffs).toEqual([
      { key: "O1|P1|S1", field: null, kind: "DUPLICATE_KEY", seed: 2, db: 1 },
    ]);
  });
  it("DB 侧重复同样报 DUPLICATE_KEY，不误报/漏报 MISSING", () => {
    const diffs = probeTable(
      [{ obj: "O1", param: "P1", std: "S1" }],
      [
        { obj: "O1", param: "P1", std: "S1" },
        { obj: "O1", param: "P1", std: "S1" },
      ],
      KEYS,
    );
    expect(diffs).toEqual([
      { key: "O1|P1|S1", field: null, kind: "DUPLICATE_KEY", seed: 1, db: 2 },
    ]);
  });
});

describe("probeTable 逐字段比对归一语义", () => {
  it("DB numeric 字符串 '30.0' vs 种子 30 判等（零 diff）", () => {
    const diffs = probeTable(
      [{ obj: "O1", param: "P1", std: "S1", min_value: 30 }],
      [{ obj: "O1", param: "P1", std: "S1", min_value: "30.0" }],
      KEYS,
    );
    expect(diffs).toEqual([]);
  });
  it("'0' vs null 判不等；null vs 缺列判等", () => {
    const diffs = probeTable(
      [
        { obj: "O1", param: "P1", std: "S1", max_value: "0" },
        { obj: "O2", param: "P2", std: "S1", max_value: null },
      ],
      [
        { obj: "O1", param: "P1", std: "S1", max_value: null },
        { obj: "O2", param: "P2", std: "S1" },
      ],
      KEYS,
    );
    expect(diffs).toEqual([
      {
        key: "O1|P1|S1",
        field: "max_value",
        kind: "FIELD_MISMATCH",
        seed: "0",
        db: null,
      },
    ]);
  });
  it("DB 有种子无 → MISSING_IN_SEED；种子有 DB 无 → MISSING_IN_DB", () => {
    const diffs = probeTable(
      [{ obj: "O1", param: "P1", std: "S1" }],
      [
        { obj: "O1", param: "P1", std: "S1" },
        { obj: "O9", param: "P9", std: "S1" },
      ],
      KEYS,
    );
    expect(diffs).toEqual([
      {
        key: "O9|P9|S1",
        field: null,
        kind: "MISSING_IN_SEED",
        seed: null,
        db: null,
      },
    ]);
  });
  it("remark 字符串严格相等（守卫哨兵漂移可探）", () => {
    const diffs = probeTable(
      [{ obj: "O1", param: "P1", std: "S1", remark: "a GUARD" }],
      [{ obj: "O1", param: "P1", std: "S1", remark: "a" }],
      KEYS,
    );
    expect(diffs[0]).toMatchObject({ field: "remark", kind: "FIELD_MISMATCH" });
  });
  it("字段比对范围 = 种子行键集——DB 侧多余列（tenant 等）不参与", () => {
    const diffs = probeTable(
      [{ obj: "O1", param: "P1", std: "S1" }],
      [
        {
          obj: "O1",
          param: "P1",
          std: "S1",
          saas_tenant_id: "t1",
          created_at: "...",
        },
      ],
      KEYS,
    );
    expect(diffs).toEqual([]);
  });
  it("时间戳归一：DB Date 对象 vs 种子 ISO 串判等；'Z' 与 '.000Z' 同刻判等", () => {
    const diffs = probeTable(
      [
        { obj: "O1", param: "P1", std: "S1", created_at: "2026-11-13T16:17:02.045Z" },
        { obj: "O2", param: "P2", std: "S1", updated_at: "2026-11-25T00:00:00Z" },
      ],
      [
        {
          obj: "O1",
          param: "P1",
          std: "S1",
          created_at: new Date("2026-11-13T16:17:02.045Z"),
        },
        {
          obj: "O2",
          param: "P2",
          std: "S1",
          updated_at: new Date("2026-11-25T00:00:00.000Z"),
        },
      ],
      KEYS,
    );
    expect(diffs).toEqual([]);
  });
  it("键拼序 = keyFields 顺序（| 连接），diff 按 key 再 field 排序输出", () => {
    const diffs = probeTable(
      [
        { obj: "O2", param: "P1", std: "S1", v: 2 },
        { obj: "O1", param: "P1", std: "S1", v: 1 },
      ],
      [{ obj: "O1", param: "P1", std: "S1", v: 9 }],
      KEYS,
    );
    expect(diffs.map((d) => d.key)).toEqual(["O1|P1|S1", "O2|P1|S1"]);
  });
});

// 批R20 Task 2：probe:seeds --std 双零假绿门（挂账转正，用户 2026-11-26 人裁）。
describe("assertStdSurface 双零假绿门（批R20 工具修）", () => {
  it("双零 throw，消息含 std 与 双零假绿 防护语", () => {
    expect(() => assertStdSurface(0, 0, "不存在的码")).toThrowError(
      /双零假绿[\s\S]*不存在的码/, // 消息序：防护语前缀 + std 逐字回显
    );
  });
  it("seed=0 / db=3 不 throw（真 diff 交给 probeTable）", () => {
    expect(() => assertStdSurface(0, 3, "S1")).not.toThrow();
  });
  it("seed=5 / db=0 不 throw", () => {
    expect(() => assertStdSurface(5, 0, "S1")).not.toThrow();
  });
});
