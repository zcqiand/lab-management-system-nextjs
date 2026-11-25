// 技术要求展示文本（ADR-0056 从 DefaultParamCard 提炼；requirementCode 已随契约退役，
// TestRecord 只落 requirement 文本）。
import type { TechnicalRequirement as InspectionTechnicalRequirement } from "@/api/endpoints/model";

export function requirementLabel(r: InspectionTechnicalRequirement): string {
  const unit = r.unit ? ` ${r.unit}` : "";
  if (
    (r.valueType === "range" || r.comparison === "range") &&
    r.minValue != null &&
    r.maxValue != null
  )
    return `${r.minValue} ~ ${r.maxValue}${unit}`;
  if (r.comparison === "≥" && r.minValue != null) return `≥ ${r.minValue}${unit}`;
  if (r.comparison === "≤" && r.maxValue != null) return `≤ ${r.maxValue}${unit}`;
  if (r.targetValue)
    return `${r.comparison === "=" || r.comparison === "eq" ? "= " : ""}${r.targetValue}${unit}`;
  if (r.expression) return r.expression;
  const parts = [r.comparison, r.minValue ?? r.maxValue ?? r.targetValue]
    .filter(Boolean)
    .join(" ");
  return parts ? `${parts}${unit}` : r.remark || "—";
}

/**
 * 技术要求选择器 option 显示文本 = requirementLabel + model/grade/spec 维度注记
 * （批57/账 57①：F类/C类 同限值行渲染成相同选项，溯源可辨性损失——存限值文本
 * 不变，value 面仍走 requirementLabel，只改显示）。
 */
export function requirementOptionLabel(
  r: InspectionTechnicalRequirement,
  withStd = false,
): string {
  const base = requirementLabel(r);
  const dims = [r.model, r.grade, r.spec].filter(Boolean).map((s) => String(s).trim());
  // 标准号注记（2026-11-23）：候选集跨多标准时由 renderer 传 withStd——
  // 氯离子同限值行有 3 个标准给出，不带标准号则不可辨；单标准卡零视觉变化。
  if (withStd && r.judgmentStandardCode) dims.push(r.judgmentStandardCode);
  if (dims.length === 0) return base;
  return `${base}（${dims.join("·")}）`;
}

/**
 * 判定参照**只读回显**文本（2026-11-25 用户反馈「技术要求多了（P·O）」）：
 * 限值文本 +（候选跨多标准时）标准号注记，不带 model/grade/spec 维度注记——
 * 回显是归因镜像非候选选择，样品维度已由服务端选行消化，维度后缀是噪音
 * （option 注记仍是 requirementOptionLabel，候选消歧语义不变）。
 */
export function requirementEchoLabel(
  r: InspectionTechnicalRequirement,
  withStd = false,
): string {
  const base = requirementLabel(r);
  if (withStd && r.judgmentStandardCode) return `${base}（${r.judgmentStandardCode}）`;
  return base;
}
