// 标准推导生成管线 · P2 计算方法机械验证组（批C Task 4 起建，Task 5 续建同文件）。
// 引擎门：公式先过 calc-engine parser（语法/函数白名单解析期拒 → FORMULA_PARSE_ERROR），
// 再递归遍历 AST——ident 名 ∉ allowedKeys → CONTEXT_KEY_UNKNOWN（detail 含键名）。
// 纯函数，无 IO 无 env（spec 2026-11-12 §4.2/§5）。

import {
  isFormulaSyntaxError,
  parseFormula,
  type AstNode,
} from "@/lib/calc-engine/parser";

export type EngineCheckFailureCode = "FORMULA_PARSE_ERROR" | "CONTEXT_KEY_UNKNOWN";

export type EngineCheckFailure = {
  code: EngineCheckFailureCode;
  detail: string;
};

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

/**
 * 引擎门：null=过门。语法坏/未知函数 → FORMULA_PARSE_ERROR（detail 含
 * position/message）；ident ∉ allowedKeys → CONTEXT_KEY_UNKNOWN（detail 含键名）。
 */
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
