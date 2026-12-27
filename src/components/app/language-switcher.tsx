// 界面语言切换器（六语，2026-12-26 登录页试点）。
// 视觉对齐 BackendBadge（DropdownMenu + 图标 + 当前语言）；选择写 localStorage
// （lab.locale）+ cookie + <html lang>，登录页与内页下一帧即生效。
// 切换器面不挂功能 ID（1.B㉒ 先例：dev/UI 设施工具）。
"use client";

import { Check, ChevronsUpDown, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LANGUAGE_NAMES, LOCALES } from "@/i18n";
import { useI18n } from "@/i18n/use-i18n";

export function LanguageSwitcher({
  variant = "plain",
}: {
  variant?: "sidebar" | "plain";
}) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div
      className={variant === "sidebar" ? "w-full px-2 py-1 text-xs" : "w-full text-xs"}
      data-testid="language-switcher"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={
              variant === "sidebar"
                ? "w-full justify-between gap-2 border border-white/20 bg-transparent text-white/80 hover:bg-white/10 hover:text-white"
                : "w-full justify-between gap-2 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }
          >
            <span className="flex min-w-0 items-center gap-2">
              <Globe className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate font-medium">{LANGUAGE_NAMES[locale]}</span>
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel>{t("language.switch")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {LOCALES.map((code) => (
            <DropdownMenuItem
              key={code}
              onSelect={() => setLocale(code)}
              className="cursor-pointer"
              data-testid={`language-option-${code}`}
            >
              <span className="flex-1">{LANGUAGE_NAMES[code]}</span>
              {locale === code && <Check className="h-4 w-4 shrink-0" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
