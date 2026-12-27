import { useCallback, useState } from "react";
import { toast } from "sonner";
import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";
import { ConfirmModal } from "@/components/ConfirmModal";
import type { SampleReceipt } from "@/api/endpoints/model";
import { receiptsAssignTask } from "@/api/endpoints/receipts/receipts";
import { useI18n } from "@/i18n/use-i18n";

/** axios 错误取人话（toast 文案面）：Error 优先，其余 String 化兜底。 */
function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

/** 任务安排——流程线第二环节（flowStatus='task_assignment'）。
 * 为接样单指定检测人员与计划检测日期；提交（支持批量）后进入「数据录入」；
 * 可退回「接样」；已提交的可由提交人撤回。
 * 任务信息直接记录在接样单（assigneeId/assigneeName/plannedTestDate），无独立任务表。
 */
function AssignButton({
  receipt,
  onAssign,
  refresh,
}: {
  receipt: SampleReceipt;
  onAssign: (r: SampleReceipt, refresh: () => Promise<void>) => void;
  refresh: () => Promise<void>;
}) {
  const { t } = useI18n();
  return (
    <button
      onClick={() => onAssign(receipt, refresh)}
      data-fn="M03.F02.I01"
      className="px-2 py-1 text-purple-600 hover:underline"
    >
      {t("task.assign")}
    </button>
  );
}

/** 任务取消——M03.F02.I03：清空 assigneeName/assigneeId/plannedTestDate，回到未分配态 */
function CancelButton({
  receipt,
  onCancel,
  refresh,
}: {
  receipt: SampleReceipt;
  onCancel: (r: SampleReceipt, refresh: () => Promise<void>) => Promise<void>;
  refresh: () => Promise<void>;
}) {
  const { t } = useI18n();
  return (
    <button
      // @entry M03.F02.I03 任务取消（已安排的接样单「取消任务」按钮，清空 assignee + plannedTestDate）
      onClick={() => onCancel(receipt, refresh)}
      data-fn="M03.F02.I03"
      className="px-2 py-1 text-red-600 hover:underline"
    >
      {t("task.cancel")}
    </button>
  );
}

export function TaskAssignmentPage() {
  const { t } = useI18n();
  const [target, setTarget] = useState<SampleReceipt | null>(null);
  const [assigneeName, setAssigneeName] = useState("");
  const [plannedTestDate, setPlannedTestDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshAfterSave, setRefreshAfterSave] = useState<(() => Promise<void>) | null>(
    null,
  );

  const openAssign = (r: SampleReceipt, refresh: () => Promise<void>) => {
    setTarget(r);
    setAssigneeName(r.assigneeName ?? "");
    setPlannedTestDate(r.plannedTestDate ?? new Date().toISOString().split("T")[0] ?? "");
    setRefreshAfterSave(() => refresh);
  };

  const cancelAssignment = useCallback(
    async (r: SampleReceipt, refresh: () => Promise<void>) => {
      // 任务字段走契约专用端点 PUT /api/receipts/{id}/task
      // （UpdateSampleReceiptRequest 不含 assignee* 字段）
      try {
        await receiptsAssignTask(r.id, {
          assigneeName: "",
        });
        await refresh();
      } catch (e) {
        // 2026-12-05 人裁 UX 缺口修复：直动作失败须有反馈（基线无 catch 静默）；
        // 行保持已安排态可重试。react 同批镜像（taskAssignmentList.dom.test）。
        toast.error(t("task.cancelFailed", { message: errMsg(e) }));
      }
    },
    [t],
  );

  const rowAction = useCallback(
    (r: SampleReceipt, refresh: () => Promise<void>) => (
      <>
        <AssignButton receipt={r} onAssign={openAssign} refresh={refresh} />
        {r.assigneeName && (
          <CancelButton receipt={r} onCancel={cancelAssignment} refresh={refresh} />
        )}
      </>
    ),
    [cancelAssignment],
  );

  const handleSave = async () => {
    if (!target) return;
    setSaving(true);
    try {
      await receiptsAssignTask(target.id, {
        assigneeName: assigneeName.trim(),
        assigneeId: assigneeName.trim() ? `u-${assigneeName.trim()}` : undefined,
        plannedTestDate,
      });
      setTarget(null);
      await refreshAfterSave?.();
    } catch (e) {
      // 2026-12-05 人裁 UX 缺口修复：保存失败须有反馈（基线 try/finally 无
      // catch → 静默）；弹窗不关留原态可重试。
      toast.error(t("task.saveFailed", { message: errMsg(e) }));
    } finally {
      setSaving(false);
    }
  };

  return (
    // @entry M03.F02.I01
    // @entry M03.F02.I04
    <>
      <FlowStagePage
        title={t("task.title")}
        stage="task_assignment"
        dataFn="M03.F02.I01"
        filterDataFn="M03.F02.I04"
        extraColumns={[
          {
            header: t("task.assignee"),
            // || 而非 ??：取消任务后 assigneeName=""（空串非 nullish），
            // ?? 不回退 → 单元格空白（2026-12-05 人裁两仓同批修正）
            render: (r) =>
              r.assigneeName || (
                <span className="text-gray-400">{t("task.unassigned")}</span>
              ),
          },
          {
            header: t("task.plannedDate"),
            render: (r) => r.plannedTestDate ?? <span className="text-gray-400">—</span>,
          },
        ]}
        rowActions={rowAction}
      />

      <ConfirmModal
        open={target !== null}
        title={t("task.dialogTitle", { code: target?.commissionCode ?? "" })}
        danger={false}
        message={
          <div className="space-y-3 text-left text-sm">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {t("task.assignee")}
              </label>
              <input
                value={assigneeName}
                onChange={(e) => setAssigneeName(e.target.value)}
                placeholder={t("task.assigneePlaceholder")}
                className="w-full border rounded px-2 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {t("task.plannedDate")}
              </label>
              <input
                type="date"
                value={plannedTestDate}
                onChange={(e) => setPlannedTestDate(e.target.value)}
                className="w-full border rounded px-2 py-1.5 text-sm"
              />
            </div>
          </div>
        }
        confirmText={t("common.save")}
        loading={saving}
        onConfirm={handleSave}
        onCancel={() => setTarget(null)}
      />
    </>
  );
}

export default TaskAssignmentPage;
