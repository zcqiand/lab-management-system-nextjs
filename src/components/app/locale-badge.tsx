// 语言只读徽标（2026-12-31 登录页减负，1.B㉒）：登录页不再放语言切换器，
// 只展示当前语言；选择发生在 saas 登录页（?locale= 随 authorize/回跳传过来）。
"use client";

import { Globe } from "lucide-react";
import { LANGUAGE_NAMES } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";

export function LocaleBadge() {
  const { locale } = useI18n();
  return (
    <div
      data-testid="locale-badge"
      className="flex items-center gap-2 text-xs text-slate-600"
    >
      <Globe className="h-4 w-4 text-slate-500" />
      <span>{LANGUAGE_NAMES[locale]}</span>
    </div>
  );
}
