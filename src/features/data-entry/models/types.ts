import type {
  InspectionParameter,
  InspectionStandard,
  StandardParameterLink,
  TechnicalRequirement,
  TestRecord,
} from "@/api/endpoints/model";
import type { CalcSampleContext } from "@/api/endpoints/model/calcSampleContext";

/**
 * 契约 TechnicalRequirement 不含 id，但 lab 后端 list 响应会附加派生 id
 * （fixtures-runtime 的 techReqId：`tr-<obj>-<param>-<std>`）。
 * 数据录入/详情页的「技术要求」选择器依赖该字段（requirement 以文本上报，ADR-0056），
 * 故在此对契约镜像做本地扩展（不改 shared 契约，ADR-0029）。
 */
export type TechnicalRequirementRow = TechnicalRequirement & { id: string };

/** 原 @/types/inspection InspectionStandardParameter 的迁移别名：
 * 契约 StandardParameterLink 只有双 code（无 id/createdAt），消费方只用这两个字段。 */
export type InspectionStandardParameter = StandardParameterLink;

/**
 * 钢筋力学性能「比值卡」（强屈比/超强比）跨记录联立入参：
 * 强屈比[i] = tensileStrengths[i] / yieldStrengths[i]；
 * 超强比[i] = yieldStrengths[i] / specStandardYield（标准屈服值 = IP-0086 技术要求 minValue）。
 * 由 EntryModal 从同一样品已保存的 IP-0087/IP-0086 记录 + 技术要求解析而来；缺值时卡片回退手动录入。
 */
export interface CrossRecordInput {
  tensileStrengths?: number[];
  yieldStrengths?: number[];
  specStandardYield?: number;
}

/**
 * formula 合成卡（挂账 58，2026-11-19 人裁三决定）的跨参数求值入参：
 * formula 串 SSOT=calc 行（algorithm_type=formula），ident 键=IP 码（人裁 ①）；
 * crossValues=同报告内被引用参数的当前实测值（缺=undefined，禁兜 0）。
 */
export interface FormulaInput {
  formula: string;
  crossValues: Record<string, number | undefined>;
}

/** 动态表单渲染器（ADR-0056）的统一契约。组件只渲染 + 上报改动，不直接 fetch / 不落库。 */
export interface ParamModelProps {
  parameter: InspectionParameter;
  record: TestRecord | undefined;
  /** 当前选中的样品 id——区分不同样品的本地状态（跨样品串台防护）。 */
  sampleId: string;
  /**
   * 当前样品规格原文（samples.specification，如 "Φ8"）。表格 readonly 列
   * （source: "sample.specification"）由此解析预填（2026-11-10 人裁：
   * 公称直径不再手输）。
   */
  sampleSpecification?: string;
  standards: InspectionStandard[];
  stdParams: InspectionStandardParameter[];
  techReqs: TechnicalRequirementRow[];
  /** 表单结构 schema（ParamInterface.config）；缺失/解析失败 → 通用采集卡回退。 */
  config: Record<string, unknown> | undefined;
  /** 比值卡（强屈比/超强比）的跨记录联立入参；非比值卡忽略。 */
  crossRecord?: CrossRecordInput;
  /** formula 合成卡（挂账 58）的跨参数求值入参；未接线卡忽略（REGISTRY 透传回退）。 */
  formulaInput?: FormulaInput;
  /**
   * evaluate 查找式目标（2026-11-24 spec 裁定 1/2/3 + 2026-11-25 人裁双标准
   * 解耦）：判定依据标准码（必带——tech_req 选行键，rules 缺省 400）+ 检测依据
   * 标准码（可空——calc_methods 选行键，空 ⇒ 服务端按参数兜底选行）+ 样品
   * 属性上下文（brand/grade/spec/model）。renderer 组 evaluate 请求时带上——
   * 服务端按 param+testingStandardCode 选 calc_methods 行、读公式/守卫旗标、
   * 按 judgmentStandardCode+sample 过滤 techReq 行。judgmentStandardCode 空 ⇒
   * 不发求值请求（无判据⇒无判定）。数组装配由 DataEntryPage 完成
   * （receipt.judgment_basis/testing_basis 为 jsonb 数组）。
   */
  evaluateTarget?: {
    judgmentStandardCode: string;
    testingStandardCode?: string;
    sample?: CalcSampleContext;
  };
  /** 把改动上报给父组件（EntryModal）合并入 dirty 缓冲，由保存按钮统一落库。 */
  onChange: (patch: Partial<TestRecord>) => void;
  /**
   * 只读模式（详情页「检测数据」用）：
   * - true：所有输入/select 灰化 + onChange 被吞掉
   * - 默认 false（数据录入弹窗）
   */
  readOnly?: boolean;
}
