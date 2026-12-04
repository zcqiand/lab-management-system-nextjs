// SSO callback refreshToken 形状回归（2026-11-24 refresh-token 链批终审 Critical）。
//
// 缺口：callback 曾把 saas 原始不透明 RT 透传给前端（refreshToken:
// tokenRes.refreshToken ?? ""），前端存进 lab.refreshToken 后，BFF /api/auth/refresh
// 的 verify(rt, "refresh") 验签闸结构性拒绝（非 lab JWT → 401）→ 双键清空 →
// 强制重登——SSO 是本前端唯一在用登录流，刷新链对 SSO 用户永不生效。
// 修复裁定：callback 用 LabJwtSigner.issueRefresh(sub, saasRt) 签 lab RT 内嵌
// saas RT（与 login/refresh 路由同语义）；saas 未发 RT 时省略键（契约可选，
// login 路由先例）。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LabJwtSigner } from "@/lib/auth/jwt";
import { readLabConfig } from "@/lib/auth/factory";

/** stub saas 端点：token / me / admin/tenants / me/menus。 */
function saasFetchStub(
  withRt: boolean,
  opts: { memberships?: Array<{ tenantId: string }> } = {},
) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    if (url.includes("/api/v1/me/menus")) return json([]);
    if (url.includes("/api/v1/oauth/token")) {
      return json(
        withRt
          ? { accessToken: "saas-access-1", refreshToken: "saas-raw-rt-1" }
          : { accessToken: "saas-access-1" },
      );
    }
    if (url.includes("/api/v1/me")) {
      return json({
        id: "u-1",
        email: "u1@lab.dev",
        displayName: "用户一",
        memberships:
          opts.memberships ?? [{ tenantId: "t-1", roleIds: [], status: "active" }],
      });
    }
    if (url.includes("/api/v1/admin/tenants")) {
      // 2026-12-05 三缺陷批①：返真租户表钉 tenant_key 映射面（t-1 → acme）；
      // 空表会让映射降级原值，钉不住「UUID→key」这一跳。
      return json({
        items: [{ id: "t-1", name: "租户一", tenantKey: "acme" }],
        total: 1,
      });
    }
    return json({ message: `unexpected ${url}` }, 404);
  });
}

async function postCallback(): Promise<Response> {
  const { POST } = await import("@/app/api/auth/sso/callback/route");
  return POST(
    new Request("http://localhost:5201/api/auth/sso/callback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        code: "c-1",
        redirect_uri: "http://localhost:5201/login",
        state: "st-1",
      }),
    }),
  );
}

describe("POST /api/auth/sso/callback refreshToken 形状", () => {
  beforeEach(async () => {
    process.env.SAAS_IDP_URL = "http://localhost:5101";
    process.env.SAAS_OAUTH_CLIENT_ID = "lab-management";
    process.env.SAAS_OAUTH_CLIENT_SECRET = "lab-management-secret";
    process.env.SAAS_TENANT_ID = "t-1";
    const { __resetMembershipSnapshotCache } =
      await import("@/lib/auth/membership-snapshot");
    __resetMembershipSnapshotCache();
  });

  it("SSO 回调 refreshToken 是 lab 签 typ=refresh JWT 且内嵌 saas RT", async () => {
    vi.stubGlobal("fetch", saasFetchStub(true));

    const res = await postCallback();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { refreshToken?: string };
    expect(body.refreshToken, "响应必须带 lab 签 RT").toBeTruthy();

    const labCfg = readLabConfig();
    const signer = new LabJwtSigner(
      labCfg.jwt.secret,
      labCfg.jwt.issuer,
      labCfg.jwt.ttlSeconds,
      labCfg.jwt.refreshTtlSeconds,
    );
    // verify(rt, "refresh")：typ 验签闸——裸 saas RT（不透明串）在此抛错，
    // 旧实现透传原始 RT 时本用例红（终审 Critical 复现锚）
    const claims = signer.verify(body.refreshToken!, "refresh");
    expect(claims.sub).toBe("u-1");
    expect(claims.saas_refresh_token).toBe("saas-raw-rt-1");
  });

  it("saas 未发 RT → 响应省略 refreshToken 键（契约可选，不回空串）", async () => {
    vi.stubGlobal("fetch", saasFetchStub(false));

    const res = await postCallback();
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect("refreshToken" in body).toBe(false);
  });

  // 2026-12-05 三缺陷批①：callback 曾透传 saas 原始 accessToken（iss=saas 不被
  // lab 验签认）→ 全 API 401，react refresh 自愈掩盖。修复 = 像 login 一样铸
  // lab JWT，tenant_id = SAAS_TENANT_ID 经 admin/tenants 映射出的租户 key。
  it("SSO 回调 token 是 lab 签 access JWT 且 tenant_id=授权租户 key", async () => {
    vi.stubGlobal("fetch", saasFetchStub(true));

    const res = await postCallback();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token?: string };
    expect(body.token, "响应 token 必填").toBeTruthy();

    const labCfg = readLabConfig();
    const signer = new LabJwtSigner(
      labCfg.jwt.secret,
      labCfg.jwt.issuer,
      labCfg.jwt.ttlSeconds,
      labCfg.jwt.refreshTtlSeconds,
    );
    // 旧实现透传 saas 原始串时 verify 在此抛错（iss 不符）= 复现锚
    const claims = signer.verify(body.token!);
    expect(claims.typ).toBe("access");
    expect(claims.sub).toBe("u-1");
    expect(claims.tenant_id).toBe("acme");
  });

  it("membership 空 → token 无 tenant_id claim（诚实失败，禁 demo 兜底）", async () => {
    vi.stubGlobal(
      "fetch",
      saasFetchStub(true, { memberships: [] }),
    );

    const res = await postCallback();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token?: string };
    const labCfg = readLabConfig();
    const signer = new LabJwtSigner(
      labCfg.jwt.secret,
      labCfg.jwt.issuer,
      labCfg.jwt.ttlSeconds,
      labCfg.jwt.refreshTtlSeconds,
    );
    const claims = signer.verify(body.token!);
    expect(claims.tenant_id).toBeUndefined();
  });
});
