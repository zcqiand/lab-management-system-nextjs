// requireTenant — BFF 全域 token 化的统一租户身份入口（ADR-0019；R16 对齐 print 语义）。
//
// 契约（print 立项批次 Task 12，R16：401/403 对齐 print AuthConfig/GlobalExceptionHandler）：
//   - 从 Authorization: Bearer <jwt> 解 payload 与 tenant_id claim
//   - 无 Authorization 头 / 非 Bearer / 坏 JWT（不可解析 payload）→ NextResponse 401，
//     信封 { code: "UNAUTHORIZED", message: "missing or invalid bearer token" }
//     （print 侧 resource server entry point 同语义）
//   - token 有效（payload 可解析）但缺 tenant_id claim（含空白）→ NextResponse 403，
//     信封 { code: "FORBIDDEN", message: "tenant_id claim is required (ADR-0019)" }
//     （print 侧 requireTenant 短路 AccessDeniedException 同语义）
//   - 解出 → { tenantId }，调用方继续
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { describe, expect, it } from "vitest";
import { LabJwtSigner } from "@/lib/auth/jwt";

const signer = new LabJwtSigner(
  "dev-key-32-bytes-minimum-length!",
  "lab-management-system",
  3600,
  604800,
);

function req(authz?: string): Request {
  return new Request("http://localhost:5201/api/contracts", {
    headers: authz === undefined ? {} : { authorization: authz },
  });
}

describe("requireTenant 统一 401 入口", () => {
  it("合法 Bearer（含 tenant_id claim）→ 返回 tenantId，不返回 Response", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const token = signer.issue("USER-A", "TENANT-001");
    const r = requireTenant(req(`Bearer ${token}`));
    expect(r).toEqual({ tenantId: "TENANT-001" });
  });

  it("SSO 世界 UUID 租户 claim 同样解出", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const token = signer.issue("USER-A", "00000000-0000-0000-0000-000000000001");
    const r = requireTenant(req(`Bearer ${token}`));
    expect(r).toEqual({ tenantId: "00000000-0000-0000-0000-000000000001" });
  });

  it("无 Authorization 头 → 401 信封", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const res = requireTenant(req()) as Response;
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe("UNAUTHORIZED");
    expect(body.message).toBe("missing or invalid bearer token");
  });

  it("非 Bearer scheme → 401", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const res = requireTenant(req("Basic dXNlcjpwYXNz")) as Response;
    expect(res.status).toBe(401);
  });

  it("坏 JWT（不是三段）→ 401", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const res = requireTenant(req("Bearer not-a-jwt")) as Response;
    expect(res.status).toBe(401);
  });

  it("payload 不可解析（坏 base64url）→ 401", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const res = requireTenant(req("Bearer aaa.%%%.$$$")) as Response;
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe("UNAUTHORIZED");
  });

  it("合法 JWT 但缺 tenant_id claim → 403 FORBIDDEN（token 有效缺租户身份，ADR-0019；print 语义）", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const token = signer.issue("USER-A", "");
    const res = requireTenant(req(`Bearer ${token}`)) as Response;
    expect(res.status).toBe(403);
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe("FORBIDDEN");
    expect(body.message).toBe("tenant_id claim is required (ADR-0019)");
  });

  it("tenant_id claim 空白串 → 403（print requireTenant isBlank 同语义）", async () => {
    const { requireTenant } = await import("@/lib/auth/require-tenant");
    const token = signer.issue("USER-A", "   ");
    const res = requireTenant(req(`Bearer ${token}`)) as Response;
    expect(res.status).toBe(403);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe("FORBIDDEN");
  });
});
