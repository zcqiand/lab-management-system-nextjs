// R3（spec 2026-11-23 G3）：POST /api/calc/evaluate 的请求组装器——rules 取代
// 本地求值（F3 formula 路径 + 强屈比/超强比，2026-11-23 人裁「都转给 rules」）。
//
// contexts 形状对齐 rules 引擎（Record<string, number>[]，只收有限数）：
//   标量 formula → 单 context（buildFormulaCrossValues 双源合并，undefined 键剔除）；
//   比值 formula（种子键面 Rm/ReH/ReH_spec，IP-0559/IP-0560）→ CrossRecordInput
//   数组逐组展开，一组 = 一个试件组一个 context；非有限值所在组整体剔除（脏值
//   不进引擎）。键映射 Rm←tensileStrengths / ReH←yieldStrengths /
//   ReH_spec←specStandardYield 与跨记录联立口径（algorithms.ts CrossRecordInput
//   语义）一一对应。
// techReq 选取镜像 rules I02（rules src/routes/calc.ts:119-123）：verified 优先、
// sortOrder 升序、首行——前端预览与记录复现同参照，verdict 才一致（spec 人裁 ⑥）。
import type { CalcTechReqRef } from "@/api/endpoints/model/calcTechReqRef";
import type { CalcEvaluateRequest } from "@/api/endpoints/model/calcEvaluateRequest";

import {
  buildFormulaCrossValues,
  formulaIdentsOf,
  type CardConfig,
} from "./formula-sources";
import type { CrossRecordInput, TechnicalRequirementRow } from "./types";

// 比值公式键 → CrossRecordInput 来源（种子公式键面，GB/T 228.1 记号）。
const RATIO_KEY_SOURCES: Record<
  string,
  (cr: CrossRecordInput) => number[] | number | undefined
> = {
  Rm: (cr) => cr.tensileStrengths,
  ReH: (cr) => cr.yieldStrengths,
  ReH_spec: (cr) => cr.specStandardYield,
};

/** 技术要求行 → 判定参照子集（CalcTechReqRef，契约判定四键）。
 * 镜像 rules I02 选取：verified 优先、sortOrder 升序、首行。契约 comparison 枚举
 * 只有 ≥/≤/range（orval 生成物）——'='/'eq' 行（目标值型）带不上 I01，返回
 * undefined（预览侧无 verdict，rules I02 复现不受影响——它走 DB 行直判）。 */
export function pickTechReqRef(
  rows: TechnicalRequirementRow[],
): CalcTechReqRef | undefined {
  const sorted = [...rows].sort((a, b) => {
    const av = a.verificationStatus === "verified" ? 0 : 1;
    const bv = b.verificationStatus === "verified" ? 0 : 1;
    return av !== bv ? av - bv : a.sortOrder - b.sortOrder;
  });
  const r = sorted[0];
  if (!r) return undefined;
  if (r.comparison !== "≥" && r.comparison !== "≤" && r.comparison !== "range") {
    return undefined;
  }
  return {
    comparison: r.comparison,
    minValue: r.minValue,
    maxValue: r.maxValue,
    valueType: r.valueType,
  };
}

/** 比值键组装配：第 i 组 = 各数组来源第 i 位（标量来源逐组复用）；全键有限才收。 */
function expandRatioContexts(
  idents: string[],
  cr: CrossRecordInput,
  scalarResolve: (ident: string) => number | undefined,
): Record<string, number>[] {
  const arrayKeys = idents.filter((k) => k in RATIO_KEY_SOURCES);
  let groupCount = 0;
  for (const k of arrayKeys) {
    const v = RATIO_KEY_SOURCES[k]!(cr);
    if (Array.isArray(v)) groupCount = Math.max(groupCount, v.length);
  }
  const groups: Record<string, number>[] = [];
  for (let i = 0; i < groupCount; i++) {
    const ctx: Record<string, number> = {};
    let finite = true;
    for (const ident of idents) {
      const src = RATIO_KEY_SOURCES[ident];
      const srcVal = src ? src(cr) : undefined;
      const raw = Array.isArray(srcVal) ? srcVal[i] : (srcVal ?? scalarResolve(ident));
      if (typeof raw === "number" && Number.isFinite(raw)) ctx[ident] = raw;
      else if (src && Array.isArray(srcVal)) finite = false; // 数组来源键非有限 → 整组剔除
    }
    if (finite && Object.keys(ctx).length > 0) groups.push(ctx);
  }
  return groups;
}

export function buildCalcEvaluateRequest(args: {
  formula: string;
  cardConfig?: CardConfig | null;
  extBag?: Record<string, unknown> | null;
  paramResultValue: (code: string) => number | undefined;
  crossRecord?: CrossRecordInput | null;
  techReq?: TechnicalRequirementRow | null;
}): CalcEvaluateRequest {
  const idents = formulaIdentsOf(args.formula);
  const scalarResolve = (ident: string): number | undefined => {
    const cross = buildFormulaCrossValues({
      formula: ident,
      cardConfig: args.cardConfig,
      extBag: args.extBag,
      paramResultValue: args.paramResultValue,
    });
    return cross[ident];
  };
  const techReq = pickTechReqRef(args.techReq ? [args.techReq] : []);
  const ratioKeys = args.crossRecord ? idents.filter((k) => k in RATIO_KEY_SOURCES) : [];
  if (args.crossRecord && ratioKeys.length > 0) {
    return {
      formula: args.formula,
      contexts: expandRatioContexts(idents, args.crossRecord, scalarResolve),
      ...(techReq ? { techReq } : {}),
    };
  }
  const cross = buildFormulaCrossValues({
    formula: args.formula,
    cardConfig: args.cardConfig,
    extBag: args.extBag,
    paramResultValue: args.paramResultValue,
  });
  const ctx: Record<string, number> = {};
  for (const [k, v] of Object.entries(cross)) {
    if (typeof v === "number" && Number.isFinite(v)) ctx[k] = v;
  }
  return {
    formula: args.formula,
    contexts: [ctx],
    ...(techReq ? { techReq } : {}),
  };
}
