// POST /api/auth/refresh — 凭 refreshToken 换新 token + 用户信息
//
// 2026-11-24 refresh-token 链批（M01.F05.I04）：与 rules 仓
// src/routes/auth.ts refresh 路由逐语义同形状——
//   1. 缺 refreshToken → 401（ADR-0019，禁 admin 兜底）
//   2. signer.verify(rt, "refresh") 失败（签名/typ/exp）→ 401
//   3. saas grant 轮换（/api/v1/oauth/token grantType=refresh_token；
//      4xx → 401 归一、5xx/不可达 → 502、ok 缺新 RT → 502 契约违约）
//   4. 快照回读 miss → 401（镜像 me 语义，客户端重登恢复）
//   5. 200 双新 token；tenant_id 从快照回读（RT claims 不嵌 tenant）

import { NextResponse } from "next/server";

import { readLabConfig } from "@/lib/auth/factory";
import { getMembershipSnapshot } from "@/lib/auth/membership-snapshot";
import { getUserSnapshot } from "@/lib/auth/user-snapshot";
import { LabJwtSigner } from "@/lib/auth/jwt";
import { requireEnv } from "@/lib/env-required";

// 惰性求值（不在模块顶层调 requireEnv）：next build 的 "Collecting page data"
// 阶段会 import 路由模块，顶层求值会在 build 期炸（mirror login/route.ts 纪律）。
const SAAS_BASE_URL = () => requireEnv("SAAS_IDP_URL");
const CLIENT_ID = () => requireEnv("LAB_SAAS_CLIENT_ID");

type SaasRefreshOk = {
  accessToken?: string;
  refreshToken?: string;
  userId?: string;
  tenantId?: string;
};

/** saas refresh grant 薄客户端：4xx → invalid_grant、5xx/网络 → unavailable。 */
async function proxySaasRefresh(
  refreshToken: string,
): Promise<
  | { kind: "ok"; body: SaasRefreshOk }
  | { kind: "invalid_grant" }
  | { kind: "unavailable" }
> {
  try {
    const resp = await fetch(`${SAAS_BASE_URL().replace(/\/$/, "")}/api/v1/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        grantType: "refresh_token",
        refreshToken,
        clientId: CLIENT_ID(),
      }),
    });
    if (resp.status >= 400 && resp.status < 500) return { kind: "invalid_grant" };
    if (!resp.ok) return { kind: "unavailable" };
    const body = (await resp.json().catch(() => ({}))) as SaasRefreshOk;
    return { kind: "ok", body };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { refreshToken?: string };
  const refreshToken = String(body.refreshToken ?? "").trim();
  if (!refreshToken) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "refreshToken required (ADR-0019)" },
      { status: 401 },
    );
  }

  const labCfg = readLabConfig();
  const signer = new LabJwtSigner(
    labCfg.jwt.secret,
    labCfg.jwt.issuer,
    labCfg.jwt.ttlSeconds,
    labCfg.jwt.refreshTtlSeconds,
  );

  // 双验签闸：签名 + typ=refresh（access token 冒充 RT 在此拒绝）。
  let sub: string;
  let saasRt: string;
  try {
    const claims = signer.verify(refreshToken, "refresh");
    const embedded = claims.saas_refresh_token;
    if (!embedded) throw new Error("missing saas_refresh_token claim");
    sub = claims.sub;
    saasRt = embedded;
  } catch {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Invalid refresh token" },
      { status: 401 },
    );
  }

  const grant = await proxySaasRefresh(saasRt);
  if (grant.kind === "invalid_grant") {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Invalid refresh token" },
      { status: 401 },
    );
  }
  if (grant.kind === "unavailable") {
    return NextResponse.json(
      { code: "SAAS_UNAVAILABLE", message: "saas IdP unavailable" },
      { status: 502 },
    );
  }
  const newSaasRt = grant.body.refreshToken ?? "";
  if (!newSaasRt) {
    return NextResponse.json(
      {
        code: "SAAS_UNAVAILABLE",
        message: "saas refresh grant missing rotated refreshToken",
      },
      { status: 502 },
    );
  }

  // 快照回读（miss = 会话态丢失，客户端重登恢复——镜像 me 语义）。
  const user = getUserSnapshot(sub);
  if (!user) {
    return NextResponse.json(
      {
        code: "USER_UNAVAILABLE",
        message: `user snapshot unavailable for user ${sub}; re-login to recover`,
      },
      { status: 401 },
    );
  }
  const tenants = getMembershipSnapshot(sub);
  if (!tenants) {
    return NextResponse.json(
      {
        code: "MEMBERSHIP_UNAVAILABLE",
        message: `membership snapshot unavailable for user ${sub}; refresh to recover`,
      },
      { status: 401 },
    );
  }

  return NextResponse.json({
    // tenant_id 从快照回读（RT claims 不嵌 tenant——与 rules Task 3 同裁定），
    // 与 login 的 currentTenantId 语义同源（快照首租户）。
    token: signer.issue(sub, tenants[0]?.tenantId ?? null),
    refreshToken: signer.issueRefresh(sub, newSaasRt),
    user,
    tenants,
  });
}
