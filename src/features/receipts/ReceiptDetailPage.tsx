import { useCallback, useEffect, useState } from "react";
import { PageLoading } from "@/components/app/page-loading";
import { useParams } from "next/navigation";
import type {
  InspectionParameter as TestParameter,
  InspectionReportName,
  InspectionStandard,
  SampleReceipt,
} from "@/api/endpoints/model";
import { flowStageLabel } from "@/features/flow-pipeline/flow-stages";
import { useI18n } from "@/i18n/use-i18n";
import {
  inspectionDictionaryListParameters,
  inspectionDictionaryListStandards,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import { reportNamesListReportNames } from "@/api/endpoints/report-names/report-names";
import { receiptsGetReceipt } from "@/api/endpoints/receipts/receipts";
import { ReceiptDetail } from "./ReceiptDetail";
import { ReportPreviewModal } from "@/features/data-entry/ReportPreviewModal";
import { paramLabel, categoryLabel, standardLabels } from "./detailLabels";
import { retestModeLabel } from "./retestMode";
import { pickI18n } from "@/i18n/pick-i18n";

// @entry M03.F09.I01
export function ReceiptDetailPage() {
  const { t, locale } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [receipt, setReceipt] = useState<SampleReceipt | null>(null);
  const [parameters, setParameters] = useState<TestParameter[]>([]);
  const [reportNames, setReportNames] = useState<InspectionReportName[]>([]);
  const [standards, setStandards] = useState<InspectionStandard[]>([]);
  // B6 加载态：首屏即视为加载中（首帧不渲染详情壳；refetch 时详情保持旧数据）
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const fetchReceipt = useCallback(async () => {
    if (!id) {
      // B6 修复 R1：loading 初值 true，id 缺失早退也必须落定，否则整页永久 PageLoading
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [receipt, paramRes, rnRes, stdRes] = await Promise.all([
        receiptsGetReceipt(id),
        inspectionDictionaryListParameters({ page: 1, pageSize: 1000 }),
        reportNamesListReportNames({ page: 1, pageSize: 200 }),
        inspectionDictionaryListStandards({ page: 1, pageSize: 500 }),
      ]);
      setReceipt(receipt);
      setParameters(paramRes.items ?? []);
      setReportNames(rnRes.items ?? []);
      setStandards(stdRes.items ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "loadFailed");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchReceipt();
  }, [fetchReceipt]);

  // B6 加载态：详情未到齐整页 PageLoading（替换原纯文本加载行）
  if (loading) return <PageLoading />;
  if (error)
    return (
      <div className="p-8 text-red-600">
        {error === "loadFailed" ? t("receiptDetail.loadFailed") : error}
      </div>
    );
  if (!receipt) return null;

  const paramLabels =
    receipt.testParameters?.map((c) => paramLabel(c, parameters)).join(", ") ?? "—";

  return (
    <div className="space-y-4" data-fn="M03.F09.I02">
      {/* 接样信息 —— 顺序与表单一致 */}
      <div className="bg-white rounded shadow p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-gray-700">
            {t("receiptDetail.title")}
          </h3>
          <div className="flex items-center gap-2">
            <button
              data-fn="M03.F09.I03"
              onClick={() => setPreviewOpen(true)}
              className="px-3 py-1 text-sm text-blue-600 hover:text-blue-700 border border-blue-300 rounded"
            >
              {t("receiptDetail.preview")}
            </button>
            <button
              onClick={() => window.history.back()}
              className="px-3 py-1 text-sm text-gray-500 hover:text-gray-700 border rounded"
            >
              {t("receiptDetail.close")}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-x-4 gap-y-1 text-sm">
          {/* 委托书信息 */}
          <div>
            <span className="text-gray-500">{t("receiptDetail.commissionCode")}</span>
            {receipt.commissionCode}
          </div>
          <div>
            <span className="text-gray-500">
              {t("receiptDetail.commissionRegisterCode")}
            </span>
            {receipt.commissionRegisterCode ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.commissionDate")}</span>
            {receipt.commissionDate}
          </div>
          <div>
            <span className="text-gray-500">
              {t("receiptDetail.commissionRegisterDate")}
            </span>
            {receipt.commissionRegisterDate ?? "—"}
          </div>
          {/* 从合同带出 */}
          <div>
            <span className="text-gray-500">{t("receiptDetail.projectName")}</span>
            {receipt.projectName ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.clientUnit")}</span>
            {pickI18n(receipt.clientUnit, receipt.clientUnitI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.buildingUnit")}</span>
            {pickI18n(receipt.buildingUnit, receipt.buildingUnitI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.supervisorUnit")}</span>
            {pickI18n(receipt.supervisorUnit, receipt.supervisorUnitI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.constructionUnit")}</span>
            {pickI18n(receipt.constructionUnit, receipt.constructionUnitI18n, locale) ||
              "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.witnessUnit")}</span>
            {pickI18n(receipt.witnessUnit, receipt.witnessUnitI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.witness")}</span>
            {pickI18n(receipt.witness, receipt.witnessI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.witnessPhone")}</span>
            {receipt.witnessPhone ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.inspector")}</span>
            {pickI18n(receipt.inspector, receipt.inspectorI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.inspectorPhone")}</span>
            {receipt.inspectorPhone ?? "—"}
          </div>
          {/* 取样信息 */}
          <div>
            <span className="text-gray-500">{t("receiptDetail.samplingLocation")}</span>
            {pickI18n(receipt.samplingLocation, receipt.samplingLocationI18n, locale) ||
              "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.receivedBy")}</span>
            {pickI18n(receipt.receivedBy, receipt.receivedByI18n, locale) || "—"}
          </div>
          {/* 报告类别 + 检测类别 */}
          <div>
            <span className="text-gray-500">{t("receiptDetail.reportCategory")}</span>
            {categoryLabel(receipt.categoryCode, reportNames)}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.testCategory")}</span>
            {pickI18n(receipt.testCategory, receipt.testCategoryI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.sampleSource")}</span>
            {pickI18n(receipt.sampleSource, receipt.sampleSourceI18n, locale) || "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.contractCode")}</span>
            {receipt.contractId}
          </div>
          {/* 判定/检测依据 + 参数 */}
          <div className="col-span-2">
            <span className="text-gray-500">{t("receiptDetail.judgmentBasis")}</span>
            {standardLabels(receipt.judgmentBasis, standards)}
          </div>
          <div className="col-span-2">
            <span className="text-gray-500">{t("receiptDetail.testingBasis")}</span>
            {standardLabels(receipt.testingBasis, standards)}
          </div>
          {/* 复验方式（2026-11-11 用户裁定「详情信息增加复验」） */}
          <div>
            <span className="text-gray-500">{t("receiptDetail.retestMode")}</span>
            {retestModeLabel(receipt.retestMode, t)}
          </div>
          <div className="col-span-4">
            <span className="text-gray-500">{t("receiptDetail.testParameters")}</span>
            {paramLabels}
          </div>
          {/* 流程信息 */}
          <div>
            <span className="text-gray-500">{t("receiptDetail.flowStatus")}</span>
            {flowStageLabel(receipt.flowStatus, t)}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.result")}</span>
            {receipt.result
              ? receipt.result === "pass"
                ? t("flow.result.pass")
                : t("flow.result.fail")
              : "—"}
          </div>
          {receipt.reportCode && (
            <div>
              <span className="text-gray-500">{t("receiptDetail.reportCode")}</span>
              {receipt.reportCode}
            </div>
          )}
          {receipt.assigneeName && (
            <div>
              <span className="text-gray-500">{t("receiptDetail.assignee")}</span>
              {receipt.assigneeName}
            </div>
          )}
          {receipt.plannedTestDate && (
            <div>
              <span className="text-gray-500">{t("receiptDetail.plannedTestDate")}</span>
              {receipt.plannedTestDate}
            </div>
          )}
          {/* 检测信息（数据录入环节维护） */}
          <div>
            <span className="text-gray-500">{t("receiptDetail.testEnvironment")}</span>
            {receipt.testEnvironment ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.mainEquipment")}</span>
            {receipt.mainEquipment ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.testOperator")}</span>
            {receipt.testOperator ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.originalRecordNo")}</span>
            {receipt.originalRecordNo ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.testStartDate")}</span>
            {receipt.testStartDate ?? "—"}
          </div>
          <div>
            <span className="text-gray-500">{t("receiptDetail.testEndDate")}</span>
            {receipt.testEndDate ?? "—"}
          </div>
          {receipt.remark && (
            <div className="col-span-4">
              <span className="text-gray-500">{t("receiptDetail.remark")}</span>
              {receipt.remark}
            </div>
          )}
        </div>
      </div>

      {/* 样品信息 + 检测数据 */}
      <ReceiptDetail
        receiptId={receipt.id}
        categoryCode={receipt.categoryCode}
        retestMode={receipt.retestMode}
      />

      {previewOpen && (
        <ReportPreviewModal
          open
          receipt={receipt}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}

export default ReceiptDetailPage;
