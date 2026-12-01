// requireTenant — BFF 全域 token 化（2026-09-23）的统一租户身份入口。
//
// 语义对齐 ADR-0019 + aspnetcore HttpTenantContext / springboot currentTenant：
// 租户身份只来自 Authorization Bearer JWT 的 tenant_id claim，缺失禁 demo 字面量兜底
//（此前硬编码 TENANT-001 / 完全不过滤的两个世界分叉见
// shared/scripts/seed-db.mjs SSO 数据面桥注释）。
//
// 401/403 语义（R16，print 立项批次 Task 12 对齐 print AuthConfig/GlobalExceptionHandler）：
//   - 401 UNAUTHORIZED「missing or invalid bearer token」：头缺失/非 Bearer/坏 JWT
//    （payload 不可解析）——resource server entry point 同语义
//   - 403 FORBIDDEN「tenant_id claim is required (ADR-0019)」：token 有效（payload
//     可解析）但 tenant_id claim 缺失/空白——requireTenant 短路 AccessDeniedException
//     同语义（print 侧 PrintApiTest authenticatedWithoutTenantClaimReturns403Forbidden 同钉）
//
// 401 信封形状与 contracts POST（2026-09-16 T11）一致；auth/me 的
// 「Bearer token required」是 sub 语义，不经本 helper。
import { NextResponse } from "next/server";
import { payloadFromBearer } from "./bearer";

export type TenantAuth = { tenantId: string } | NextResponse;

const UNAUTHORIZED_401 = () =>
  NextResponse.json(
    { code: "UNAUTHORIZED", message: "missing or invalid bearer token" },
    { status: 401 },
  );

const FORBIDDEN_403 = () =>
  NextResponse.json(
    { code: "FORBIDDEN", message: "tenant_id claim is required (ADR-0019)" },
    { status: 403 },
  );

/** 解出 tenant_id claim → { tenantId }；无/坏 token 返回 401、缺 claim 返回 403
 * Response（调用方直接 return 短路）。 */
export function requireTenant(req: Request): TenantAuth {
  const payload = payloadFromBearer(req.headers.get("authorization"));
  if (!payload) return UNAUTHORIZED_401();
  const tenantId = payload.tenant_id ?? "";
  if (tenantId.trim() === "") return FORBIDDEN_403();
  return { tenantId };
}
