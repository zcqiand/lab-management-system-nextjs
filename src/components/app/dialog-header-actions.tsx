"use client";
// 对话框标题栏右侧按钮组（2026-11-27 用户需求）：刷新（可选）+ 最大化/恢复 + 关闭。
// 图标统一 lucide——此前 DataEntryPage 刷新是 lucide 16px、关闭是文本
// ×（text-xl），两种实现并排尺寸不齐（2026-11-27 用户报「刷新图标明显比 X 大」）。
// 命中盒统一 h-6 w-6 居中；刷新/最大化 14px、关闭 X 18px（2026-11-27 用户裁定终值：
// 刷新/最大化字形留白多走 14，X 字形占满走 18——14/16 全同 px、全 16、16+18 三档试出）。
import { Maximize2, Minimize2, Printer, RefreshCw, X } from "lucide-react";
import { useI18n } from "@/i18n/use-i18n";

const BTN =
  "inline-flex h-6 w-6 items-center justify-center text-gray-400 hover:text-gray-700";

export function DialogHeaderActions({
  onClose,
  maximized,
  onToggleMaximize,
  onRefresh,
  refreshDisabled,
  refreshFnId,
  onPrint,
}: {
  onClose: () => void;
  maximized: boolean;
  onToggleMaximize: () => void;
  /** 可选刷新钮（数据录入工作区等需要手刷的场景，2026-11-24 WS-2026-F0003 先例） */
  onRefresh?: () => void;
  refreshDisabled?: boolean;
  /** 刷新钮 data-fn（沿用调用方既有功能行） */
  refreshFnId?: string;
  /** 可选打印钮（报告预览等需要打印的场景；2026-11-30 用户反馈：底部 footer 退役，
   *  打印走标题栏——与关闭钮并排，maximize 之后 close 之前） */
  onPrint?: () => void;
}) {
  const { t } = useI18n();
  const maxLabel = maximized ? t("common.restore") : t("common.maximize");
  return (
    <div className="flex items-center gap-1">
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshDisabled}
          aria-label={t("common.refreshData")}
          title={t("common.refreshData")}
          data-fn={refreshFnId}
          className={`${BTN} disabled:opacity-40 disabled:hover:text-gray-400`}
        >
          <RefreshCw size={14} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={onToggleMaximize}
        aria-label={maxLabel}
        title={maxLabel}
        className={BTN}
      >
        {maximized ? (
          <Minimize2 size={14} aria-hidden="true" />
        ) : (
          <Maximize2 size={14} aria-hidden="true" />
        )}
      </button>
      {onPrint && (
        <button
          type="button"
          onClick={onPrint}
          aria-label={t("common.print")}
          title={t("common.print")}
          className={BTN}
        >
          <Printer size={14} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label={t("common.close")}
        title={t("common.close")}
        className={BTN}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
