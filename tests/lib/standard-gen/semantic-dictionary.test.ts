import { describe, expect, it } from "vitest";
import dictionary from "../../../src/data/semantic-dictionary.json";
import paramInterface from "../../../src/data/generated/inspection-param-interface.json";
import calcMethodSeed from "../../../vendor/msw/src/seeds/inspection-calculation-method.json";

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
