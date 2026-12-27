"use client";
// REF 同名组件移植（ADR-0056：registry/componentPath 退役，预览改为渲染 DynamicFormRenderer 只读视图）。
import { useState } from "react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import { buildPreviewProps, type PreviewInterfaceRow } from "./previewSampleMock";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";

/**
 * 界面预览弹窗：按行的 config schema 渲染动态表单渲染器，
 * 只读 + mock 单样品 + 1 条技术要求。让维护者在配置界面时直接看到表单长什么样。
 * 缺省形状 = 参数界面预览（M06.F08.I06）；样品界面（M06.F09.I02，REQ-2026-042）
 * 经 fnId/label 泛化复用同一渲染面。
 */
export function ParamInterfacePreviewModal({
  row,
  onClose,
  fnId = "M06.F08.I06",
  label,
}: {
  row: PreviewInterfaceRow;
  onClose: () => void;
  /** data-fn 锚点（调用方功能树 ID） */
  fnId?: string;
  /** 界面类型名（标题回退 + aria-label 前缀，如「参数界面」/「样品界面」） */
  label?: string;
}) {
  const { t } = useI18n();
  const labelText = label ?? t("preview.paramLabel");
  const props = buildPreviewProps(row);
  // 标题栏拖拽（2026-11-18 用户需求）+ 最大化/恢复（2026-11-27 用户需求）
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);
  // 刷新钮（2026-11-27 统一对话框头）：key bump 重挂渲染器——静态 mock 预览回到初始形状
  const [renderTick, setRenderTick] = useState(0);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("preview.paramAria", { label: labelText })}
      data-fn={fnId}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
    >
      <div
        style={panelStyle}
        className={`bg-white shadow-xl w-full p-5 flex flex-col space-y-3 ${
          maximized
            ? "h-full max-h-full max-w-none rounded-none"
            : "rounded-lg max-w-4xl max-h-[85vh]"
        }`}
      >
        <div
          onPointerDown={onHeaderPointerDown}
          className="flex items-center justify-between cursor-move select-none shrink-0"
        >
          <h3 className="text-lg font-semibold">
            {t("preview.title", { name: row.name ?? labelText })}
            <span className="ml-2 font-mono text-xs text-gray-500">
              v{row.version ?? 1}
            </span>
          </h3>
          <DialogHeaderActions
            onClose={onClose}
            maximized={maximized}
            onToggleMaximize={toggleMaximize}
            onRefresh={() => setRenderTick((n) => n + 1)}
          />
        </div>
        {/* 内容区自滚，标题栏/底栏固定（2026-11-27 用户反馈：滚动条只滚内容不滚标题栏） */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3">
          <div className="pointer-events-none" key={renderTick}>
            <DynamicFormRenderer {...props} />
          </div>
        </div>
        <div className="flex justify-end pt-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-sm border rounded hover:bg-gray-100"
          >
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ParamInterfacePreviewModal;
