// 标准推导生成管线 · 语义字典加载/查找/校验（批C Task 3）。
// 字典是 B 档（标准条文措辞 → config 字段键）映射的 SSOT 镜像
//（src/data/semantic-dictionary.json，运行时键名锚一致性测试现行公式）。
// 查找一律**精确全等**（term 或任一 alias === 查询词），禁 contains/startsWith/
// 归一化——「直径」⊂「弯心直径」「公称直径」，contains 会错误命中（spec §4）。
// 纯函数，无 IO 无 env；JSON import 在模块顶层，形状坏 loadSemanticDictionary throw fail-fast。

import rawDictionary from "@/data/semantic-dictionary.json";

export interface DictTerm {
  term: string;
  aliases: string[];
  configField: string;
  formulaKey?: string;
  unit?: string;
  note?: string;
}

export type SemanticDictionary = {
  version: number;
  domains: Record<string, { label: string; terms: DictTerm[] }>;
};

/**
 * 形状 fail-fast：顶层结构/域/术语任一处坏 → throw（CLI 层转非零退出）。
 * 别名语义校验（alias 非空、跨条唯一）不在此处 throw——那是 validateDictionary
 * 的违例清单职责（允许调用方报告后自行处置），形状坏才是硬错误。
 */
export function loadSemanticDictionary(): SemanticDictionary {
  const dict = rawDictionary as unknown;
  if (dict === null || typeof dict !== "object") {
    throw new Error("semantic-dictionary.json 顶层不是对象");
  }
  const { version, domains } = dict as Record<string, unknown>;
  if (typeof version !== "number") {
    throw new Error("semantic-dictionary.json version 不是 number");
  }
  if (domains === null || typeof domains !== "object") {
    throw new Error("semantic-dictionary.json domains 不是对象");
  }
  for (const [name, domain] of Object.entries(domains as Record<string, unknown>)) {
    if (domain === null || typeof domain !== "object") {
      throw new Error(`域 ${name} 不是对象`);
    }
    const { label, terms } = domain as Record<string, unknown>;
    if (typeof label !== "string") {
      throw new Error(`域 ${name} label 不是 string`);
    }
    if (!Array.isArray(terms)) {
      throw new Error(`域 ${name} terms 不是数组`);
    }
    for (const term of terms) {
      if (term === null || typeof term !== "object") {
        throw new Error(`域 ${name} 存在非对象术语`);
      }
      const t = term as Record<string, unknown>;
      if (typeof t.term !== "string" || typeof t.configField !== "string") {
        throw new Error(`域 ${name} 术语缺 term/configField 字符串`);
      }
      if (!Array.isArray(t.aliases) || t.aliases.some((a) => typeof a !== "string")) {
        throw new Error(`域 ${name} 术语 ${String(t.term)} aliases 不是 string[]`);
      }
    }
  }
  return dict as SemanticDictionary;
}

/**
 * 违例清单（不 throw）：term 重复、alias 空串（批B终审 deferred ③）、
 * alias/term 跨条重复（term 与 alias 同池查重）、configField 空串。
 */
export function validateDictionary(dict: SemanticDictionary): string[] {
  const violations: string[] = [];
  const seenTerm = new Map<string, string>();
  const seenKey = new Map<string, string>();
  for (const [domainName, domain] of Object.entries(dict.domains)) {
    for (const term of domain.terms) {
      const where = `${domainName}/${term.term}`;
      const prevTerm = seenTerm.get(where);
      if (prevTerm !== undefined) {
        violations.push(`term 重复: ${where}（与 ${prevTerm} 重复）`);
      } else {
        seenTerm.set(where, where);
      }
      if (term.configField.trim() === "") {
        violations.push(`configField 为空: ${where}`);
      }
      const keys = [term.term, ...term.aliases];
      for (const key of keys) {
        const prev = seenKey.get(key);
        if (prev !== undefined && prev !== where) {
          violations.push(
            term.term === key && term.aliases.includes(key)
              ? `alias 与 term 同条重复: ${where} 的 ${key}`
              : `term/alias 跨条重复: "${key}"（${where} 与 ${prev}）`,
          );
        } else {
          seenKey.set(key, where);
        }
      }
      for (const alias of term.aliases) {
        if (alias.trim() === "") {
          violations.push(`alias 为空串: ${where}`);
        }
      }
    }
  }
  return violations;
}

/** 精确全等查找：term 或任一 alias === term（禁 contains/startsWith/归一化）。未知域 → undefined。 */
export function lookupTerm(
  dict: SemanticDictionary,
  domain: string,
  term: string,
): DictTerm | undefined {
  const d = dict.domains[domain];
  if (!d) return undefined;
  return d.terms.find(
    (t) => t.term === term || t.aliases.some((alias) => alias === term),
  );
}

/** 域内全部 formulaKey 非空值去重（引擎门 allowedKeys 源）。未知域 → []。 */
export function dictionaryFormulaKeys(
  dict: SemanticDictionary,
  domain: string,
): string[] {
  const d = dict.domains[domain];
  if (!d) return [];
  return [...new Set(d.terms.map((t) => t.formulaKey).filter((k): k is string => !!k))];
}
