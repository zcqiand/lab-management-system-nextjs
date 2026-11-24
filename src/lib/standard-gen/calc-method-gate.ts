// 标准推导生成管线 · P2 计算方法机械验证组（批C Task 4 起建，Task 5 续建同文件）。
// 引擎门：公式先过 calc-engine parser（语法/函数白名单解析期拒 → FORMULA_PARSE_ERROR），
// 再递归遍历 AST——ident 名 ∉ allowedKeys → CONTEXT_KEY_UNKNOWN（detail 含键名）。
// 纯函数，无 IO 无 env（spec 2026-11-12 §4.2/§5）。

import {
  isFormulaSyntaxError,
  parseFormula,
  type AstNode,
} from "@/lib/calc-engine/parser";
import { evaluateFormula } from "@/lib/calc-engine/evaluate";
import type {
  CandidateConfidence,
  GateRejection,
} from "@/lib/standard-gen/tech-req-gate";

// ---------- 种子行与 candidate 形状（11 键 snake_case，种子实测行逐字） ----------
// Phase 3 注（2026-11-17）：specimen_count 列删——13 键→12 键，残留键由
// assertCandidateShape 键集失配拒（tests/lib/standard-gen/calc-method-gate.test.ts ③）。
// 2026-11-24：report_name_code 列退役（evaluate 查找式批）——12 键→11 键。

/** calc 种子行 11 键（seeds/inspection_calculation_methods.json 行） */
export interface CalcMethodSeedRow {
  inspection_object_code: string;
  inspection_parameter_code: string;
  testing_standard_code: string;
  algorithm_type: string;
  formula: string | null;
  conditions: string | null;
  rounding_rule: string | null;
  remark: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CalcMethodCandidate {
  row: CalcMethodSeedRow;
  confidence: CandidateConfidence;
  /** 溯源证据（抽取端条文锚描述）；空串 → PROVENANCE_INCOMPLETE（种子行无溯源列，Ruling 落 candidate 级） */
  evidence: string;
}

export interface RegressionCase {
  contexts: Record<string, number>[];
  expected: (number | null)[];
}

/** parameterCode → 历史回归锚用例；undefined = 新参数无历史（放行，裁定④ 纯抽检兜底） */
export type RegressionLookup = (parameterCode: string) => RegressionCase[] | undefined;

export interface CalcMethodGateOptions {
  allowedFormulaKeys: string[];
  regression?: RegressionLookup;
}

export interface CalcMethodGateResult {
  accepted: CalcMethodSeedRow[];
  rejected: GateRejection[];
  medCount: number;
}

const CANONICAL_KEYS: readonly string[] = [
  "inspection_object_code",
  "inspection_parameter_code",
  "testing_standard_code",
  "algorithm_type",
  "formula",
  "conditions",
  "rounding_rule",
  "remark",
  "sort_order",
  "created_at",
  "updated_at",
];

/** spec §9 卡模板七族对应的 algorithm_type 七枚举 */
const ALGORITHM_TYPES: readonly string[] = [
  "simple_avg",
  "compressive_strength",
  "flexural_strength",
  "steel_tensile",
  "formula",
  "manual",
  "auto_calc_ratio",
];

const CONFIDENCES: readonly string[] = ["HIGH", "MED", "LOW"];

/**
 * 行键 = 对象|参数|试验标准（DB PK 三键，schema.ts V018 批H 注记——批M 裁定：
 * 原两键 param|std 为实现漂移，同参同标不同对象（批M P8+SP07-P13 首撞）被误判
 * skip，2026-11-18 对齐 PK 三键。
 */
export function calcMethodKey(row: CalcMethodSeedRow): string {
  return `${row.inspection_object_code}|${row.inspection_parameter_code}|${row.testing_standard_code}`;
}

/** 契约 fail-fast：键集失配 / confidence 枚举外 / 非对象 → throw（批 B 同款） */
function assertCandidateShape(candidate: CalcMethodCandidate): void {
  if (candidate === null || typeof candidate !== "object") {
    throw new Error("candidate 不是对象");
  }
  if (!CONFIDENCES.includes(candidate.confidence)) {
    throw new Error(`confidence 枚举外: ${String(candidate.confidence)}`);
  }
  const row: unknown = candidate.row;
  if (row === null || typeof row !== "object") {
    throw new Error("candidate.row 不是对象");
  }
  const keys = Object.keys(row as Record<string, unknown>).sort();
  const expected = [...CANONICAL_KEYS].sort();
  if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i])) {
    const missing = expected.filter((k) => !keys.includes(k));
    const extra = keys.filter((k) => !expected.includes(k));
    throw new Error(
      `种子行键集失配（缺 ${missing.join(",") || "无"} / 多 ${extra.join(",") || "无"}）`,
    );
  }
}

/**
 * 逐位等价（回归锚循环内 got 已先行非 null，both-null 分支不可达，保留为数值比较兜底）：
 * 双 finite 数值且 ===（NaN/Infinity 不算等）。
 */
