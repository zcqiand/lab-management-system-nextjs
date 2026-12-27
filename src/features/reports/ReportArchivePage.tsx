import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";
import { useI18n } from "@/i18n/use-i18n";

/** 报告归档——流程线最后环节（flowStatus='archived'）。提交后流程结束（已归档），可退回发放。 */
export function ReportArchivePage() {
  const { t } = useI18n();
  return (
    // @entry M03.F08.I01
    // @entry M03.F08.I04
    <FlowStagePage
      title={t("report.archive.title")}
      stage="archived"
      submitLabel={t("report.archive.submit")}
      dataFn="M03.F08.I01"
      filterDataFn="M03.F08.I04"
      viewDataFn="M03.F08.I02"
      actionDataFn="M03.F08.I05"
    />
  );
}

export default ReportArchivePage;
