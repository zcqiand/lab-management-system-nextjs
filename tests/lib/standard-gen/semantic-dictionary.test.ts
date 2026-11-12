import { describe, expect, it } from "vitest";
import dictionary from "../../../src/data/semantic-dictionary.json";
import paramInterface from "../../../src/data/generated/inspection-param-interface.json";
import calcMethodSeed from "../../../vendor/msw/src/seeds/inspection-calculation-method.json";
import {
  dictionaryFormulaKeys,
  loadSemanticDictionary,
  lookupTerm,
  validateDictionary,
  type SemanticDictionary,
} from "@/lib/standard-gen/semantic-dictionary";

type TermEntry = {
  term: string;
  aliases: string[];
  configField: string;
  formulaKey?: string;
  unit?: string;
  note?: string;
};

type Dictionary = {
  version: number;
  domains: Record<string, { label: string; terms: TermEntry[] }>;
};

const dict = dictionary as unknown as Dictionary;

// 递归收集 JSON 树上所有 key === 'field' 的字符串值：
// fields[].field 与表卡 fields[].columns[].field 同形，一趟覆盖。
function collectFieldKeys(node: unknown, acc: Set<string>): void {
  if (Array.isArray(node)) {
    for (const item of node) collectFieldKeys(item, acc);
    return;
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "field" && typeof value === "string") acc.add(value);
      collectFieldKeys(value, acc);
    }
  }
}

// 公式字符串抽标识符；排除引擎函数/常量名（ROUND_HALF_EVEN/PI），余下即上下文键候选。
const IDENT_RE = /[A-Za-z_][A-Za-z0-9_]*/g;
function collectFormulaIdents(node: unknown, acc: Set<string>): void {
  if (typeof node === "string") {
    for (const ident of node.match(IDENT_RE) ?? []) {
      if (ident !== "ROUND_HALF_EVEN" && ident !== "PI") acc.add(ident);
    }
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectFormulaIdents(item, acc);
    return;
  }
  if (node && typeof node === "object") {
    for (const value of Object.values(node)) collectFormulaIdents(value, acc);
  }
}

describe("semantic-dictionary", () => {
  it("shape: version/rebar label/term 字段形状", () => {
    expect(dict.version).toBe(1);
    const rebar = dict.domains.rebar;
    if (!rebar) throw new Error("rebar 域存在");
    expect(rebar.label.length).toBeGreaterThan(0);
    for (const domain of Object.values(dict.domains)) {
      for (const term of domain.terms) {
        expect(term.term.length, "term 非空").toBeGreaterThan(0);
        expect(term.configField.length, "configField 非空").toBeGreaterThan(0);
        expect(Array.isArray(term.aliases), "aliases 是 string[]").toBe(true);
        for (const alias of term.aliases) expect(typeof alias).toBe("string");
        if (term.formulaKey !== undefined) expect(typeof term.formulaKey).toBe("string");
        if (term.unit !== undefined) expect(typeof term.unit).toBe("string");
        if (term.note !== undefined) expect(typeof term.note).toBe("string");
      }
    }
  });

  it("lookup 无歧义: term+aliases 全域唯一（跨 domain）", () => {
    const seen = new Map<string, string>();
    for (const [domainName, domain] of Object.entries(dict.domains)) {
      for (const term of domain.terms) {
        for (const key of [term.term, ...term.aliases]) {
          const prev = seen.get(key);
          expect(
            prev,
            `${key} 重复：${prev ?? ""} 与 ${domainName}/${term.term}`,
          ).toBeUndefined();
          seen.set(key, `${domainName}/${term.term}`);
        }
      }
    }
  });

  it("configField 落地: 全部存在于 param-interface 字段键集合", () => {
    const fieldKeys = new Set<string>();
    collectFieldKeys(paramInterface, fieldKeys);
    expect(fieldKeys.size).toBeGreaterThan(0);
    for (const domain of Object.values(dict.domains)) {
      for (const term of domain.terms) {
        expect(
          fieldKeys.has(term.configField),
          `${term.term} -> ${term.configField} 不在现行卡字段键集合`,
        ).toBe(true);
      }
    }
  });

  it("formulaKey 落地: 全部存在于 vendor calc-method 公式标识符集合", () => {
    const idents = new Set<string>();
    collectFormulaIdents(calcMethodSeed, idents);
    expect(idents.size).toBeGreaterThan(0);
    for (const domain of Object.values(dict.domains)) {
      for (const term of domain.terms) {
        if (term.formulaKey === undefined) continue;
        expect(
          idents.has(term.formulaKey),
          `${term.term} formulaKey=${term.formulaKey} 不在 calc-method 公式`,
        ).toBe(true);
      }
    }
  });
});

