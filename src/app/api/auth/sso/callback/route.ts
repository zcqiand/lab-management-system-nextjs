// @impl M01.F05.I03 + M01.F05.I04 — 授权码回调换 token 并同步会话（书源锚）
// POST /api/auth/sso/callback { grant_type, code, redirect_uri, state }
//   -> LoginResponse { token, refreshToken, user, tenants }
//
// v0.3.46 真实链路（对齐 saas-nextjs OAuth 2.0 授权码模式 RFC 6749）：
//   1. POST saas /api/v1/oauth/token { grantType:"authorization_code", code,
//      clientId, clientSecret, tenantId, redirectUri } -> { accessToken, ... }
//   2. GET saas /api/v1/me (Bearer accessToken) -> CurrentUser（含 memberships）
//   3. 映射成 lab 的 LoginResponse：token = lab 自签 JWT（LabJwtSigner.issue，
//      tenant_id=授权租户 key；2026-12-05 三缺陷批①前透传 saas 原始 token，
//      lab 验签不认致全 API 401、react refresh 自愈掩盖——实锤指纹在记忆
//      family-sso-oauth-clientid）
//   4. ADR-0009（2026-08-25）：瞬时持 accessToken 时顺手拉 saas
//      /api/v1/me/menus 存快照缓存（menu-snapshot.ts，TTL 30min），
//      供 GET /api/auth/menus 按 sub 读取。失败只 warn 不阻塞登录。
//
// 旧 demo 实现（无条件返 mock-jwt-USER-A）已废弃。

import { NextResponse } from "next/server";
import { readLabConfig } from "@/lib/auth/factory";
import { cacheMenuSnapshot } from "@/lib/auth/menu-snapshot";
import { putMembershipSnapshot } from "@/lib/auth/membership-snapshot";
import { putUserSnapshot } from "@/lib/auth/user-snapshot";
import { LabJwtSigner } from "@/lib/auth/jwt";
import { requireEnv } from "@/lib/env-required";

// v0.3.56:SAAS_BASE_URL 是 Phase 4 对称化已删的死 key(线上一直吃 localhost
// fallback,token 换发 502)。真名 SAAS_IDP_URL,与 sso/authorize 路由一致。
//
// ADR-0019：所有 OAuth 凭据 (idp url / client_id / client_secret / tenant_id)
// 缺失即 throw（由 requireEnv 抛 500）。不允许 fallback 到 dev 字面值。
//
// 惰性求值：顶层调 requireEnv 会让 next build 的 "Collecting page data" 崩
// （Docker builder stage 没有 prod env）。运行时缺失仍 throw → 500。
const SAAS_BASE_URL = () => requireEnv("SAAS_IDP_URL");
const SAAS_CLIENT_ID = () => requireEnv("SAAS_OAUTH_CLIENT_ID");
const SAAS_CLIENT_SECRET = () => requireEnv("SAAS_OAUTH_CLIENT_SECRET");
const SAAS_TENANT_ID = () => requireEnv("SAAS_TENANT_ID");

