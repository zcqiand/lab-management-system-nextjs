import { describe, expect, it } from "vitest";
import anchors from "../../../src/data/standard-extract-anchors.json";

type AnchorRule = {
  id: string;
  target:
    | "technical_requirements"
    | "calc_method.specimen_count"
    | "calc_method.formula"
    | "calc_method.rounding_rule";
  clauseKind: "table" | "prose";
  titlePattern: string;
  note?: string;
};

const TARGETS = [
  "technical_requirements",
  "calc_method.specimen_count",
  "calc_method.formula",
  "calc_method.rounding_rule",
] as const;

const CLAUSE_KINDS = ["table", "prose"] as const;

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
});