function valuesEqual(a: number | null, b: number | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return Number.isFinite(a) && Number.isFinite(b) && a === b;
}

/**
 * 机械验证组，门序：a 溯源（evidence 非空）→ b 置信（LOW 拒/MED 过门计数）→
 * d sanity（algorithm_type 七枚举、formula 型须非空公式、四文本列 string|null；
 * specimen_count 检查已随 Phase 3 列删除退役——残留键在键集失配即 throw）→
 * e 引擎门（formula 非空时 checkFormulaEngine，失败 ENGINE_INVALID；null 跳过引擎与回归）→
 * c 回归锚（逐 case 逐位等价，引擎侧 null 一律拒，任一不等 REGRESSION_MISMATCH；无 cases 放行）。
 * 形状坏 throw；accepted 行原样（calc 面无 verification_status 概念）。
 */
export function runCalcMethodGate(
  candidates: CalcMethodCandidate[],
  opts: CalcMethodGateOptions,
): CalcMethodGateResult {
  const accepted: CalcMethodSeedRow[] = [];
  const rejected: GateRejection[] = [];
  let medCount = 0;

  for (const candidate of candidates) {
    assertCandidateShape(candidate);
    const row = candidate.row;
    const key = calcMethodKey(row);
    const reject = (reason: GateRejection["reason"], detail: string): void => {
      rejected.push({
        key,
        parameterCode: row.inspection_parameter_code,
        reason,
        detail,
      });
    };

    // a 溯源（Ruling：种子行无 clause/source_page/source_hash，落 evidence 非空）
    if (candidate.evidence.trim() === "") {
      reject("PROVENANCE_INCOMPLETE", `溯源证据空：evidence=""（抽取端未带条文锚）`);
      continue;
    }

    // b 置信
    if (candidate.confidence === "LOW") {
      reject("CONFIDENCE_LOW", `复检仍 LOW（evidence=${candidate.evidence}）`);
      continue;
    }
    if (candidate.confidence === "MED") medCount += 1;

    // d sanity
    if (!ALGORITHM_TYPES.includes(row.algorithm_type)) {
      reject("SANITY_INVALID", `algorithm_type 枚举外: "${row.algorithm_type}"`);
      continue;
    }
    if (
      row.algorithm_type === "formula" &&
      (row.formula === null || row.formula === "")
    ) {
      // 终审建议项2：formula 型空公式会跳引擎门与回归锚直落坏卡，sanity 期先拒
      reject(
        "SANITY_INVALID",
        `algorithm_type=formula 须携带非空 formula（现值 ${row.formula === null ? "null" : '""'}）`,
      );
      continue;
    }
    const textCols: [string, unknown][] = [
      ["formula", row.formula],
      ["conditions", row.conditions],
      ["rounding_rule", row.rounding_rule],
      ["remark", row.remark],
    ];
    const badText = textCols.find(([, v]) => v !== null && typeof v !== "string");
    if (badText) {
      reject("SANITY_INVALID", `${badText[0]} 须 string|null: ${String(badText[1])}`);
      continue;
    }

    // e 引擎门：formula 空跳过引擎门与回归锚
    if (row.formula !== null && row.formula !== "") {
      const failure = checkFormulaEngine(row.formula, opts.allowedFormulaKeys);
      if (failure) {
        reject("ENGINE_INVALID", `${failure.code}: ${failure.detail}`);
        continue;
      }

      // c 回归锚：cases undefined → 放行（新参数无历史）
      const cases = opts.regression?.(row.inspection_parameter_code);
      if (cases !== undefined) {
        let mismatched = false;
        for (let ci = 0; ci < cases.length && !mismatched; ci += 1) {
          const regCase = cases[ci]!;
          const result = evaluateFormula({
            formula: row.formula,
            contexts: regCase.contexts,
          });
          for (let gi = 0; gi < regCase.expected.length; gi += 1) {
            const got = result.strengths[gi] ?? null;
            const want = regCase.expected[gi] ?? null;
            if (got === null) {
              // 终审建议项1：引擎侧 null（键缺失/组越界）不得与 expected null both-null 静默等价——
              // 一律拒；expected null 的语义（哨兵还是合法值）批D 真值回放人裁
              reject(
                "REGRESSION_MISMATCH",
                `回归锚引擎产出 null：formula="${row.formula}" case#${ci} 组#${gi}（键缺失/组越界）`,
              );
              mismatched = true;
              break;
            }
            if (!valuesEqual(got, want)) {
              reject(
                "REGRESSION_MISMATCH",
                `回归锚不等：formula="${row.formula}" 首个不等 case#${ci} 组#${gi} 引擎=${String(got)} vs expected=${String(want)}`,
              );
              mismatched = true;
              break;
            }
          }
        }
        if (mismatched) continue;
      }
    }

    accepted.push(row);
  }

  return { accepted, rejected, medCount };
}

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
