// 后端切换器（2026-09-14 用户裁定恢复运行时切换，对齐 saas backend-badge）。
// 选择持久化 localStorage（lab.api.backend），http-client 每请求动态读取，
// 切完下一请求即生效，无需刷新。
// 1.B㉒（2026-12-09 人裁）：nextjs 即真默认（DEFAULT_BACKEND_KEY 归一，
// nextjs-self 旧存储值自愈归一），「env 默认」项退役；切换器只放登录界面
//（app-shell 内页挂载已撤）；下拉加宽 w-80。
// variant="sidebar"：深色侧边栏 footer 用白字样式；variant="plain"：浅色背景默认 ghost。
// readOnly（2026-12-31 登录页减负，1.B㉒）：登录页只读展示当前后端，无下拉——
// 交互闭环走 saas 页 ?backend= 回传（接收端逻辑在 login-page URL 解析）。
"use client";

import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, Server } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DEFAULT_BACKEND_KEY,
  SELECTABLE_BACKENDS,
  getSelectedBackend,
  resolveSelectedBackendUrl,
  setSelectedBackend,
} from "@/api/backend-config";
import { useAuth } from "@/state/auth-context";
import { useI18n } from "@/i18n/use-i18n";

export function BackendBadge({
  variant = "sidebar",
  readOnly = false,
}: {
  variant?: "sidebar" | "plain";
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  // SSR 水合同帧钉（2026-12-13 实锤）：初始化器直接读 localStorage 会让客户端
  // 水合帧与服务端帧文本不一致（SSR 渲染 env 默认、水合帧读 storage 实值），
  // React 19 抛 hydration mismatch 整树重建 → auth-context 内存 token 归零 →
  // 401 洪流踢回 /login。首帧钉 env 稳定默认，mount 后再同步 storage 选择
  // （同 login-page apiMode 双帧规避形状）。
  const [selected, setSelected] = useState<string>(DEFAULT_BACKEND_KEY);
  useEffect(() => {
    setSelected(getSelectedBackend());
  }, []);
  const { clearToken } = useAuth();
  const current = SELECTABLE_BACKENDS.find((b) => b.key === selected);

  // 只读形态：静态展示，无 Button 无 DropdownMenu（登录页减负）
  if (readOnly) {
    return (
      <div data-testid="backend-badge-readonly" className="w-full text-xs">
        <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5">
          <Server className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="truncate font-medium text-slate-700">
            {current ? current.key : DEFAULT_BACKEND_KEY}
          </span>
        </div>
      </div>
    );
  }

  function pick(key: string) {
    const prev = getSelectedBackend();
    setSelectedBackend(key); // 真切换时同层清 localStorage 的 lab.token
    setSelected(key);
    // 内存会话同步清（auth-context 的 token state）：不清则登录页仍见旧
    // token 直接跳 /，带着对新后端无效的凭证发请求（2026-09-15 跨后端 401）。
    if (key !== prev) clearToken();
  }

  return (
    <div
      className={variant === "sidebar" ? "w-full px-2 py-1 text-xs" : "w-full text-xs"}
      data-testid="backend-badge"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={
              variant === "sidebar"
                ? "w-full justify-between gap-2 border border-white/20 bg-transparent text-white/80 hover:bg-white/10 hover:text-white"
                : "w-full justify-between gap-2 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }
          >
            <span className="flex min-w-0 items-center gap-2">
              <Server className="h-4 w-4 text-slate-500" />
              <span className="truncate font-medium">
                {current ? current.key : DEFAULT_BACKEND_KEY}
              </span>
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-80">
          <DropdownMenuLabel>{t("backend.switch")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {SELECTABLE_BACKENDS.map((b) => (
            <DropdownMenuItem
              key={b.key}
              onSelect={() => pick(b.key)}
              className="cursor-pointer"
            >
              <Server className="mr-2 h-4 w-4 text-slate-500" />
              <div className="flex flex-1 flex-col">
                <span className="font-medium">{b.key}</span>
                <span className="font-mono text-xs text-slate-500">
                  {resolveSelectedBackendUrl(b.key)}
                </span>
              </div>
              {selected === b.key && <Check className="h-4 w-4" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
