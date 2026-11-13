// 标准推导生成管线 · P3 参数界面 config 装配器（批C Task 7）。
// python 抽取端给扁平 A/B 档槽位，本模块按 templateKey 组装 slots 调卡模板函数
//（card-templates 十函数）——C 档工程键（field 键名/组件类型/列组装/showLabel）
// 全部由模板承载，装配器不猜任何键（spec §9）。
// 纯函数，无 IO 无 env。未知 templateKey / 必需槽位缺失 → throw fail-fast。

import {
  cementCompressCard,
  cementFlexuralCard,
  elongationCard,
  rebarBendCard,
  steelTensileCard,
  superRatioCard,
  weldingBendCard,
  weldingTensileCard,
  weightDeviationCard,
  yieldRatioCard,
} from "@/lib/standard-gen/card-templates";
import type { CandidateConfidence } from "@/lib/standard-gen/tech-req-gate";

/** python 抽取端契约：扁平 A/B 档槽位 + 术语锚 + 置信（Task 8 门消费 terms/confidence） */
export interface InterfaceCandidate {
  parameterCode: string;
  standardCode: string;
  interfaceCode: string;
  templateKey: string;
  label: string;
  /** 行名槽位（批F FT-1）：现行种子行 name；缺省 gate 回退 label */
  name?: string;
  /** 行描述槽位（批F FT-1）：现行种子行 description（算法链路文字）；缺省 gate 回退 name→label */
  description?: string;
  specimenCount: number;
  rows?: number;
  highlightMin?: number;
  loadsLabel?: string;
  options?: string[];
  diameter?: number;
  angleDefault?: number;
  resultDefault?: number | string;
  terms: { term: string; clause: string; sourcePage: number; sourceHash: string }[];
  confidence: CandidateConfidence;
  evidence: string;
}

type SlotsBuilder = (candidate: InterfaceCandidate) => unknown;

/** steel_tensile 系 rows 派生：retest 翻倍策略 = 2×specimenCount（card-templates 同规） */
function rowsOrThrow(candidate: InterfaceCandidate, fallback: number): number {
  if (candidate.rows !== undefined) return candidate.rows;
  if (!Number.isInteger(candidate.specimenCount) || candidate.specimenCount < 1) {
    throw new Error(
      `${candidate.interfaceCode}: rows 未给且 specimenCount 缺/非法——A 档缺源 fail-fast`,
    );
  }
  return fallback;
}

const BUILDERS: Record<string, SlotsBuilder> = {
  steel_tensile: (c) => {
    const loadsLabel = c.loadsLabel;
    if (!loadsLabel) throw new Error(`${c.interfaceCode}: steel_tensile 缺 loadsLabel`);
    return steelTensileCard({
      specimenCount: c.specimenCount,
      label: c.label,
      loadsLabel,
      highlightMin: c.highlightMin ?? 0,
      rows: rowsOrThrow(c, 2 * c.specimenCount),
    });
  },
  elongation: (c) =>
    elongationCard({
      specimenCount: c.specimenCount,
      label: c.label,
      rows: rowsOrThrow(c, 2 * c.specimenCount),
    }),
  elongation_agt: (c) =>
    elongationCard({
      specimenCount: c.specimenCount,
      label: c.label,
      variant: "agt",
      rows: rowsOrThrow(c, 2 * c.specimenCount),
    }),
  yield_ratio: (c) =>
    yieldRatioCard({
      specimenCount: c.specimenCount,
      label: c.label,
      rows: rowsOrThrow(c, 2 * c.specimenCount),
    }),
  super_ratio: (c) =>
    superRatioCard({
      specimenCount: c.specimenCount,
      label: c.label,
      rows: rowsOrThrow(c, 2 * c.specimenCount),
    }),
  rebar_bend: (c) => {
    const options = c.options;
    if (!options || options.length === 0) {
      throw new Error(`${c.interfaceCode}: rebar_bend 缺 options`);
    }
    return rebarBendCard({
      label: c.label,
      options,
      rows: rowsOrThrow(c, c.specimenCount),
    });
  },
  weight_deviation: (c) =>
    weightDeviationCard({
      label: c.label,
      rows: rowsOrThrow(c, 1),
    }),
  welding_tensile: (c) => {
    const loadsLabel = c.loadsLabel;
    if (!loadsLabel) throw new Error(`${c.interfaceCode}: welding_tensile 缺 loadsLabel`);
    return weldingTensileCard({
      label: c.label,
      loadsLabel,
      count: c.specimenCount,
      diameter: c.diameter ?? 0,
    });
  },
  welding_bend: (c) => {
    const options = c.options;
    if (!options || options.length === 0) {
      throw new Error(`${c.interfaceCode}: welding_bend 缺 options`);
    }
    if (typeof c.resultDefault !== "string") {
      throw new Error(`${c.interfaceCode}: welding_bend 缺 resultDefault(string)`);
    }
    return weldingBendCard({
      options,
      count: c.specimenCount,
      angleDefault: c.angleDefault ?? 90,
      resultDefault: c.resultDefault,
    });
  },
  // 水泥两键（批F Task 2）：count/params 为 GB/T 17671-2021 协议常数已在模板固化
  //（裁定 FT-2），装配器只透传 B 档语义词干 label；specimenCount 不消费。
  cement_compress: (c) => {
    if (!c.label) throw new Error(`${c.interfaceCode}: cement_compress 缺 label`);
    return cementCompressCard({ label: c.label });
  },
  cement_flexural: (c) => {
    if (!c.label) throw new Error(`${c.interfaceCode}: cement_flexural 缺 label`);
    return cementFlexuralCard({ label: c.label });
  },
};

/** 十一键映射十函数（elongation/elongation_agt 同落 elongationCard）；未知键查表 miss 由调用方 throw */
export const TEMPLATE_FAMILIES: Record<string, (slots: never) => unknown> =
  BUILDERS as Record<string, (slots: never) => unknown>;

/** 按 templateKey 组装 slots 调模板函数；未知 templateKey / 必需槽位缺失 → throw */
export function assembleInterfaceConfig(candidate: InterfaceCandidate): unknown {
  const builder = BUILDERS[candidate.templateKey];
  if (!builder) {
    throw new Error(`未知 templateKey: ${candidate.templateKey}`);
  }
  return builder(candidate);
}
