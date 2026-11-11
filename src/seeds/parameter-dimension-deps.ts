// 技术要求维度依赖声明（REQ-2026-038 T-5 方案 A，2026-11-11 人裁「先走 A」）。
// 依赖表 = 标准分析产物，逐条对回 GB 1499.2-2024 原文表：
//   表6 力学性能（屈服/抗拉/A/Agt/强屈比/超强比）只跟牌号——规格/等级必须空
//     （2026-11-11 人裁定，表6 PDF 原文为准；E 牌号 A=— 也归本门管辖之外，
//      本门只管维度，不管限值）。
//   表7 弯曲/反向弯曲 = 牌号 × 直径段（spec 是要求本身的一部分）。
//   表4 重量偏差 = 只有直径段，牌号必须空。
//   整个标准无 等级/型号/筛径 维度 → 全参数禁填。
// 方案 A：表写死在本模块（代码里的数据）。升级方案 B（搬进检测参数种子、
// 全家族共用）动 shared 契约，须人批——见 REQ-2026-038 §6/T-5。
// 未分析的标准不设门（声明必须来自标准分析，不是猜的）。

/** 维度字段名 → 行内键名（snake_case；camelCase 由 normalizeRow 折算） */
const DIM_KEYS: Record<string, [string, string]> = {
  brand: ["brand", "brand"],
  spec: ["spec", "spec"],
  grade: ["grade", "grade"],
  model: ["model", "model"],
  sieve: ["sieve", "sieve"],
};

/** GB 1499.2-2024：参数码 → 允许赋值的维度集合（缺省 = 无维度可填） */
const ALLOWED_14992: Record<string, string[]> = {
  "IP-0086": ["brand"], // 下屈服强度（表6）
  "IP-0087": ["brand"], // 抗拉强度（表6）
  "IP-0150": ["brand"], // 断后伸长率（表6；E 牌号 A=— 是限值面，非本门）
  "IP-0151": ["brand"], // 最大力下总延伸率（表6）
  "IP-0559": ["brand"], // 强屈比（表6，仅 E 牌号）
  "IP-0560": ["brand"], // 超强比（表6，仅 E 牌号）
  "IP-0152": ["brand", "spec"], // 反向弯曲（表7：牌号×直径段）
  "IP-0155": ["brand", "spec"], // 弯曲性能（表7）
  "IP-0153": ["spec"], // 重量偏差（表4：仅直径段，牌号必须空）
};

/** 整标准禁填维度：GB 1499.2 无 等级/型号/筛径 维度 */
const FORBIDDEN_ALL_14992 = ["grade", "model", "sieve"];

const STD_14992 = "GB 1499.2-2024";

function pick(row: Record<string, unknown>, snake: string, camel: string): unknown {
  return row[snake] ?? row[camel];
}

export interface DimensionViolation {
  row: string;
  reason: string;
}

/**
 * 校验技术要求行的维度赋值是否越维。只对已分析的标准设门
 * （现仅 GB 1499.2-2024）；其他标准不在门内，返回空。
 */
export function checkDimensionDeps(rows: Record<string, unknown>[]): string[] {
  const violations: string[] = [];
  for (const r of rows) {
    const std = String(pick(r, "judgment_standard_code", "judgmentStandardCode") ?? "");
    if (std !== STD_14992) continue;
    const param = String(
      pick(r, "inspection_parameter_code", "inspectionParameterCode") ?? "",
    );
    const obj = String(pick(r, "inspection_object_code", "inspectionObjectCode") ?? "");
    const rowLabel = `${obj} ${param} ${std}`;
    const allowed = ALLOWED_14992[param]; // 未声明依赖的参数不设维度门（undefined → 跳过）
    for (const [dim, [snake, camel]] of Object.entries(DIM_KEYS)) {
      const v = pick(r, snake, camel);
      if (v === null || v === undefined || v === "") continue;
      if (FORBIDDEN_ALL_14992.includes(dim)) {
        violations.push(`${rowLabel}: ${dim}=${v} 越维——${STD_14992} 无该维度，必须空`);
      } else if (allowed && !allowed.includes(dim)) {
        violations.push(
          `${rowLabel}: ${dim}=${v} 越维——该参数（标准分析）只允许 [${allowed.join(", ")}]`,
        );
      }
    }
  }
  return violations;
}
