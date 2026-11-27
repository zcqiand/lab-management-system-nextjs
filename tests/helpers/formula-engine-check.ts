// 批M 迁移适配（2026-11-27）：tests/seeds 两件混部测试（cement-176-formula-batch
// / formula-calc-wiring）原依赖 @/lib/standard-gen/calc-method-gate 的
// checkFormulaEngine——该产线库已整体迁 rules（rules 5081b9a）。本助手以
// nextjs app 自带 @/lib/calc-engine/parser（原 wrapper 所包的同一模块）复刻
// 同语义引擎门：parse 失败 → FORMULA_PARSE_ERROR；ident ∉ allowedKeys →
// CONTEXT_KEY_UNKNOWN。语义真源 = rules src/lib/standard-gen/calc-method-gate.ts
// walkCheck（逐分支镜像，改语义须双边同步）。
import {
  isFormulaSyntaxError,
  parseFormula,
  type AstNode,
} from "../../src/lib/calc-engine/parser";

export interface EngineCheckFailure {
  code: "FORMULA_PARSE_ERROR" | "CONTEXT_KEY_UNKNOWN";
  detail: string;
}

function walkCheck(node: AstNode, allowed: Set<string>): EngineCheckFailure | null {
  switch (node.kind) {
    case "num":
      return null;
    case "ident":
      return allowed.has(node.name)
        ? null
        : {
            code: "CONTEXT_KEY_UNKNOWN",
            detail: `上下文键不在 allowedKeys: ${node.name}（position=${node.position}）`,
          };
    case "call":
      // call 名白名单由 parser 解析期 validateCall 把守，此处只递归实参
      for (const arg of node.args) {
        const failure = walkCheck(arg, allowed);
        if (failure) return failure;
      }
      return null;
    case "unary":
      return walkCheck(node.operand, allowed);
    case "binary":
      return walkCheck(node.left, allowed) ?? walkCheck(node.right, allowed);
  }
}

export function checkFormulaEngine(
  formula: string,
  allowedKeys: string[],
): EngineCheckFailure | null {
  let ast: AstNode;
  try {
    ast = parseFormula(formula);
  } catch (e) {
    if (isFormulaSyntaxError(e)) {
      return { code: "FORMULA_PARSE_ERROR", detail: `公式解析失败: ${e.message}` };
    }
    return { code: "FORMULA_PARSE_ERROR", detail: `公式解析失败: ${String(e)}` };
  }
  return walkCheck(ast, new Set(allowedKeys));
}
