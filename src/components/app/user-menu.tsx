"use client";

// UserMenu — lab 顶栏右侧用户下拉菜单（2026-11-18 用户裁定：用户名裸文本/chip
// 改下拉按钮，点击可选登出；形状照 saas nextjs user-menu 同款——图标+用户名+
// chevron，outline chip 触发器，登出收进菜单项）。
// 用户名源 = useAuth().user（/api/auth/me hydrate，与登录会话同源）；
// 登出回调由 AppShell 传入（clearToken → 跳登录页），data-fn 迁移随功能：
//   - M00.F01.I01：触发器内 user-display-name（原 app-shell span 锚随迁）
//   - M01.F05.I05：登出菜单项（原独立登出按钮锚随迁）

import { UserCircle2, ChevronsUpDown, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n/use-i18n";

export function UserMenu({
  user,
  onLogout,
}: {
  user?: { displayName?: string; username?: string } | null;
  onLogout: () => void;
}) {
  const { t } = useI18n();
  // 菜单标签用与触发器同源的名字（回退链一致）
  const name = user?.displayName || user?.username || "…";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* outline chip：与租户 chip/「去登录」按钮同观感（背景+边框+边距） */}
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          data-testid="user-menu-trigger"
        >
          <UserCircle2 className="h-4 w-4 text-slate-500" />
          {/* || 而非 ??：saas 无显示名 → aspnetcore 落地 displayName=""，
              ?? 对空串不回退 → 顶栏空白（2026-09-23 回归锁 header-session.dom） */}
          <span
            className="font-medium"
            data-testid="user-display-name"
            data-fn="M00.F01.I01"
          >
            {user?.displayName || user?.username || "…"}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 text-slate-400" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          data-testid="user-menu-logout"
          data-fn="M01.F05.I05"
          onSelect={() => onLogout()}
          className="cursor-pointer"
        >
          <LogOut className="h-4 w-4 mr-2 text-slate-500" />
          {t("shell.logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
