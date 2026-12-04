// POST /api/auth/refresh 真路径回归（2026-11-24 refresh-token 链批 Task 5）。
//
// 与 rules 仓 tests/routes/auth.test.ts refresh 段逐语义同形状（spec R4/R10）：
//   - URL 路由式 fetch stub：按 url 分发 /oauth/token 与 /auth/login（R10 纪律，
//     URL 无关 stub 无法区分路由打的 saas 端点=假绿温床）。
//   - 流程六步：缺 RT / 验签+typ=refresh 拒 / saas grant 归一 / 快照回读。
//   - tenant_id 从快照回读（RT claims 不嵌 tenant——与 rules Task 3 同裁定）。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage，
// 镜像 auth-native-login-proxy.test.ts 惯例）。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LabJwtSigner } from "@/lib/auth/jwt";

const fetchMock = vi.fn();

const SECRET = "dev-key-32-bytes-minimum-length!";
const ISSUER = "lab-management-system";
const SIGNER = new LabJwtSigner(SECRET, ISSUER, 3600, 604800);

const SAAS_LOGIN_200 = {
  user: {
    id: "saas-user-alice",
    username: "alice",
    email: "alice@saas.local",
    status: "active",
  },
  availableTenants: [
    { tenantId: "TENANT-001", roleIds: ["admin"], status: "active" },
    { tenantId: "TENANT-002", roleIds: ["technician"], status: "active" },
  ],
  accessToken: "saas-access-token",
  refreshToken: "saas-rt-alice-1",
  userId: "saas-user-alice",
  clientId: "lab-management",
  tokenType: "Bearer",
  expiresIn: 3600,
};

const TENANTS_ITEMS = {
  items: [
    { id: "TENANT-001", name: "市住建工程质量检测中心", tenantKey: "city-lab" },
    { id: "TENANT-002", name: "区检测站", tenantKey: "district-lab" },
  ],
};

