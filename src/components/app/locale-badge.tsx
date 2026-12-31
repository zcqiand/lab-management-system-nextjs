// 语言只读徽标（2026-12-31 登录页减负，1.B㉒）：登录页不再放语言切换器，
// 只展示当前语言；选择发生在 saas 登录页（?locale= 随 authorize/回跳传过来）。
// 二轮布局返工（用户选底部元信息行）：inline 小徽标，与 backend 徽标同排。
"use client";

import { Globe } from "lucide-react";
import { LANGUAGE_NAMES } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";

export function LocaleBadge() {
  const { locale } = useI18n();
  return (
    <span
      data-testid="locale-badge"
      className="inline-flex items-center gap-1.5 text-xs text-slate-500"
    >
      <Globe className="h-3.5 w-3.5 text-slate-400" />
      <span>{LANGUAGE_NAMES[locale]}</span>
    </span>
  );
}
