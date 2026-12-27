"use client";

// catch-all route /<path>/... — 业务页占位（CLAUDE.md §3 禁业务）
//
// 真业务页在 lab-management-system-react / lab-management-system-vue。
// 本路由只渲染 AppShell + 「业务页在此」说明卡片。
//
// /api/* 让路（REQ-2026-044 批② CT 定性普查实锤）：未知 /api/* 路径落到本页
// 会渲染 HTML 壳并以 200 应答——家族指纹「catch-all HTML(200) 假红」。API 面
// 未知路径必须 404，本页只服务页面路由（notFound() 客户端组件内合法，
// 触发最近 not-found 边界并以 404 应答）。

import { useMemo } from "react";
import { notFound, useParams } from "next/navigation";
import { useBackendMenus, type MenuNode } from "@/components/app/sidebar-nav";
import { useI18n } from "@/i18n/use-i18n";

function findByPath(tree: MenuNode[], path: string): MenuNode | null {
  for (const n of tree) {
    if (n.path === path) return n;
    const c = findByPath(n.children, path);
    if (c) return c;
  }
  return null;
}

function findByCode(tree: MenuNode[], code: string): MenuNode | null {
  for (const n of tree) {
    if (n.code === code) return n;
    const c = findByCode(n.children, code);
    if (c) return c;
  }
  return null;
}

export default function CatchAllPage() {
  const { t } = useI18n();
  const params = useParams<{ path: string[] }>();
  // /api/* 让路：API 面未知路径 404，不落页面壳（见文件头注记）
  if (params?.path?.[0] === "api") {
    notFound();
  }
  const { data: menus } = useBackendMenus();

  const path = useMemo(() => {
    if (!params?.path) return "";
    return Array.isArray(params.path) ? params.path.join("/") : params.path;
  }, [params]);

  const node = menus ? (findByPath(menus, path) ?? findByCode(menus, path)) : null;

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="rounded-lg border bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold mb-1">
          {node ? node.name : t("catchall.notFound", { path })}
        </h2>
        <p className="text-sm text-slate-500">
          {t("catchall.body1")}
          {node
            ? t("catchall.menuInfo", {
                code: node.code,
                path: node.path ?? t("catchall.noPath"),
                type: node.type,
              })
            : t("catchall.notInMenu")}
        </p>
        <p className="text-xs text-slate-400 mt-3 leading-relaxed">
          {t("catchall.body2")}
        </p>
        <div className="mt-4">
          <a href="/" className="text-blue-600 hover:underline text-sm">
            {t("catchall.backHome")}
          </a>
        </div>
      </div>
    </div>
  );
}
