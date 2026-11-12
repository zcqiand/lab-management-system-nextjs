import { describe, expect, it } from "vitest";
import { checkFormulaEngine } from "@/lib/standard-gen/calc-method-gate";

// 批C Task 4：P2 引擎门三检（语法/函数白名单→FORMULA_PARSE_ERROR、上下文键→CONTEXT_KEY_UNKNOWN）。
// parser 解析期已拒未知函数（validateCall），故④归 FORMULA_PARSE_ERROR 而非键检。
describe("checkFormulaEngine · 引擎门（批C Task 4）", () => {
  it("① 现行比值公式 + allowedKeys [Fm,d] → null（过门）", () => {
    expect(
      checkFormulaEngine("ROUND_HALF_EVEN(Fm / (PI() * d^2 / 4), 0)", ["Fm", "d"]),
    ).toBeNull();
  });

  it("② ident 不在键集 → CONTEXT_KEY_UNKNOWN 且 detail 含键名", () => {
    const failure = checkFormulaEngine("Fm + X", ["Fm"]);
    expect(failure?.code).toBe("CONTEXT_KEY_UNKNOWN");
    expect(failure?.detail).toContain("X");
  });

  it("③ 语法坏（Fm +）→ FORMULA_PARSE_ERROR", () => {
    const failure = checkFormulaEngine("Fm +", ["Fm"]);
    expect(failure?.code).toBe("FORMULA_PARSE_ERROR");
    expect(failure?.detail.length).toBeGreaterThan(0);
  });

  it("④ 未知函数 FOO(Fm) → FORMULA_PARSE_ERROR 且 detail 含 FOO（parser 白名单解析期拒）", () => {
    const failure = checkFormulaEngine("FOO(Fm)", ["Fm"]);
    expect(failure?.code).toBe("FORMULA_PARSE_ERROR");
    expect(failure?.detail).toContain("FOO");
  });

  it("⑤ 空白 allowedKeys 下任何 ident → CONTEXT_KEY_UNKNOWN", () => {
    const failure = checkFormulaEngine("Fm", []);
    expect(failure?.code).toBe("CONTEXT_KEY_UNKNOWN");
    expect(failure?.detail).toContain("Fm");
  });
});