// 批C Task 3：字典查找/校验函数（exact 全等，禁 contains——直径 ⊂ 弯心直径/公称直径）。
describe("semantic-dictionary · 查找与校验（批C Task 3）", () => {
  const dict = loadSemanticDictionary();

  it("① lookupTerm 精确命中: alias「直径」→ 公称直径条目；term「屈服强度」→ 新比值术语", () => {
    const byAlias = lookupTerm(dict, "rebar", "直径");
    expect(byAlias?.term).toBe("公称直径");
    expect(byAlias?.formulaKey).toBe("d");
    const rm = lookupTerm(dict, "rebar", "抗拉强度");
    expect(rm?.formulaKey).toBe("Rm");
    expect(rm?.unit).toBe("MPa");
    const reh = lookupTerm(dict, "rebar", "屈服强度");
    expect(reh?.formulaKey).toBe("ReH");
    const rehSpec = lookupTerm(dict, "rebar", "标准屈服强度");
    expect(rehSpec?.formulaKey).toBe("ReH_spec");
  });

  it("② contains 负例: 「弯心直径」「最大力总延伸率」不命中任何条目（Ruling：公称直径本身是 term，移为精确命中正例）", () => {
    expect(lookupTerm(dict, "rebar", "弯心直径")).toBeUndefined();
    expect(lookupTerm(dict, "rebar", "最大力总延伸率")).toBeUndefined();
    // 精确全等正例：term 本身逐字命中
    expect(lookupTerm(dict, "rebar", "公称直径")?.term).toBe("公称直径");
    expect(lookupTerm(dict, "rebar", "不存在的词")).toBeUndefined();
    // 未知域 → undefined（不炸）
    expect(lookupTerm(dict, "nonexistent", "直径")).toBeUndefined();
  });

  it("③ validateDictionary: 空 alias / 重复 term / alias 跨条重复 / configField 空 → 违例清单", () => {
    const bad: SemanticDictionary = {
      version: 1,
      domains: {
        rebar: {
          label: "钢筋",
          terms: [
            { term: "甲", aliases: ["", "乙"], configField: "loads" },
            { term: "甲", aliases: [], configField: "loads" },
            { term: "丙", aliases: ["乙"], configField: "" },
          ],
        },
      },
    };
    const violations = validateDictionary(bad);
    expect(violations.length).toBeGreaterThanOrEqual(4);
    expect(violations.some((v) => v.includes("甲"))).toBe(true);
    expect(violations.some((v) => v.includes("丙"))).toBe(true);
  });

  it("④ dictionaryFormulaKeys(rebar) = Fm/d/Rm/ReH/ReH_spec 五键去重", () => {
    expect(dictionaryFormulaKeys(dict, "rebar").sort()).toEqual([
      "Fm",
      "ReH",
      "ReH_spec",
      "Rm",
      "d",
    ]);
    expect(dictionaryFormulaKeys(dict, "nonexistent")).toEqual([]);
  });

  it("⑤ 现行 JSON 无违例（validateDictionary 结果空）", () => {
    expect(validateDictionary(dict)).toEqual([]);
  });

  // 批D Task 4：扩字典 3 term 收口批C 拒收三件（差异表处置人裁 2026-11-12）——
  // 强屈比/超强比 → 比值卡 computed 列（configField=superRatios，无单一 formulaKey）；
  // 最大荷重 → 荷载面（loads/Fm，焊接卡字段标签逐字，与最大力/屈服荷重并列第三荷载词）。
  it("⑥ 批D 扩字典 3 term 精确命中且映射正确", () => {
    const yieldRatio = lookupTerm(dict, "rebar", "强屈比");
    expect(yieldRatio?.configField).toBe("superRatios");
    expect(yieldRatio?.formulaKey).toBeUndefined();
    const superRatio = lookupTerm(dict, "rebar", "超强比");
    expect(superRatio?.configField).toBe("superRatios");
    expect(superRatio?.formulaKey).toBeUndefined();
    const maxLoad = lookupTerm(dict, "rebar", "最大荷重");
    expect(maxLoad?.configField).toBe("loads");
    expect(maxLoad?.formulaKey).toBe("Fm");
    // 既有术语回归不破（精确匹配域未被新 term 破坏）
    expect(lookupTerm(dict, "rebar", "最大力")?.term).toBe("最大力");
    expect(lookupTerm(dict, "rebar", "最大荷载")?.term).toBe("最大力");
  });
});