type SaasTokenResponse = {
  accessToken?: string;
  refreshToken?: string;
  message?: string;
};
type SaasMe = {
  id?: string;
  email?: string;
  displayName?: string;
  memberships?: Array<{
    tenantId: string;
    roleIds?: string[];
    status?: string;
  }>;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    grant_type?: string;
    code?: string;
    redirect_uri?: string;
    state?: string;
  };

  if (body.grant_type !== "authorization_code" || !body.code || !body.redirect_uri) {
    return NextResponse.json(
      {
        code: "BAD_REQUEST",
        message: "grant_type=authorization_code, code, redirect_uri are required",
      },
      { status: 400 },
    );
  }

  // 1. code 换 saas token（confidential client，secret 只在本服务端）
  let tokenRes: SaasTokenResponse;
  try {
    const res = await fetch(`${SAAS_BASE_URL()}/api/v1/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        grantType: "authorization_code",
        code: body.code,
        clientId: SAAS_CLIENT_ID(),
        clientSecret: SAAS_CLIENT_SECRET(),
        tenantId: SAAS_TENANT_ID(),
        redirectUri: body.redirect_uri,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    tokenRes = (await res.json().catch(() => ({}))) as SaasTokenResponse;
    if (!res.ok || !tokenRes.accessToken) {
      // T11(2026-09-16)：saas 4xx（code 已用/不存在 → INVALID_GRANT）是契约面，
      // 返 401 给调用方；502 只留给 saas 5xx（基础设施故障）。此前一律 502，
      // 四方比对「code 不可用 → 2xx/4xx」在 nextjs 侧结构性失配（gate#3 实证）。
      const status = res.status >= 400 && res.status < 500 ? 401 : 502;
      return NextResponse.json(
        {
          code: status === 401 ? "SSO_INVALID_GRANT" : "SSO_TOKEN_FAILED",
          message: tokenRes.message ?? `saas token HTTP ${res.status}`,
        },
        { status },
      );
    }
  } catch (err) {
    return NextResponse.json(
      {
        code: "SSO_TOKEN_UNREACHABLE",
        message: `连不上 saas（${SAAS_BASE_URL()}）：${(err as Error).message}`,
      },
      { status: 502 },
    );
  }

  // 2. accessToken 拉当前用户（失败不阻塞登录，user/tenants 降级为最小信息）
  let me: SaasMe = {};
  try {
    const res = await fetch(`${SAAS_BASE_URL()}/api/v1/me`, {
      headers: { authorization: `Bearer ${tokenRes.accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) me = (await res.json()) as SaasMe;
  } catch {
    // /me 不可达：仍完成登录（token 已到手），只是身份信息缺省
  }

  // 2.5 ADR-0009：瞬时持 accessToken 时拉菜单进快照缓存（失败只 warn）
  // 2026-09-15 租户显示名映射（声明在块外：下方 LoginResponse tenants 同源使用）
  let tenantNameById = new Map<string, { name: string; key: string }>();
  if (me.id) {
    await cacheMenuSnapshot(me.id, tokenRes.accessToken, SAAS_BASE_URL());
    // 2026-09-03 租户体系对齐：memberships 快照（/api/auth/me 按同 key 读取）。
    // 快照与下方返回给前端的 tenants 同源 —— hydrateAuth 的 find 必命中。
    // 2026-09-15 租户显示名：memberships 契约只有 tenantId 不带名字，趁同一
    // 瞬时窗口拉 saas 平台租户列表（GET /api/v1/admin/tenants，guard 只验 JWT）
    // 建 tenantId→{name, tenantKey} 映射填真名；失败只 warn，降级 name=tenantId
    // （与菜单快照同款 best-effort 模式，不阻塞登录）。
    try {
      const res = await fetch(
        `${SAAS_BASE_URL()}/api/v1/admin/tenants?page=0&pageSize=100`,
        {
          headers: { authorization: `Bearer ${tokenRes.accessToken}` },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          items?: Array<{ id?: string; name?: string; tenantKey?: string }>;
        };
        tenantNameById = new Map(
          (data.items ?? [])
            .filter((t): t is { id: string; name?: string; tenantKey?: string } => !!t.id)
            .map((t) => [t.id, { name: t.name ?? t.id, key: t.tenantKey ?? t.id }]),
        );
      } else {
        console.warn(`[sso/callback] tenant name lookup HTTP ${res.status}`);
      }
    } catch (err) {
      console.warn(`[sso/callback] tenant name lookup failed: ${(err as Error).message}`);
    }
  }

  // 3. 映射 lab LoginResponse —— 契约 MyTenant {tenantId, code, name, roleIds}
  // （2026-09-15 收敛：旧 demo 形状 tenantCode/tenantName 与 shared OpenAPI、
  // /api/auth/me 及 springboot/aspnetcore/msw 三仓全部不一致；前端切换器读
  // t.name/t.code，SSO 登录后 /me 补水前切换器显示空白。）
  // 2026-10-20 租户标识=tenant_key（人裁「对外交互用 key」）：命中租户
  // tenantId=code=tenantKey；miss 降级原 tenantId。
  const tenants = (me.memberships ?? [])
    .filter((m) => m.status !== "removed")
    .map((m) => {
      const tid = tenantNameById.get(m.tenantId)?.key ?? m.tenantId;
      return {
        tenantId: tid,
        code: tid,
        name: tenantNameById.get(m.tenantId)?.name ?? m.tenantId,
        roleIds: m.roleIds ?? [],
      };
    });
  if (me.id) {
    // 2026-09-03 租户体系对齐：memberships 快照（/api/auth/me 按同 key 读取）。
    // 快照与响应同源同形 —— hydrateAuth 的 find 必命中。
    putMembershipSnapshot(me.id, tenants);
    // 2026-10-21 ADR-0019 收口：user 快照同步写（/api/auth/me 与 switch-tenant
    // 按同 key 读，镜像 rails resolve_user）——me/switch 不再有 DEMO_USER 兜底。
    putUserSnapshot(me.id, {
      id: me.id ?? "unknown",
      username: me.email ?? "unknown",
      // 回退链用 ||（记忆陷阱：saas user 无 displayName 且空串 falsy，?? 拦不住）
      displayName: me.displayName || me.email || "未知用户",
      roleCode: me.memberships?.[0]?.roleIds?.[0] ?? "member",
    });
  }

  // 4. refreshToken（refresh-token 链批终审 Critical 修复）：用 lab 自家
  //    LabJwtSigner 重签 RT（saas 真 RT 内嵌 saas_refresh_token claim，与
  //    login/refresh 路由同语义）——此前透传 saas 原始不透明 RT，前端存
  //    lab.refreshToken 后 /api/auth/refresh 的 verify(rt, "refresh") 验签闸
  //    结构性拒绝（非 lab JWT → 401）→ 双键清空 → 强制重登，SSO 用户刷新链
  //    永不生效。saas 未发 RT 时省略键（契约 LoginResponse.refreshToken 可选，
  //    login 路由先例；绝不回空串）。
  const labCfg = readLabConfig();
  const signer = new LabJwtSigner(
    labCfg.jwt.secret,
    labCfg.jwt.issuer,
    labCfg.jwt.ttlSeconds,
    labCfg.jwt.refreshTtlSeconds,
  );

  // 2026-12-05 三缺陷批①：token 改铸 lab 自签 JWT——此前透传 saas 原始
  // accessToken（iss=saas-identity-platform，lab 验签不认）→ SSO 会话全 API 401，
  // 仅靠 react 前端 refresh 自愈掩盖。tenant_id 推导：授权租户（SAAS_TENANT_ID）
  // 经 admin/tenants 映射成 tenant_key（与 tenants 快照同源映射），membership
  // 内校验；miss 落快照首租户；membership 空 → 无 claim 铸 token（下游 403
  // ADR-0019 语义诚实失败，禁 demo 字面量兜底）。
  const saasTenantKey = tenantNameById.get(SAAS_TENANT_ID())?.key ?? SAAS_TENANT_ID();
  const selectedTenantId =
    tenants.find((t) => t.tenantId === saasTenantKey)?.tenantId ??
    tenants[0]?.tenantId ??
    null;

  return NextResponse.json({
    token: signer.issue(me.id ?? "unknown", selectedTenantId),
    ...(tokenRes.refreshToken
      ? {
          refreshToken: signer.issueRefresh(
            me.id ?? "unknown",
            tokenRes.refreshToken,
            selectedTenantId,
          ),
        }
      : {}),
    user: {
      id: me.id ?? "unknown",
      username: me.email ?? "unknown",
      displayName: me.displayName ?? me.email ?? "未知用户",
      roleCode: me.memberships?.[0]?.roleIds?.[0] ?? "member",
    },
    tenants,
  });
}
