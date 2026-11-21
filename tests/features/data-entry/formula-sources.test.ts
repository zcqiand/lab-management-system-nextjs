// 批F3 Task3 红测（r75 修正版）：formula 求值源双源合并纯函数。
// 键二分语义：ident ∈ 卡输入列 field → 卡内值优先（ext 平袋 / renderer 击键面）
// → 跨参数记录兜底；否则 IP 形 → 跨参数记录；都缺 → undefined（禁兜 0）。
// 实况接线：卡内 dirty 值在 renderer 本地 values，页面只见 onChange 回传的
// ext 平袋（dataBufs[k]）——不存在 totalTable 嵌套袋（首版假设错误，本版翻正）。
import { describe, expect, it } from "vitest";
import {
  buildFormulaCrossValues,
  mergeFormulaCrossValues,
} from "@/features/data-entry/models/formula-sources";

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

const CHLORIDE = "1.773 * 5.00 * (V44 - V43) / (m50 * 1000) * 100";

describe("buildFormulaCrossValues 双源合并（ext 平袋）", () => {
  it("字段键 ∈ 卡输入列 → 取 extBag totalTable 袋行首值（Number 化，空串→undefined）", () => {
    const out = buildFormulaCrossValues({
      formula: CHLORIDE,
      cardConfig: cardConfig(["V44", "V43", "m50"]),
      extBag: {
        totalTable: { V44: [11], V43: ["10"], m50: ["0.5"], total: [1.773] },
      },
      paramResultValue: () => undefined,
    });
    expect(out).toEqual({ V44: 11, V43: 10, m50: 0.5 });
  });
  it("extBag 直接键（无 table 袋）也可取（形状兼容面）", () => {
    const out = buildFormulaCrossValues({
      formula: CHLORIDE,
      cardConfig: cardConfig(["V44", "V43", "m50"]),
      extBag: { V44: 11, V43: "10", m50: "0.5" },
      paramResultValue: () => undefined,
    });
    expect(out).toEqual({ V44: 11, V43: 10, m50: 0.5 });
  });
  it("混键串：字段键取 extBag，IP-0622 取跨参数记录（paramResultValue 回调）", () => {
    const out = buildFormulaCrossValues({
      formula:
        "T_Al2O3 * ((V24 + V25) - (V024 + V025)) * 10 / (m17 * 1000) * 100 - 0.639 * IP-0622",
      cardConfig: cardConfig(["T_Al2O3", "V24", "V25", "V024", "V025", "m17"]),
      extBag: {
        totalTable: { T_Al2O3: ["1.2"], V24: [5] },
      },
      paramResultValue: (code: string) => (code === "IP-0622" ? 2 : undefined),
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
  it("单字母键 m：extBag totalTable 袋内取值", () => {
    const out = buildFormulaCrossValues({
      formula: "(m - m1) / m * 100",
      cardConfig: cardConfig(["m", "m1"]),
      extBag: { totalTable: { m: [1], m1: ["0.965"] } },
      paramResultValue: () => undefined,
    });
    expect(out).toEqual({ m: 1, m1: 0.965 });
  });
  it("extBag totalTable 空值 + 跨参数记录有值 → 记录兜底；两者都缺 → undefined（禁兜 0）", () => {
    const out = buildFormulaCrossValues({
      formula: CHLORIDE,
      cardConfig: cardConfig(["V44", "V43", "m50"]),
      extBag: { totalTable: { V44: [""] } },
      paramResultValue: (code: string) => (code === "V43" ? 10 : undefined),
    });
    expect(out).toEqual({ V44: undefined, V43: 10, m50: undefined });
  });
  it("无卡 config（回退场景）→ 全部走 paramResultValue", () => {
    const out = buildFormulaCrossValues({
      formula: "IP-0627 + 0.658 * IP-0626",
      cardConfig: undefined,
      extBag: undefined,
      paramResultValue: (code: string) => (code === "IP-0627" ? 0.52 : 1.3),
    });
    expect(out).toEqual({ "IP-0627": 0.52, "IP-0626": 1.3 });
  });
});

describe("mergeFormulaCrossValues renderer 击键面覆盖（消一拍滞后）", () => {
  it("卡输入列命中 liveValues totalTable 袋 → 击键值优先（字符串 Number 化）", () => {
    const out = mergeFormulaCrossValues({
      formula: CHLORIDE,
      cardConfig: cardConfig(["V44", "V43", "m50"]),
      liveValues: { totalTable: { V44: ["11"], V43: ["10"], m50: ["0.5"] } },
      fallback: { V44: undefined, V43: undefined, m50: undefined },
    });
    expect(out).toEqual({ V44: 11, V43: 10, m50: 0.5 });
  });
  it("liveValues 缺位 → fallback（跨参数记录）兜底；IP 形恒走 fallback", () => {
    const out = mergeFormulaCrossValues({
      formula:
        "T_Al2O3 * ((V24 + V25) - (V024 + V025)) * 10 / (m17 * 1000) * 100 - 0.639 * IP-0622",
      cardConfig: cardConfig(["T_Al2O3", "V24", "V25", "V024", "V025", "m17"]),
      liveValues: { totalTable: { V25: ["7"] } },
      fallback: {
        T_Al2O3: undefined,
        V24: 5,
        V25: undefined,
        V024: undefined,
        V025: undefined,
        m17: undefined,
        "IP-0622": 2,
      },
    });
    expect(out).toEqual({
      T_Al2O3: undefined,
      V24: 5,
      V25: 7,
      V024: undefined,
      V025: undefined,
      m17: undefined,
      "IP-0622": 2,
    });
  });
  it("氯离子三键全 live：11/10/0.5 → 引擎可出 1.773（回归锚同源）", () => {
    const out = mergeFormulaCrossValues({
      formula: CHLORIDE,
      cardConfig: cardConfig(["V44", "V43", "m50"]),
      liveValues: { totalTable: { V44: ["11"], V43: ["10"], m50: ["0.5"] } },
      fallback: {},
    });
    expect(out).toEqual({ V44: 11, V43: 10, m50: 0.5 });
  });
  it("无 formulaInput（页面无 calc 行）→ liveValues 仍可全拼（renderer 独立可算）", () => {
    const out = mergeFormulaCrossValues({
      formula: "(m - m1) / m * 100",
      cardConfig: cardConfig(["m", "m1"]),
      liveValues: { totalTable: { m: [1], m1: ["0.965"] } },
      fallback: {},
    });
    expect(out).toEqual({ m: 1, m1: 0.965 });
  });
});
