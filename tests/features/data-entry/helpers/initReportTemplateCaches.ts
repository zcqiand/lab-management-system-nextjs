// B1 Phase3 9b：报告模板链测试的统一供数入口。
// reportTemplateSeed/Data 缓存改 SDK 异步装载后，测试用 shared/seeds 唯一源注入
// （loadSharedSeedCamel），不经 bundle JSON、不经网络——bundle 快照随 B1 Phase4 删除。
// Promise 记忆化：同文件多次调用只装载一次。
import {
  initReportTemplateData,
  type ReportTemplateDataInput,
} from "@/features/data-entry/reportTemplateData";
import type { ReportTemplateSeedInput } from "@/features/data-entry/reportTemplateSeed";
import { loadSharedSeedCamel } from "../../../helpers/shared-seeds";

let cached: Promise<void> | null = null;

export function initReportTemplateCaches(): Promise<void> {
  if (!cached) {
    const seed: ReportTemplateSeedInput = {
      parameters: loadSharedSeedCamel(
        "inspection_parameters",
      ) as ReportTemplateSeedInput["parameters"],
      techReqs: loadSharedSeedCamel(
        "inspection_technical_requirements",
      ) as ReportTemplateSeedInput["techReqs"],
    };
    const input: ReportTemplateDataInput = {
      reportNames: loadSharedSeedCamel(
        "inspection_report_names",
      ) as ReportTemplateDataInput["reportNames"],
      reportNameParameterLinks: loadSharedSeedCamel(
        "inspection_report_name_parameters",
      ) as ReportTemplateDataInput["reportNameParameterLinks"],
      seed,
    };
    cached = initReportTemplateData(input);
  }
  return cached;
}
