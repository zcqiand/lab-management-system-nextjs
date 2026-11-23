// rules 域直连判定（spec 2026-11-23 rules 域直连改造 Task 3）。
//
// 背景：rules 域 8 组端点原走本仓同名 Next.js API route 自读 PG；改造后浏览器
// 直连 rules 服务（dev http://localhost:5214 / prod https://lab-rules.xiangru.uk，
// env 键 NEXT_PUBLIC_LAB_RULES_API_URL，"" = 显式同源走本仓 route 代理态）。
// 本模块是前缀判定的唯一 SSOT，Task 4 三 transport（http-client / legacy-client /
// 直连 fetch）接线统一经 resolveRequestUrl 分流。
//
// 前缀清单是**具体路径**，禁用 /api/inspection 整段——inspection 域里 objects /
// specialties / links/object-standard 仍归本仓，只有 standards / parameters /
// links/standard-parameter 三组搬去 rules。带尾斜杠的前缀（/api/catalog/ 等）
// 锁死边界，防止 /api/calculator 这类相邻路由被前缀粘连误命中。
import { env } from "./env";
import { getApiBaseUrl } from "./backend-config";

export const RULES_DOMAIN_PREFIXES: readonly string[] = [
  "/api/calculation-methods",
  "/api/technical-requirements",
  "/api/param-interfaces",
  "/api/report-name-interfaces",
  "/api/report-names",
  "/api/catalog/",
  "/api/calc/",
  "/api/inspection/standards",
  "/api/inspection/parameters",
  "/api/inspection/links/standard-parameter",
];

/** path 命中 rules 域返回 rules base（"" = 同源），未命中返回 null。 */
export function resolveRulesDispatch(path: string): string | null {
  if (RULES_DOMAIN_PREFIXES.some((p) => path.startsWith(p))) {
    return env.NEXT_PUBLIC_LAB_RULES_API_URL;
  }
  return null;
}

/**
 * 请求 URL 终态解析：rules 域 → rules base + path；其余 → 现行同源 base + path。
 * 未命中分支复用 backend-config.getApiBaseUrl（运行时切换优先，与现行链路一致）。
 */
export function resolveRequestUrl(path: string): string {
  const rulesBase = resolveRulesDispatch(path);
  if (rulesBase !== null) {
    return `${rulesBase}${path}`;
  }
  return `${getApiBaseUrl()}${path}`;
}
