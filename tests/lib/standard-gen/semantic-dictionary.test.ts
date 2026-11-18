import { describe, expect, it } from "vitest";
import dictionary from "../../../src/data/semantic-dictionary.json";
import { loadSharedSeedRaw } from "../../helpers/shared-seeds";
import {
  dictionaryFormulaKeys,
  loadSemanticDictionary,
  lookupTerm,
  validateDictionary,
  type SemanticDictionary,
} from "@/lib/standard-gen/semantic-dictionary";
import { TEMPLATE_FAMILIES } from "@/lib/standard-gen/interface-config-assembler";

// B1 Phase4 Task 13：param-interface / calc-method 锚切 shared/seeds 唯一源
// （vendor/generated 镜像退役；收集器为形状无关的值遍历，列名大小写不敏感）。
const paramInterface = loadSharedSeedRaw("inspection_param_interfaces");
const calcMethodSeed = loadSharedSeedRaw("inspection_calculation_methods");
const interfaceSeeds = loadSharedSeedRaw("inspection_param_interfaces");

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

  // 批E Task 2（多域化首扫·域1 水泥）：ce 域供货两件（Ruling E3 修订——语料锚定
  // 且 configField 落现行水泥卡字段集合；forward 词/筛余词随水泥卡模板批挂账，
  // 禁倒挂）。card-anchored: 抗压强度/抗折强度→strengths（GB 175 表5/7.4.3/8.6）。
  it("⑦ ce 域存在且两件术语精确命中映射正确", () => {
    const ce = dict.domains.ce;
    if (!ce) throw new Error("ce 域存在");
    expect(ce.label.length).toBeGreaterThan(0);
    expect(ce.terms.map((t) => t.term).sort()).toEqual(["抗压强度", "抗折强度"]);
    const compress = lookupTerm(dict, "ce", "抗压强度");
    expect(compress?.configField).toBe("strengths");
    expect(compress?.unit).toBe("MPa");
    const flexural = lookupTerm(dict, "ce", "抗折强度");
    expect(flexural?.configField).toBe("strengths");
    expect(flexural?.unit).toBe("MPa");
  });

  it("⑧ ce 术语 configField 落现行水泥卡字段集合（cement-compress/flexural config 的 fields+columns）", () => {
    const ce = dict.domains.ce;
    if (!ce) throw new Error("ce 域存在");
    const allCards = interfaceSeeds as { code: string; config: unknown }[];
    const cementCards = allCards.filter((c) => c.code.startsWith("cement-"));
    expect(cementCards.length).toBeGreaterThanOrEqual(2);
    const cementFieldKeys = new Set<string>();
    for (const card of cementCards) collectFieldKeys(card.config, cementFieldKeys);
    for (const term of ce.terms) {
      expect(
        cementFieldKeys.has(term.configField),
        `${term.term} -> ${term.configField} 不在现行水泥卡字段集合`,
      ).toBe(true);
    }
  });

  it("⑨ 跨域负例: rebar 域查水泥词 undefined / ce 域查 rebar 词 undefined", () => {
    expect(lookupTerm(dict, "rebar", "抗压强度")).toBeUndefined();
    expect(lookupTerm(dict, "rebar", "抗折强度")).toBeUndefined();
    expect(lookupTerm(dict, "ce", "最大力")).toBeUndefined();
    expect(lookupTerm(dict, "ce", "抗拉强度")).toBeUndefined();
    // E1 同源禁令：ce 无 loads 面 term（GB/T 17671 不在语料，荷重词汇禁产）
    expect(lookupTerm(dict, "ce", "荷重")).toBeUndefined();
    expect(lookupTerm(dict, "ce", "筛余")).toBeUndefined();
    expect(dictionaryFormulaKeys(dict, "ce")).toEqual([]);
  });

  it("⑦b ce 词条 note 引用的 templateKey 已落地 BUILDERS（E3 倒挂解除收口）", () => {
    const ce = dict.domains.ce!;
    const keys = new Set(Object.keys(TEMPLATE_FAMILIES));
    for (const t of ce.terms) {
      const refs = t.note?.match(/cement-\w+/g) ?? [];
      for (const ref of refs) {
        expect(keys.has(ref.replace(/-/g, "_")), `note 引用 ${ref} 未落地 BUILDERS`).toBe(
          true,
        );
      }
      expect(refs.length, `${t.term} note 应引用 templateKey`).toBeGreaterThan(0);
    }
  });

  // 批S2（土工域立域·账 41）：soil 域起步=零 terms——域零卡模板（BUILDERS 无
  // soil 面），供词即倒挂（「字段键先落地再供词」两级供货纪律）；calc 导入面
  // （IP-0226/0227 × GB/T 50123-2019）不消费字典词，零 terms 不阻断。
  it("⑩ soil 域存在且零 terms（域零卡模板禁倒挂）", () => {
    const soil = dict.domains.soil;
    if (!soil) throw new Error("soil 域存在");
    expect(soil.label).toBe("土工");
    expect(soil.terms).toEqual([]);
    expect(dictionaryFormulaKeys(dict, "soil")).toEqual([]);
    expect(lookupTerm(dict, "soil", "最大干密度")).toBeUndefined();
    expect(lookupTerm(dict, "rebar", "压实系数")).toBeUndefined();
  });

  // 批B（砖/砌块域）：brick 域起步=零 terms——域零卡模板（BUILDERS 无 brick 面），
  // 供词即倒挂；calc 导入面（IP-0055/0056/0059/0189/0195 × 2542/4111/11969）
  // 不消费字典词，零 terms 不阻断。
  it("⑪ brick 域存在且零 terms（域零卡模板禁倒挂）", () => {
    const brick = dict.domains.brick;
    if (!brick) throw new Error("brick 域存在");
    expect(brick.label).toBe("砖与砌块");
    expect(brick.terms).toEqual([]);
    expect(dictionaryFormulaKeys(dict, "brick")).toEqual([]);
    expect(lookupTerm(dict, "brick", "抗压强度")).toBeUndefined();
    expect(lookupTerm(dict, "ce", "最大干密度")).toBeUndefined();
  });

  // 批WP（防水域）：wp 域起步=零 terms——域零卡模板（BUILDERS 无 wp 面），
  // 供词即倒挂；calc 导入面（IP-0034/0045/0057 × 16777 + IP-0010/0011 × 328.8）
  // 不消费字典词，零 terms 不阻断。
  it("⑫ wp 域存在且零 terms（域零卡模板禁倒挂）", () => {
    const wp = dict.domains.wp;
    if (!wp) throw new Error("wp 域存在");
    expect(wp.label).toBe("防水材料");
    expect(wp.terms).toEqual([]);
    expect(dictionaryFormulaKeys(dict, "wp")).toEqual([]);
    expect(lookupTerm(dict, "wp", "拉伸强度")).toBeUndefined();
    expect(lookupTerm(dict, "rebar", "固体含量")).toBeUndefined();
  });

  // 批M（砂浆域）：mortar 域起步=零 terms——域零卡模板（BUILDERS 无 mortar 面），
  // 供词即倒挂；calc 导入面（IP-0055/0001/0225/0223 × P8+SP07-P13 + IP-0296 ×
  // SP05-P1/P4/P5 × 70-2009）不消费字典词，零 terms 不阻断。
  it("⑬ mortar 域存在且零 terms（域零卡模板禁倒挂）", () => {
    const mortar = dict.domains.mortar;
    if (!mortar) throw new Error("mortar 域存在");
    expect(mortar.label).toBe("砂浆");
    expect(mortar.terms).toEqual([]);
    expect(dictionaryFormulaKeys(dict, "mortar")).toEqual([]);
    expect(lookupTerm(dict, "mortar", "抗压强度")).toBeUndefined();
    expect(lookupTerm(dict, "rebar", "分层度")).toBeUndefined();
  });
});
