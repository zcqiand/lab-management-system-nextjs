// 批F3 Task3 红测：formula 求值源双源合并纯函数。
// 键二分语义：ident ∈ 卡输入列 field → 卡内值优先（dirty 面）→ 跨参数记录兜底；
// 否则 IP 形 → 跨参数记录；都缺 → undefined（禁兜 0，警告面由算法层出）。
import { describe, expect, it } from "vitest";
import { buildFormulaCrossValues } from "@/features/data-entry/models/formula-sources";

type Col = { field: string; label?: string; mode: string };

const cardConfig = (fields: string[]) => ({
  fields: [
    {
      type: "table",
      columns: [
        ...fields.map((f) => ({ field: f, label: f, mode: "input" as const })),
        { field: "total", label: "检测结果", mode: "computed" as const },
      ],
    },
  ],
});

describe("buildFormulaCrossValues 双源合并", () => {
  it("字段键 ∈ 卡输入列 → 取卡内 dirty 值（Number 化，空串→undefined）", () => {
    const cfg = cardConfig(["V44", "V43", "m50"]);
    const out = buildFormulaCrossValues({
      paramCode: "IP-0004",
      formula: "1.773 * 5.00 * (V44 - V43) / (m50 * 1000) * 100",
      cardConfig: cfg,
      dirtyInputs: { totalTable: { V44: [11], V43: ["10"], m50: ["0.5"] } },
      record: undefined,
      paramResultValue: () => undefined,
    });
    expect(out).toEqual({ V44: 11, V43: 10, m50: 0.5 });
  });
  it("混键串：字段键取卡内，IP-0622 取跨参数记录（paramResultValue 回调）", () => {
    const cfg = cardConfig(["T_Al2O3", "V24", "V25", "V024", "V025", "m17"]);
    const out = buildFormulaCrossValues({
      paramCode: "IP-0623",
      formula: "T_Al2O3 * ((V24 + V25) - (V024 + V025)) * 10 / (m17 * 1000) * 100 - 0.639 * IP-0622",
      cardConfig: cfg,
      dirtyInputs: { totalTable: { T_Al2O3: ["1.2"], V24: [5] } },
      record: undefined,
      paramResultValue: (code: string) =>
        code === "IP-0622" ? 2 : undefined,
    });
    expect(out).toEqual({
      T_Al2O3: 1.2,
      V24: 5,
      V25: undefined,
      V024: undefined,
      V025: undefined,
      m17: undefined,
      "IP-0622": 2,
    });
  });
  it("单字母键 m：dirty bag 形 totalTable.m 正常取值", () => {
    const out = buildFormulaCrossValues({
      paramCode: "IP-0218",
      formula: "(m - m1) / m * 100",
      cardConfig: cardConfig(["m", "m1"]),
      dirtyInputs: { totalTable: { m: [1], m1: ["0.965"] } },
      record: undefined,
      paramResultValue: () => undefined,
    });
    expect(out).toEqual({ m: 1, m1: 0.965 });
  });
  it("卡内空值 + 跨参数记录有值 → 记录兜底；两者都缺 → undefined（禁兜 0）", () => {
    const out = buildFormulaCrossValues({
      paramCode: "IP-0004",
      formula: "1.773 * 5.00 * (V44 - V43) / (m50 * 1000) * 100",
      cardConfig: cardConfig(["V44", "V43", "m50"]),
      dirtyInputs: { totalTable: { V44: [""] } },
      record: undefined,
      paramResultValue: (code: string) =>
        code === "IP-0006" ? undefined : (code === "V43" ? 10 : undefined),
    });
    expect(out).toEqual({ V44: undefined, V43: 10, m50: undefined });
  });
  it("无卡 config（回退场景）→ 全部走 paramResultValue", () => {
    const out = buildFormulaCrossValues({
      paramCode: "IP-0007",
      formula: "IP-0627 + 0.658 * IP-0626",
      cardConfig: undefined,
      dirtyInputs: { totalTable: {} },
      record: undefined,
      paramResultValue: (code: string) => (code === "IP-0627" ? 0.52 : 1.3),
    });
    expect(out).toEqual({ "IP-0627": 0.52, "IP-0626": 1.3 });
  });
});
