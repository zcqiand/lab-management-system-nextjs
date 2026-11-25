// R3（spec 2026-11-23 G3）：POST /api/calc/evaluate 的请求组装器——rules 取代
// 本地求值（F3 formula 路径 + 强屈比/超强比，2026-11-23 人裁「都转给 rules」）。
//
// 2026-11-24 evaluate 查找式改形（spec 裁定 1/2/3）+ 2026-11-25 人裁双标准
// 解耦：请求体 = {parameterCode, judgmentStandardCode, testingStandardCode?,
// contexts, sample?}——formula/techReq/resultNonNegative 三键退役：formula 来自
// calc 行客户端已知（只用于 contexts 组装，不进体）；techReq 按**判定依据**查
// （judgmentStandardCode 必带，rules 缺省 400），calc_methods 行按**检测依据**查
// （testingStandardCode 可空——空 ⇒ 键省略，服务端按参数兜底选行 obj 升序首个）；
// sample 四键（brand/grade/spec/model）下传做 techReq 行属性过滤。
//
// contexts 形状对齐 rules 引擎（Record<string, number>[]，只收有限数）：
//   标量 formula → 单 context（buildFormulaCrossValues 双源合并，undefined 键剔除）；
//   比值 formula（种子键面 Rm/ReH/ReH_spec，IP-0559/IP-0560）→ CrossRecordInput
//   数组逐组展开，一组 = 一个试件组一个 context；非有限值所在组整体剔除（脏值
//   不进引擎）。键映射 Rm←tensileStrengths / ReH←yieldStrengths /
//   ReH_spec←specStandardYield 与跨记录联立口径（algorithms.ts CrossRecordInput
//   语义）一一对应。
import type { CalcEvaluateRequest } from "@/api/endpoints/model/calcEvaluateRequest";
import type { CalcSampleContext } from "@/api/endpoints/model/calcSampleContext";

import {
  buildFormulaCrossValues,
  formulaIdentsOf,
  type CardConfig,
} from "./formula-sources";
import type { CrossRecordInput } from "./types";

// 比值公式键 → CrossRecordInput 来源（种子公式键面，GB/T 228.1 记号）。
const RATIO_KEY_SOURCES: Record<
  string,
  (cr: CrossRecordInput) => number[] | number | undefined
> = {
  Rm: (cr) => cr.tensileStrengths,
  ReH: (cr) => cr.yieldStrengths,
  ReH_spec: (cr) => cr.specStandardYield,
};

/** sample 四键收敛（2026-11-24 查找式裁定 3）：空串/undefined 键剔除；全空 ⇒
 * undefined（请求体省略 sample 键，JSON 稳定去重键不抖）。 */
function compactSample(sample?: CalcSampleContext | null): CalcSampleContext | undefined {
  if (!sample) return undefined;
  const out: Record<string, string> = {};
  for (const k of ["brand", "grade", "spec", "model"] as const) {
    const v = sample[k];
    if (typeof v === "string" && v !== "") out[k] = v;
  }
  return Object.keys(out).length > 0 ? (out as CalcSampleContext) : undefined;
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
  parameterCode: string;
  /** 判定依据标准码（tech_req.judgment_standard_code 选行键，2026-11-25 人裁必带） */
  judgmentStandardCode: string;
  /** 检测依据标准码（calc_methods.testing_standard_code 选行键；空 ⇒ 键省略，服务端按参数兜底） */
  testingStandardCode?: string;
  formula: string;
  /** manual 直录单值（2026-11-25 人裁 A 批）：formula==="" 时作 contexts=[{value}] */
  directValue?: number;
  cardConfig?: CardConfig | null;
  extBag?: Record<string, unknown> | null;
  paramResultValue: (code: string) => number | undefined;
  crossRecord?: CrossRecordInput | null;
  sample?: CalcSampleContext | null;
}): CalcEvaluateRequest {
  const sample = compactSample(args.sample);
  // 检测依据可空（2026-11-25 人裁）：空 ⇒ 键省略（请求 JSON 稳定）
  const stdKeys =
    args.testingStandardCode && args.testingStandardCode !== ""
      ? { testingStandardCode: args.testingStandardCode }
      : {};
  // manual 直录分支（2026-11-25 人裁 A 批）：formula=""（manual calc 行直录信号）
  // → 单值约定 contexts=[{value}]——rules 直录分支取首个有限数值作 mean。
  // directValue 非有限 → 空 context（调用方 evalInput 已在未录入面拦住不发热请求）
  if (args.formula === "") {
    const v = args.directValue;
    const ctx: Record<string, number> =
      typeof v === "number" && Number.isFinite(v) ? { value: v } : {};
    return {
      parameterCode: args.parameterCode,
      judgmentStandardCode: args.judgmentStandardCode,
      ...stdKeys,
      contexts: [ctx],
      ...(sample ? { sample } : {}),
    };
  }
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
  const ratioKeys = args.crossRecord ? idents.filter((k) => k in RATIO_KEY_SOURCES) : [];
  if (args.crossRecord && ratioKeys.length > 0) {
    return {
      parameterCode: args.parameterCode,
      judgmentStandardCode: args.judgmentStandardCode,
      ...stdKeys,
      contexts: expandRatioContexts(idents, args.crossRecord, scalarResolve),
      ...(sample ? { sample } : {}),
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
    parameterCode: args.parameterCode,
    judgmentStandardCode: args.judgmentStandardCode,
    ...stdKeys,
    contexts: [ctx],
    ...(sample ? { sample } : {}),
  };
}
