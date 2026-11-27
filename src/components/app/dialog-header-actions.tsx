"use client";
// 对话框标题栏右侧按钮组（2026-11-27 用户需求）：刷新（可选）+ 最大化/恢复 + 关闭。
// 图标统一 lucide——此前 DataEntryPage 刷新是 lucide 16px、关闭是文本
// ×（text-xl），两种实现并排尺寸不齐（2026-11-27 用户报「刷新图标明显比 X 大」）。
// 命中盒统一 h-6 w-6 居中；刷新/最大化 16px，关闭 X 18px（X 字形留白多——14/16
// 用户看都偏小，2026-11-27 逐级试到 18）。
import { Maximize2, Minimize2, RefreshCw, X } from "lucide-react";

const BTN =
  "inline-flex h-6 w-6 items-center justify-center text-gray-400 hover:text-gray-700";

export function DialogHeaderActions({
  onClose,
  maximized,
  onToggleMaximize,
  onRefresh,
  refreshDisabled,
  refreshFnId,
}: {
  onClose: () => void;
  maximized: boolean;
  onToggleMaximize: () => void;
  /** 可选刷新钮（数据录入工作区等需要手刷的场景，2026-11-24 WS-2026-F0003 先例） */
  onRefresh?: () => void;
  refreshDisabled?: boolean;
  /** 刷新钮 data-fn（沿用调用方既有功能行） */
  refreshFnId?: string;
}) {
  return (
    <div className="flex items-center gap-1">
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshDisabled}
          aria-label="刷新数据"
          title="刷新数据"
          data-fn={refreshFnId}
          className={`${BTN} disabled:opacity-40 disabled:hover:text-gray-400`}
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={onToggleMaximize}
        aria-label={maximized ? "恢复" : "最大化"}
        title={maximized ? "恢复" : "最大化"}
        className={BTN}
      >
        {maximized ? (
          <Minimize2 size={16} aria-hidden="true" />
        ) : (
          <Maximize2 size={16} aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="关闭"
        title="关闭"
        className={BTN}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
