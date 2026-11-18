// M00.F01 当前用户会话 / M00.F02 登录选租户 — 顶栏会话信息 + 租户切换。
//
// 源码级 fnTest（house style，同 auth.dom/m98-wiring 的 data-fn 标记断言）：
//   - M00.F01.I01：UserMenu 触发器挂 user-display-name（displayName 来自 /api/auth/me hydrate）
//   - M00.F02.I01：TenantSwitcher 挂 data-fn + 走 switchTenant（POST /api/auth/switch-tenant 换真 JWT）
// 请求链行为由 sidebar-nav.direct.dom.test.tsx（/me mock 分流）+ m98-wiring（switch-tenant 真 JWT）
// + contract-test auth-write（四方 3 段 JWT 比对）分层锁死，此处不重复。
import { describe, expect, it } from "vitest";
import { fnTest } from "../fn";

function readSrc(rel: string): Promise<string> {
  return import("node:fs").then((fs) =>
    import("node:path").then((path) =>
      fs.readFileSync(path.resolve(process.cwd(), rel), "utf8"),
    ),
  );
}

describe("M00 顶栏会话信息与租户切换", () => {
  fnTest(
    ["M00.F01.I01"],
    "AppShell 渲染 UserMenu（触发器挂 user-display-name，displayName hydrate）",
    async () => {
      // 2026-11-18 用户裁定：用户名 chip 改下拉按钮，登出收进菜单（saas user-menu 同款）。
      // 触发器/菜单项标记随之迁到 user-menu.tsx，AppShell 只留组合与登出回调。
      const shell = await readSrc("src/components/app/app-shell.tsx");
      expect(shell).toMatch(/<UserMenu /);
      expect(shell).toMatch(/clearToken/);
      const um = await readSrc("src/components/app/user-menu.tsx");
      expect(um).toMatch(/data-testid="user-display-name"/);
      expect(um).toMatch(/data-fn="M00\.F01\.I01"/);
      expect(um).toMatch(/user\?\.displayName \|\| user\?\.username/);
      // 数据源：auth-context 挂 authGetCurrentUser（GET /api/auth/me）hydrate
      const ctx = await readSrc("src/state/auth-context.tsx");
      expect(ctx).toMatch(/authGetCurrentUser/);
    },
  );

  fnTest(
    ["M00.F01.I01"],
    "SSO 真后端 displayName 为空串时回退 username 渲染（空串回退回归锁）",
    async () => {
      // 2026-09-23 现场：saas sys_user 无显示名列 → /me 不带 displayName →
      // aspnetcore SsoCallback Upsert 存 ""（且 FindByEmail 命中后不再更新）→
      // 前端 ?? 对 "" 不触发回退 → 顶栏「租户旁用户名」渲染成空白。
      // 链路必须用 ||（displayName 空串 → username → 占位），?? 只兜 null/undefined。
      const um = await readSrc("src/components/app/user-menu.tsx");
      expect(um).toMatch(/user\?\.displayName \|\| user\?\.username/);
      // 同款写库陷阱：receivedBy 是收样单落库字段，空串会污染数据面
      const modal = await readSrc("src/features/receipts/ReceiptFormModal.tsx");
      expect(modal).toMatch(/currentUser\?\.displayName \|\| currentUser\?\.username/);
    },
  );

  fnTest(
    ["M00.F02.I01"],
    "TenantSwitcher 挂 data-fn + 登出左侧渲染 + switchTenant 换 token",
    async () => {
      const switcher = await readSrc("src/components/app/tenant-switcher.tsx");
      expect(switcher).toMatch(/data-fn="M00\.F02\.I01"/);
      expect(switcher).toMatch(/data-testid="tenant-switcher"/);
      expect(switcher).toMatch(/switchTenant/);
      // 上下文：switchTenant 走 authSwitchTenant（POST /api/auth/switch-tenant）
      const ctx = await readSrc("src/state/auth-context.tsx");
      expect(ctx).toMatch(/authSwitchTenant/);
      // 接线：AppShell 在 UserMenu 旁渲染 TenantSwitcher
      const shell = await readSrc("src/components/app/app-shell.tsx");
      expect(shell).toMatch(/<TenantSwitcher \/>/);
    },
  );

  // 用户菜单触发器形状（2026-11-18 用户裁定：下拉按钮，登出收进菜单；
  // 形状照 saas nextjs user-menu 同款——图标+用户名+chevron，outline chip）。
  it("用户菜单：outline 触发器 + chevron，登出收进菜单项（I05）", async () => {
    const um = await readSrc("src/components/app/user-menu.tsx");
    expect(um).toMatch(/variant="outline"/);
    expect(um).toMatch(/ChevronsUpDown/);
    expect(um).toMatch(/UserCircle2/);
    expect(um).toMatch(/DropdownMenuItem/);
    expect(um).toMatch(/data-testid="user-menu-logout"/);
    expect(um).toMatch(/data-fn="M01\.F05\.I05"/);
    // 旧形状退役：独立登出按钮不再出现在 AppShell
    const shell = await readSrc("src/components/app/app-shell.tsx");
    expect(shell).not.toMatch(/data-testid="logout-button"/);
  });
});
