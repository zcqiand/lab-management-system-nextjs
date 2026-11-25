// 批F3 Task3 红测（r75 修正版）：formula 求值源双源合并纯函数。
// 键二分语义：ident ∈ 卡输入列 field → 卡内值优先（ext 平袋 / renderer 击键面）
// → 跨参数记录兜底；否则 IP 形 → 跨参数记录；都缺 → undefined（禁兜 0）。
// 实况接线：卡内 dirty 值在 renderer 本地 values，页面只见 onChange 回传的
// ext 平袋（dataBufs[k]）——不存在 totalTable 嵌套袋（首版假设错误，本版翻正）。
import { describe, expect, it } from "vitest";
import {
  buildFormulaCrossValues,
  inputFieldSet,
  mergeFormulaCrossValues,
} from "@/features/data-entry/models/formula-sources";
import { parseFormSchema } from "@/features/data-entry/models/schema";

const cardConfig = (fields: string[]) => ({
  fields: [
    {
      field: "totalTable",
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
    // 示例串用 IP-0636（碱含量直录批 2026-11-26 后唯一在役跨 IP formula）。
    const out = buildFormulaCrossValues({
      formula: "IP-0635 + 0.658 * IP-0634",
      cardConfig: undefined,
      extBag: undefined,
      paramResultValue: (code: string) => (code === "IP-0635" ? 0.21 : 0.44),
    });
    expect(out).toEqual({ "IP-0635": 0.21, "IP-0634": 0.44 });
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
  it("fallback 空（页面无 calc 行兜底空袋）→ liveValues 仍可全拼（纯函数面；renderer 接线另有 liveFormulaInput 早返回分支，此处不覆盖）", () => {
    const out = mergeFormulaCrossValues({
      formula: "(m - m1) / m * 100",
      cardConfig: cardConfig(["m", "m1"]),
      liveValues: { totalTable: { m: [1], m1: ["0.965"] } },
      fallback: {},
    });
    expect(out).toEqual({ m: 1, m1: 0.965 });
  });
  it("嵌套扫描收窄：非 table 字段的同名字段诱饵不误取（终审 Minor 2）", () => {
    // 真形状=只有 cardConfig 里 table 字段名（totalTable）的袋才允许嵌套取格；
    // ext 袋若混入其它嵌套对象（同名字段 decoy），旧实现按 Object.values 顺序
    // 先命中先返回 → 静默取错源。
    const out = mergeFormulaCrossValues({
      formula: "V44 - V43",
      cardConfig: cardConfig(["V44", "V43"]),
      liveValues: {
        decoyTable: { V44: [999], V43: [998] },
        totalTable: { V44: [11], V43: [10] },
      },
      fallback: {},
    });
    expect(out, "只认已知 table 字段名袋，诱饵不误取").toEqual({
      V44: 11,
      V43: 10,
    });
  });
  it("inputFieldSet 双源等价：原始 config 与 parseFormSchema 产物同集（终审 Minor 5）", () => {
    // renderer 路径喂 parseFormSchema 产物、页面路径喂原始 config——今日等值
    // （parseFormSchema 保序），钉住防 parse 滤列时两集分叉无声复活一拍滞后。
    const cfg = {
      fields: [
        {
          field: "totalTable",
          type: "table",
          label: "总质量分数测定",
          columns: [
            { field: "V44", label: "空白滴定消耗体积 (mL)", mode: "input" },
            { field: "V43", label: "试样滴定消耗体积 (mL)", mode: "input" },
            { field: "total", label: "检测结果", mode: "computed" },
          ],
        },
      ],
      computed: [
        {
          field: "total",
          algorithm: "formula",
          from: ["V44", "V43"],
          label: "检测结果",
        },
      ],
      params: {},
    };
    const schema = parseFormSchema(cfg);
    expect(schema).not.toBeNull();
    expect([...inputFieldSet(cfg)].sort()).toEqual([...inputFieldSet(schema)].sort());
  });
});
