import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";
import { useI18n } from "@/i18n/use-i18n";

/** 报告审核——流程线第四环节（flowStatus='review'）。仅走流程：提交=审核通过进入批准，退回数据录入。 */
export function ReportReviewPage() {
  const { t } = useI18n();
  return (
    // @entry M03.F05.I01
    // @entry M03.F05.I04
    <FlowStagePage
      title={t("report.review.title")}
      stage="review"
      submitLabel={t("report.review.submit")}
      dataFn="M03.F05.I01"
      filterDataFn="M03.F05.I04"
      viewDataFn="M03.F05.I02"
      actionDataFn="M03.F05.I07"
    />
  );
}

export default ReportReviewPage;
