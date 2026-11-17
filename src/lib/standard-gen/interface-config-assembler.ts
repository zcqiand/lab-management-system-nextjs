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
  /** A 档：表格行数（六 table 族必传，语料锚直读；Phase 3 起不再从 calc 行
   * specimen_count 派生——retest 翻倍策略由抽取端展开成显式 rows） */
  rows?: number;
  /** A 档：series 试件数（welding 两族必传，语料锚直读） */
  count?: number;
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

/** 六 table 族 rows 直读：rows 必传（语料锚直读，无派生回退）——缺/非法 fail-fast */
function rowsOrThrow(candidate: InterfaceCandidate): number {
  const rows = candidate.rows;
  // typeof 守卫先行收窄（Number.isInteger 非 TS 类型谓词，单独用收窄不了 undefined）
  if (typeof rows !== "number" || !Number.isInteger(rows) || rows < 1) {
    throw new Error(
      `${candidate.interfaceCode}: rows 缺/非法——A 档语料锚直读必传（Phase 3 起无 calc 行派生回退）`,
    );
  }
  return rows;
}

/** welding 两族 count 直读：series 试件数必传——缺/非法 fail-fast */
function countOrThrow(candidate: InterfaceCandidate): number {
  const count = candidate.count;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1) {
    throw new Error(`${candidate.interfaceCode}: count 缺/非法——A 档语料锚直读必传`);
  }
  return count;
}

const BUILDERS: Record<string, SlotsBuilder> = {
  steel_tensile: (c) => {
    const loadsLabel = c.loadsLabel;
    if (!loadsLabel) throw new Error(`${c.interfaceCode}: steel_tensile 缺 loadsLabel`);
    return steelTensileCard({
      label: c.label,
      loadsLabel,
      highlightMin: c.highlightMin ?? 0,
      rows: rowsOrThrow(c),
    });
  },
  elongation: (c) =>
    elongationCard({
      label: c.label,
      rows: rowsOrThrow(c),
    }),
  elongation_agt: (c) =>
    elongationCard({
      label: c.label,
      variant: "agt",
      rows: rowsOrThrow(c),
    }),
  yield_ratio: (c) =>
    yieldRatioCard({
      label: c.label,
      rows: rowsOrThrow(c),
    }),
  super_ratio: (c) =>
    superRatioCard({
      label: c.label,
      rows: rowsOrThrow(c),
    }),
  rebar_bend: (c) => {
    const options = c.options;
    if (!options || options.length === 0) {
      throw new Error(`${c.interfaceCode}: rebar_bend 缺 options`);
    }
    return rebarBendCard({
      label: c.label,
      options,
      rows: rowsOrThrow(c),
    });
  },
  weight_deviation: (c) =>
    weightDeviationCard({
      label: c.label,
      rows: rowsOrThrow(c),
    }),
  welding_tensile: (c) => {
    const loadsLabel = c.loadsLabel;
    if (!loadsLabel) throw new Error(`${c.interfaceCode}: welding_tensile 缺 loadsLabel`);
    return weldingTensileCard({
      label: c.label,
      loadsLabel,
      count: countOrThrow(c),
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
      count: countOrThrow(c),
      angleDefault: c.angleDefault ?? 90,
      resultDefault: c.resultDefault,
    });
  },
  // 水泥两键（批F Task 2）：count/params 为 GB/T 17671-2021 协议常数已在模板固化
  //（裁定 FT-2），装配器只透传 B 档语义词干 label。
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