/** fetch 桩路由：按 URL+method 分流（oauth/token / 代理登录 / 租户富化 / serviceLogin）。 */
function installFetchRouter(opts: {
  oauthStatus?: number;
  oauthBody?: unknown;
  oauthReject?: Error;
  proxyStatus?: number;
  proxyBody?: unknown;
  tenantsStatus?: number;
}) {
  fetchMock.mockImplementation(async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    const bodyStr = String(init?.body ?? "");
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(bodyStr) as Record<string, unknown>;
    } catch {
      // GET 请求无 body
    }
    if (u.includes("/api/v1/oauth/token")) {
      if (opts.oauthReject) throw opts.oauthReject;
      return new Response(JSON.stringify(opts.oauthBody ?? {}), {
        status: opts.oauthStatus ?? 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (u.includes("/api/v1/auth/login")) {
      if (parsed.username === "service-svc") {
        return new Response(JSON.stringify({ accessToken: "svc-token" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify(opts.proxyBody ?? SAAS_LOGIN_200), {
        status: opts.proxyStatus ?? 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (u.includes("/api/v1/admin/tenants")) {
      return new Response(JSON.stringify(TENANTS_ITEMS), {
        status: opts.tenantsStatus ?? 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 404 });
  });
}

async function postLogin(username: string, password: string) {
  const { POST } = await import("@/app/api/auth/login/route");
  const req = new Request("http://localhost:5201/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return POST(req);
}

async function postRefresh(refreshToken: unknown, authorization?: string) {
  const { POST } = await import("@/app/api/auth/refresh/route");
  const req = new Request("http://localhost:5201/api/auth/refresh", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(authorization ? { authorization } : {}),
    },
    body: JSON.stringify({ refreshToken }),
  });
  return POST(req);
}

beforeEach(() => {
  process.env.SAAS_IDP_URL = "http://127.0.0.1:5101";
  process.env.LAB_SAAS_CLIENT_ID = "lab-management";
  process.env.LAB_SAAS_SERVICE_USER = "service-svc";
  process.env.LAB_SAAS_SERVICE_PASSWORD = "svc-password";
  process.env.LAB_SAAS_SERVICE_CLIENT_ID = "lab-management";
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

describe("POST /api/auth/refresh 真路径", () => {
  it("login→refresh(返回的 RT) → 200 双新 token 轮换", async () => {
    installFetchRouter({
      oauthBody: { accessToken: "saas-at-new", refreshToken: "saas-rt-rotated-1" },
    });
    const loginRes = await postLogin("alice", "pw-123");
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as { refreshToken: string };
    // 2026-12-05 三缺陷批②：login 发 RT 即嵌已选租户 claim
    expect(SIGNER.verify(loginBody.refreshToken, "refresh").tenant_id).toBe(
      "city-lab",
    );
    const res = await postRefresh(loginBody.refreshToken);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      token: string;
      refreshToken: string;
      user: { id: string; roleCode?: string };
      tenants: Array<{ tenantId: string }>;
    };
    // 新 access token 验签过 + tenant_id 从快照回读（首租户 key）
    const claims = SIGNER.verify(body.token);
    expect(claims.typ).toBe("access");
    expect(claims.sub).toBe("saas-user-alice");
    expect(claims.tenant_id).toBe("city-lab");
    // 新 refreshToken 验签过 + 内嵌轮换后的 saas RT
    const rtClaims = SIGNER.verify(body.refreshToken, "refresh");
    expect(rtClaims.saas_refresh_token).toBe("saas-rt-rotated-1");
    // user/tenants 快照回读形状
    expect(body.user.id).toBe("saas-user-alice");
    expect(body.tenants).toHaveLength(2);
    expect(body.tenants[0]).toEqual({
      tenantId: "city-lab",
      code: "city-lab",
      name: "市住建工程质量检测中心",
      roleIds: ["admin"],
    });
  });

  it("缺 refreshToken → 401（ADR-0019）", async () => {
    installFetchRouter({});
    const res = await postRefresh(undefined);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe("UNAUTHORIZED");
    expect(body.message).toBe("refreshToken required (ADR-0019)");
  });

  it("garbage 字符串 → 401", async () => {
    installFetchRouter({});
    const res = await postRefresh("garbage.token.value");
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string; message: string };
    expect(body).toEqual({ code: "UNAUTHORIZED", message: "Invalid refresh token" });
  });

  it("access token 当 RT（typ=access）→ 401（expectedTyp 拒）", async () => {
    installFetchRouter({});
    const loginRes = await postLogin("alice", "pw-123");
    const { token } = (await loginRes.json()) as { token: string };
    const res = await postRefresh(token);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string; message: string };
    expect(body).toEqual({ code: "UNAUTHORIZED", message: "Invalid refresh token" });
  });

  it("saas oauth/token 400 → 归一 401（不透传 400）", async () => {
    installFetchRouter({ oauthStatus: 400 });
    const loginRes = await postLogin("alice", "pw-123");
    const { refreshToken } = (await loginRes.json()) as { refreshToken: string };
    const res = await postRefresh(refreshToken);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string; message: string };
    expect(body).toEqual({ code: "UNAUTHORIZED", message: "Invalid refresh token" });
  });

  it("saas oauth/token 网络错 → 502 SAAS_UNAVAILABLE", async () => {
    installFetchRouter({ oauthReject: new Error("connect ECONNREFUSED") });
    const loginRes = await postLogin("alice", "pw-123");
    const { refreshToken } = (await loginRes.json()) as { refreshToken: string };
    const res = await postRefresh(refreshToken);
    expect(res.status).toBe(502);
    const body = (await res.json()) as { code: string; message: string };
    expect(body).toEqual({ code: "SAAS_UNAVAILABLE", message: "saas IdP unavailable" });
  });

  it("快照 miss（未 login 的 ghost RT）→ 401 USER_UNAVAILABLE", async () => {
    installFetchRouter({ oauthBody: { refreshToken: "saas-rt-ghost-rotated" } });
    const rt = SIGNER.issueRefresh("ghost-user", "saas-rt-x");
    const res = await postRefresh(rt);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string; message: string };
    expect(body).toEqual({
      code: "USER_UNAVAILABLE",
      message: "user snapshot unavailable for user ghost-user; re-login to recover",
    });
  });

  // 2026-12-05 三缺陷批②：refresh 租户保留链——此前 L142 一律快照首租户，
  // 用户已选租户（switch-tenant 后）被静默重置。链序：Authorization 头 access
  // token claim（ignoreExpiration 验签）→ RT claim → 快照首租户 → null，
  // 均经 membership 校验。
  it("refresh 保留 Authorization 头 access token 的已选租户（switch 后不回摆）", async () => {
    installFetchRouter({
      oauthBody: { accessToken: "saas-at-new", refreshToken: "saas-rt-rotated-1" },
    });
    const loginRes = await postLogin("alice", "pw-123");
    const { refreshToken } = (await loginRes.json()) as { refreshToken: string };
    // 「已切换」到第二租户的 access token——用负 TTL signer 铸**已过期** token，
    // 钉 ignoreExpiration 面（refresh 时原 access token 通常刚 401，已过期是常态）
    const expiredSigner = new LabJwtSigner(SECRET, ISSUER, -1, 604800);
    const switched = expiredSigner.issue("saas-user-alice", "district-lab");
    const res = await postRefresh(refreshToken, `Bearer ${switched}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string; refreshToken: string };
    expect(SIGNER.verify(body.token).tenant_id).toBe("district-lab");
    // 轮换出的新 RT 同嵌保留租户（下轮无 Authorization 头的 refresh 也不回摆）
    expect(SIGNER.verify(body.refreshToken, "refresh").tenant_id).toBe(
      "district-lab",
    );
  });

  it("租户链成员校验：claim 租户 ∉ 快照 → 落快照首租户", async () => {
    installFetchRouter({
      oauthBody: { accessToken: "saas-at-new", refreshToken: "saas-rt-rotated-1" },
    });
    const loginRes = await postLogin("alice", "pw-123");
    const { refreshToken } = (await loginRes.json()) as { refreshToken: string };
    const forged = SIGNER.issue("saas-user-alice", "ghost-tenant");
    const res = await postRefresh(refreshToken, `Bearer ${forged}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string };
    expect(SIGNER.verify(body.token).tenant_id).toBe("city-lab");
  });

  it("快照空数组 + RT 带 claim → 仍保 RT 租户（空数组不铸无租户 token）", async () => {
    installFetchRouter({
      oauthBody: { accessToken: "saas-at-new", refreshToken: "saas-rt-rotated-1" },
    });
    const loginRes = await postLogin("alice", "pw-123");
    const loginBody = (await loginRes.json()) as { refreshToken: string };
    const { putMembershipSnapshot } = await import("@/lib/auth/membership-snapshot");
    putMembershipSnapshot("saas-user-alice", []);
    const res = await postRefresh(loginBody.refreshToken);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string };
    // RT 是 login 发的（嵌 city-lab claim）——快照空数组不该把它冲掉
    expect(SIGNER.verify(body.token).tenant_id).toBe("city-lab");
  });
});
