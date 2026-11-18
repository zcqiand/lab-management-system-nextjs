import { describe, expect, it } from "vitest";
import anchors from "../../../src/data/standard-extract-anchors.json";

type AnchorRule = {
  id: string;
  target:
    | "technical_requirements"
    | "param_interface.count"
    | "calc_method.formula"
    | "calc_method.rounding_rule";
  clauseKind: "table" | "prose" | "clause";
  titlePattern: string;
  note?: string;
};

const TARGETS = [
  "technical_requirements",
  "param_interface.count",
  "calc_method.formula",
  "calc_method.rounding_rule",
] as const;

// "prose"=rebar 语料词表；"clause"=cement 语料词表（批E Task 4 修正：水泥
// 语料 block_type 无 prose，条款正文为 clause）
const CLAUSE_KINDS = ["table", "prose", "clause"] as const;

const data = anchors as unknown as { version: number; rules: AnchorRule[] };

describe("standard-extract-anchors", () => {
  it("shape: version/rules 数组/规则字段", () => {
    expect(data.version).toBe(1);
    expect(Array.isArray(data.rules), "rules 是数组").toBe(true);
    expect(data.rules.length, "rules 非空").toBeGreaterThan(0);
    for (const rule of data.rules) {
      expect(rule.id.length, "id 非空").toBeGreaterThan(0);
      expect(TARGETS, `target 枚举: ${rule.id}`).toContain(rule.target);
      expect(CLAUSE_KINDS, `clauseKind 枚举: ${rule.id}`).toContain(rule.clauseKind);
      expect(rule.titlePattern.length, `titlePattern 非空: ${rule.id}`).toBeGreaterThan(
        0,
      );
      if (rule.note !== undefined) expect(typeof rule.note).toBe("string");
    }
  });

  it("id 全域唯一", () => {
    const seen = new Set<string>();
    for (const rule of data.rules) {
      expect(seen.has(rule.id), `id 重复: ${rule.id}`).toBe(false);
      seen.add(rule.id);
    }
  });

  // 批E Task 3 六规则 + 批G Task 2 补锚 20 条（JC/T 600 限值面 8 / calc 面
  // 12：GB/T 1345·176·17671·50081）——形状由既有用例兜，此处钉存在性与
  // 覆盖面。titlePattern 均经语料 dump 首行实测（_work/cement-corpus-dump2.txt）。
  it("ce 规则六件存在且覆盖四在库标准面", () => {
    const ceIds = data.rules.filter((r) => r.id.startsWith("ce-")).map((r) => r.id);
    expect(ceIds).toEqual([
      "ce-strength-table",
      "ce-strength-method-prose",
      "ce-setting-time-prose",
      "ce-soundness-prose",
      "ce-surface-area-prose",
      "ce-density-prose",
      "ce-jct600-mgo",
      "ce-jct600-so3",
      "ce-jct600-chloride",
      "ce-jct600-surface-area",
      "ce-jct600-setting-time",
      "ce-jct600-soundness",
      "ce-jct600-alkali",
      "ce-jct600-strength-table",
      "ce-1345-result",
      "ce-176-loi",
      "ce-176-so3",
      "ce-176-alkali",
      "ce-176-chloride",
      "ce-17671-specimen",
      "ce-17671-flexural",
      "ce-17671-compressive",
      "ce-50081-specimen",
      "ce-50081-compressive",
      "ce-50081-elastic",
      "ce-50081-splitting",
      "ce-gbt200-mgo",
      "ce-gbt200-so3",
      "ce-gbt200-loi",
      "ce-gbt200-ir",
      "ce-gbt200-chloride",
      "ce-gbt200-alkali",
      "ce-gbt200-mineral-table",
      "ce-gbt200-surface-area",
      "ce-gbt200-setting-time",
      "ce-gbt200-hydration-heat",
    ]);
    // 水泥语料 block_type 实值（Task 4 实测）：条款正文=clause，表格=table——
    // prose 是 rebar 语料词表，水泥锚禁用
    const ce = data.rules.filter((r) => r.id.startsWith("ce-"));
    for (const rule of ce) {
      expect(
        rule.clauseKind === "prose",
        `${rule.id} 禁用 prose（水泥语料无此 block_type）`,
      ).toBe(false);
    }
    expect(ce.filter((r) => r.clauseKind === "clause").map((r) => r.id)).toEqual([
      "ce-strength-method-prose",
      "ce-setting-time-prose",
      "ce-soundness-prose",
      "ce-surface-area-prose",
      "ce-density-prose",
      "ce-jct600-mgo",
      "ce-jct600-so3",
      "ce-jct600-chloride",
      "ce-jct600-surface-area",
      "ce-jct600-setting-time",
      "ce-jct600-soundness",
      "ce-jct600-alkali",
      "ce-1345-result",
      "ce-176-loi",
      "ce-176-so3",
      "ce-176-alkali",
      "ce-176-chloride",
      "ce-17671-specimen",
      "ce-17671-flexural",
      "ce-17671-compressive",
      "ce-50081-specimen",
      "ce-50081-compressive",
      "ce-50081-elastic",
      "ce-50081-splitting",
      "ce-gbt200-mgo",
      "ce-gbt200-so3",
      "ce-gbt200-loi",
      "ce-gbt200-ir",
      "ce-gbt200-chloride",
      "ce-gbt200-alkali",
      "ce-gbt200-surface-area",
      "ce-gbt200-setting-time",
    ]);
    expect(ce.filter((r) => r.clauseKind === "table").map((r) => r.id)).toEqual([
      "ce-strength-table",
      "ce-jct600-strength-table",
      "ce-gbt200-mineral-table",
      "ce-gbt200-hydration-heat",
    ]);
  });

  // 批S2（土工域立域·账 41）：soil 三件——GB/T 50123-2019 击实试验 §13.4 面。
  // titlePattern 均经语料 dump 首行实测（_work/scattered1-50123-full.txt）。
  // 50123 语料 block_type 实值：clause/text/table/figure——prose 是 rebar 词表，禁用。
  it("soil 规则三件存在且覆盖 50123 击实公式面", () => {
    const soilIds = data.rules.filter((r) => r.id.startsWith("soil-")).map((r) => r.id);
    expect(soilIds).toEqual([
      "soil-compaction-water-formula",
      "soil-compaction-dry-density-formula",
      "soil-compaction-curve-clause",
    ]);
    const soil = data.rules.filter((r) => r.id.startsWith("soil-"));
    for (const rule of soil) {
      expect(
        rule.clauseKind === "prose",
        `${rule.id} 禁用 prose（50123 语料无此 block_type）`,
      ).toBe(false);
      expect(
        rule.clauseKind === "clause",
        `${rule.id} 应为 clause（50123 条款正文=clause）`,
      ).toBe(true);
      expect(rule.target, `${rule.id} target 应为 calc_method.formula`).toBe(
        "calc_method.formula",
      );
    }
  });

  // 批B（砖/砌块域）：brick 六件——2542/4111/11969 三方法标公式面。
  // titlePattern 均经语料 dump 首行实测（_work/bdomain-corpus-dump.txt）。
  // 三标语料 block_type 实值：clause/text/table/figure——prose 禁用照 soil 先例。
  it("brick 规则六件存在且覆盖三方法标公式面", () => {
    const brickIds = data.rules.filter((r) => r.id.startsWith("brick-")).map((r) => r.id);
    expect(brickIds).toEqual([
      "brick-density-formula",
      "brick-compressive-formula",
      "brick-flexural-formula",
      "brick-frost-strength-loss",
      "brick-frost-mass-loss",
      "brick-absorption-formula",
    ]);
    const brick = data.rules.filter((r) => r.id.startsWith("brick-"));
    for (const rule of brick) {
      expect(
        rule.clauseKind === "prose",
        `${rule.id} 禁用 prose（三标语料无此 block_type）`,
      ).toBe(false);
      expect(
        rule.clauseKind === "clause",
        `${rule.id} 应为 clause（三标条款正文=clause）`,
      ).toBe(true);
      expect(rule.target, `${rule.id} target 应为 calc_method.formula`).toBe(
        "calc_method.formula",
      );
    }
  });

  // 批WP（防水域）：wp 五件——16777（涂料三公式面）+ 328.8（卷材结果计算面）。
  // titlePattern 均经语料 dump 首行实测（_work/wpdomain-corpus-dump.txt）。
  // 两标语料 block_type 实值：clause/text/chapter/figure——prose 禁用照 brick 先例。
  it("wp 规则五件存在且覆盖防水方法标计算面", () => {
    const wpIds = data.rules.filter((r) => r.id.startsWith("wp-")).map((r) => r.id);
    expect(wpIds).toEqual([
      "wp-solid-content-formula",
      "wp-bond-strength-formula",
      "wp-tensile-strength-formula",
      "wp-tensile-force-avg",
      "wp-elongation-avg",
    ]);
    const wp = data.rules.filter((r) => r.id.startsWith("wp-"));
    for (const rule of wp) {
      expect(
        rule.clauseKind === "prose",
        `${rule.id} 禁用 prose（两标语料无此 block_type）`,
      ).toBe(false);
      expect(
        rule.clauseKind === "clause",
        `${rule.id} 应为 clause（两标条款正文=clause）`,
      ).toBe(true);
      expect(rule.target, `${rule.id} target 应为 calc_method.formula`).toBe(
        "calc_method.formula",
      );
    }
  });

  // 批M（砂浆域）：m 规则五件覆盖 JGJ/T 70-2009 计算面。
  // 语料实测（_work/mdomain-corpus-dump.txt，196 块全 clause/text/chapter）：
  // 公式面 2（9.0.4 立方体抗压 / 10.0.7 拉伸粘结——式体 OCR 塌缩符号面全）+
  // prose 计算面 3（8.0.6 凝结时间平均面 / 6.0.4 分层度差值面 / 4.0.4 稠度平均面）。
  // SL/T 352-2020 语料 0 块不在库（dump fail-fast 实锤）→ 无锚。
  it("m 规则五件存在且覆盖砂浆方法标计算面", () => {
    const mIds = data.rules.filter((r) => r.id.startsWith("m-")).map((r) => r.id);
    expect(mIds).toEqual([
      "m-cube-compressive-formula",
      "m-tensile-bond-formula",
      "m-setting-time-avg",
      "m-layering-degree-diff",
      "m-consistency-avg",
    ]);
    const m = data.rules.filter((r) => r.id.startsWith("m-"));
    for (const rule of m) {
      expect(
        rule.clauseKind === "prose",
        `${rule.id} 禁用 prose（语料无此 block_type）`,
      ).toBe(false);
      expect(
        rule.clauseKind === "clause",
        `${rule.id} 应为 clause（条款正文=clause）`,
      ).toBe(true);
      expect(rule.target, `${rule.id} target 应为 calc_method.formula`).toBe(
        "calc_method.formula",
      );
    }
  });
});
