// REF 同名文件移植（类型引用改 @/ 别名）。
import type {
  ParamModelProps,
  TechnicalRequirementRow as InspectionTechnicalRequirement,
} from "@/features/data-entry/models/types";
import type { InspectionParameter } from "@/api/endpoints/model";

/** 参数界面预览的最小输入：一行参数界面（name + version + config）。 */
export interface PreviewInterfaceRow {
  name?: string;
  /** 卡头参数名覆盖（2026-11-18 用户裁定：卡头显示真实参数名——同界面多参数
   * （如 cement-flexural × IP-0555/0557）时界面名会让两卡一模一样）；缺省回界面名 */
  parameterName?: string;
  version?: number;
  config?: Record<string, unknown> | null;
}

/**
 * 为「参数界面预览」构造确定性 mock 录入卡入参：
 * - 合成一个占位参数（名称取界面名）；
 * - 给一条已核验技术要求（≥400），让自动评定路径也被渲染；
 * - readOnly=true + onChange noop：纯展示，不落库。
 * 确定性（不含随机/时间），便于快照与测试稳定。
 */
export function buildPreviewProps(row: PreviewInterfaceRow): ParamModelProps {
  const cfg = (row.config ?? undefined) as Record<string, unknown> | undefined;
  const name = row.parameterName ?? row.name ?? "预览参数";
  const parameter: InspectionParameter = {
    id: "PREVIEW",
    code: "PREVIEW",
    name,
    rawName: name,
    canonicalName: name,
    aliases: [],
    unit: typeof cfg?.unit === "string" ? (cfg.unit as string) : undefined,
    sourceType: "official",
    sortOrder: 1,
    createdAt: "",
    updatedAt: "",
  } as InspectionParameter;
  const techReq: InspectionTechnicalRequirement = {
    id: "preview-req",
    // 纯预览 mock（不落库）；tenantId 用种子域字面量占位，非运行时身份兜底
    tenantId: "TENANT-001",
    inspectionObjectCode: "PREVIEW",
    inspectionParameterCode: "PREVIEW",
    judgmentStandardCode: "GB/T 228.1-2021",
    valueType: "numeric",
    comparison: "≥",
    minValue: 400,
    judgmentMode: "automatic",
    verificationStatus: "verified",
    sortOrder: 1,
    createdAt: "",
    updatedAt: "",
  } as InspectionTechnicalRequirement;
  return {
    parameter,
    record: undefined,
    sampleId: "preview-sample",
    standards: [],
    stdParams: [],
    techReqs: [techReq],
    config: cfg,
    crossRecord: undefined,
    onChange: () => {},
    readOnly: true,
  };
}
