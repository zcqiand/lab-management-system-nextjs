import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";
import { useI18n } from "@/i18n/use-i18n";

/** 报告发放——流程线第六环节（flowStatus='issuance'）。仅走流程：提交=发放进入归档，退回批准。 */
export function ReportIssuePage() {
  const { t } = useI18n();
  return (
    // @entry M03.F07.I01
    // @entry M03.F07.I04
    <FlowStagePage
      title={t("report.issue.title")}
      stage="issuance"
      submitLabel={t("report.issue.submit")}
      dataFn="M03.F07.I01"
      filterDataFn="M03.F07.I04"
      viewDataFn="M03.F07.I02"
      actionDataFn="M03.F07.I05"
    />
  );
}

export default ReportIssuePage;
