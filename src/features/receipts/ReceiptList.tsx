// M03.F01 接样管理——锚位 2026-12-05 人裁批 REQ-2026-043 重排：新建=I03（创建）、
// 编辑=I04（更新）、删除=I05（删除）、过滤器=I11（接样三态过滤器新树行；
// 原 I02 详情/I06 流程历史假锚退役，I02 真消费面=ReceiptDetailPage M03.F09.I01）。
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useContractStore } from "@/state/contractStore";
import { useI18n } from "@/i18n/use-i18n";
import { ReceiptFormModal, type ReceiptFormValues } from "./ReceiptFormModal";
import { ConfirmModal } from "@/components/ConfirmModal";
import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";
import type { SampleReceipt } from "@/api/endpoints/model";
import {
  receiptsCreateReceipt,
  receiptsDeleteReceipt,
  receiptsUpdateReceipt,
} from "@/api/endpoints/receipts/receipts";

/** axios 错误取人话（toast 文案面）：Error 优先，其余 String 化兜底。 */
function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

/** 接样管理——流程线第一环节（flowStatus='receiving'）。
 * 显示接样中的接样单，可新建/编辑/删除；提交后进入任务安排。已提交的单不可编辑/删除。 */
function ReceiptRowActions({
  receipt,
  onEdit,
  onDelete,
}: {
  receipt: SampleReceipt;
  onEdit: (r: SampleReceipt) => void;
  onDelete: (r: SampleReceipt) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <button
        onClick={() => onEdit(receipt)}
        data-fn="M03.F01.I04"
        className="px-2 py-1 text-blue-600 hover:underline"
      >
        {t("common.edit")}
      </button>
      <button
        onClick={() => onDelete(receipt)}
        data-fn="M03.F01.I05"
        className="px-2 py-1 text-red-600 hover:underline"
      >
        {t("common.delete")}
      </button>
    </>
  );
}

export function ReceiptList() {
  const { t } = useI18n();
  const {
    list: contracts,
    loading: contractsLoading,
    fetchContracts,
  } = useContractStore();
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<SampleReceipt | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SampleReceipt | null>(null);
  const [deleting, setDeleting] = useState(false);
  const refreshRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (contracts.length === 0) {
      fetchContracts({ page: 1, pageSize: 100 });
    }
  }, [contracts.length, fetchContracts]);

  const handleSubmit = async (values: ReceiptFormValues) => {
    setSubmitting(true);
    try {
      const payload = {
        contractId: values.contractId,
        categoryCode: values.categoryCode,
        commissionCode: values.commissionCode,
        commissionDate: values.commissionDate,
        projectName: values.projectName,
        clientUnit: values.clientUnit,
        buildingUnit: values.buildingUnit,
        supervisorUnit: values.supervisorUnit,
        constructionUnit: values.constructionUnit,
        witnessUnit: values.witnessUnit,
        samplingLocation: values.samplingLocation,
        witness: values.witness,
        witnessPhone: values.witnessPhone,
        inspector: values.inspector,
        inspectorPhone: values.inspectorPhone,
        receivedBy: values.receivedBy,
        sampleSource: values.sampleSource,
        testCategory: values.testCategory,
        retestMode: values.retestMode,
        judgmentBasis: values.judgmentBasis,
        testingBasis: values.testingBasis,
        testParameters: values.testParameters,
        remark: values.remark,
      };
      if (formMode === "create") {
        const created = await receiptsCreateReceipt(payload);
        setFormMode("edit");
        setEditing(created);
      } else if (editing) {
        await receiptsUpdateReceipt(editing.id, payload);
        setFormOpen(false);
      }
      await refreshRef.current?.();
    } catch (e) {
      // 2026-12-05 人裁 UX 缺口修复：保存失败须有反馈（基线 try/finally 无
      // catch → 静默）；弹窗不关留原态，用户可改后重试。react 同批镜像
      // （react 侧测试钉 toast spy，receiptsList.dom.test 保存/删除失败用例）。
      toast.error(t("receipts.saveFailed", { message: errMsg(e) }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await receiptsDeleteReceipt(deleteTarget.id);
      setDeleteTarget(null);
      await refreshRef.current?.();
    } catch (e) {
      // 同上：删除失败 toast 反馈，确认弹窗留原态可重试。
      toast.error(t("receipts.deleteFailed", { message: errMsg(e) }));
    } finally {
      setDeleting(false);
    }
  };

  const toolbarAction = useCallback(
    (refresh: () => Promise<void>) => {
      refreshRef.current = refresh;
      return (
        <button
          onClick={() => {
            setFormMode("create");
            setEditing(null);
            setFormOpen(true);
          }}
          data-fn="M03.F01.I03"
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
        >
          {t("receipts.new")}
        </button>
      );
    },
    [t],
  );

  const rowActions = useCallback(
    (r: SampleReceipt) => {
      if (r.flowStatus === "receiving") {
        return (
          <ReceiptRowActions
            receipt={r}
            onEdit={(r) => {
              setFormMode("edit");
              setEditing(r);
              setFormOpen(true);
            }}
            onDelete={setDeleteTarget}
          />
        );
      }
      return <span className="text-gray-400 text-xs">{t("receipts.submitted")}</span>;
    },
    [t],
  );

  return (
    // @entry M03.F01.I01
    // @entry M03.F01.I11
    <>
      <FlowStagePage
        title={t("receipts.title")}
        stage="receiving"
        submitLabel={t("common.submit")}
        dataFn="M03.F01.I01"
        filterDataFn="M03.F01.I11"
        toolbar={toolbarAction}
        rowActions={rowActions}
      />

      <ReceiptFormModal
        open={formOpen}
        mode={formMode}
        initialValues={editing ?? undefined}
        contracts={contracts}
        contractsLoading={contractsLoading}
        onSubmit={handleSubmit}
        onCancel={() => setFormOpen(false)}
        loading={submitting}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={t("receipts.deleteTitle")}
        message={t("receipts.deleteConfirm", {
          code: deleteTarget?.commissionCode ?? "",
        })}
        confirmText={t("common.confirm")}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

export default ReceiptList;
