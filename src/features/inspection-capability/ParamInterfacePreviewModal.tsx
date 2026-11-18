"use client";
// REF 同名组件移植（ADR-0056：registry/componentPath 退役，预览改为渲染 DynamicFormRenderer 只读视图）。
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import { buildPreviewProps, type PreviewInterfaceRow } from "./previewSampleMock";
import { useDialogDrag } from "@/hooks/use-dialog-drag";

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
  label = "参数界面",
}: {
  row: PreviewInterfaceRow;
  onClose: () => void;
  /** data-fn 锚点（调用方功能树 ID） */
  fnId?: string;
  /** 界面类型名（标题回退 + aria-label 前缀，如「参数界面」/「样品界面」） */
  label?: string;
}) {
  const props = buildPreviewProps(row);
  // 标题栏拖拽（2026-11-18 用户需求）
  const { panelStyle, onHeaderPointerDown } = useDialogDrag();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${label}预览`}
      data-fn={fnId}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
    >
      <div
        style={panelStyle}
        className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 space-y-3 max-h-[85vh] overflow-y-auto"
      >
        <div
          onPointerDown={onHeaderPointerDown}
          className="flex items-center justify-between cursor-move select-none"
        >
          <h3 className="text-lg font-semibold">
            预览 — {row.name ?? label}
            <span className="ml-2 font-mono text-xs text-gray-500">
              v{row.version ?? 1}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="text-gray-400 hover:text-gray-700 text-xl"
          >
            ×
          </button>
        </div>
        <p className="text-xs text-gray-500">
          只读预览（mock 单样品 + 示例技术要求）；实际录入以数据录入页为准。
        </p>
        <div className="pointer-events-none">
          <DynamicFormRenderer {...props} />
        </div>
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-sm border rounded hover:bg-gray-100"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

export default ParamInterfacePreviewModal;
