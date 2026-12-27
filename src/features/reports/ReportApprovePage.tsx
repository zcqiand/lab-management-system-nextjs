import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";
import { useI18n } from "@/i18n/use-i18n";

/** 报告批准——流程线第五环节（flowStatus='approval'）。仅走流程：提交=批准进入发放，退回审核。 */
export function ReportApprovePage() {
  const { t } = useI18n();
  return (
    // @entry M03.F06.I01
    // @entry M03.F06.I04
    <FlowStagePage
      title={t("report.approve.title")}
      stage="approval"
      submitLabel={t("report.approve.submit")}
      dataFn="M03.F06.I01"
      filterDataFn="M03.F06.I04"
      viewDataFn="M03.F06.I02"
      actionDataFn="M03.F06.I05"
    />
  );
}

export default ReportApprovePage;
