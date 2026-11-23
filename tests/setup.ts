/**
 * vitest 全局 setup：infra-only 仓无需对 sqlite 跑迁移。
 * 真正的 PG smoke 由 tests/db.smoke.test.ts 在 .beforeAll 里借 pg + 跑 V*.sql 完成。
 * 本文件存在仅因为 profiles/nextjs.toml 的 scaffold 习惯于此文件名。
 *
 * DATABASE_URL 引导（setupFiles 先于测试模块 import 执行，@/db 顶层连接靠它）：
 * vitest 不读 .env*，而 .env.local 的 DATABASE_URL 是开发者本机占位
 * （localhost:5432，本机无 PG 时不可达）——不读它。解析顺序：
 * 进程 env（已设则不动）→ db.smoke.test.ts 同款 fallback（远程 lab_dev）。
 */
// 家族统一：默认连共享 lab_test（gate 跑真库）。lab_dev 只在显式 DATABASE_URL 时用。
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";
}

// API base URL 引导（同 lab-react .env.test 语义）：vitest 不读 .env*，
// 未显式设置时置空串 -> 相对 URL，jsdom origin 与 msw/node setupServer 的
// 相对路径 handler（handlers-extra）同源匹配。若走 || 回退 :5200 绝对 URL，
// 只有 orval faker handler（*/api 通配）能命中，DOM 测试全拿假数据。
if (process.env.NEXT_PUBLIC_API_BASE_URL === undefined) {
  process.env.NEXT_PUBLIC_API_BASE_URL = "";
}

// ADR-0019：以下 env 在 src/ 顶层 requireEnv,测试模块 import 时就 throw。
// 显式 seed dev 值,等同 .env.test 同步覆盖。dev/prod 真值由 deploy 脚本注入。
const ADR0019_TEST_ENV: Record<string, string> = {
  // 黑洞端口（照 CT start-family.sh / ci.yml 先例）：no-sso 模式删除（2026-09-20）
  // 后走 buildAuth/login route 的 API/DOM 测试会真发 fetch——压到 127.0.0.1:9
  // 连接立即被拒，serviceLogin/menu-snapshot catch warn → 空快照，契约面不变
  // 且无真实网络尝试外溢。需要 saas 真响应的测试自行 mock/stub fetch。
  SAAS_IDP_URL: "http://127.0.0.1:9",
  SAAS_UI_BASE_URL: "http://localhost:5101",
  SAAS_OAUTH_CLIENT_ID: "lab-management",
  SAAS_OAUTH_CLIENT_SECRET: "lab-management-secret",
  SAAS_OAUTH_SCOPE: "lab.read lab.write",
  SAAS_TENANT_ID: "00000000-0000-0000-0000-000000000001",
  LAB_SAAS_SERVICE_USER: "alice",
  LAB_SAAS_SERVICE_PASSWORD: "dev123456",
  // 5.37（5.33/5.37 家族对齐）：serviceLogin body 补 clientId（requireEnv），
  // 缺 seed 则 menus 自愈/login 快照路径 serviceLogin 必 throw → 503 假红。
  LAB_SAAS_SERVICE_CLIENT_ID: "lab-management",
  // REQ-2026-023（2026-10-11）：原生登录代理 saas IdP——LAB_AUTH_DEV_PASSWORD
  // 已随本地校验路径退役，不再 seed。代理 clientId 由 login route requireEnv。
  LAB_SAAS_CLIENT_ID: "lab-management",
  // readLabConfig fail-fast 组（factory.ts requireKey，等同 .env.test 值）：
  // vitest 不读 .env*，缺这些 seed 则 login/switch-tenant 路由测试全 500。
  // LAB_SSO_PROFILE 已随 no-sso 模式退役（2026-09-20），不再 seed。
  LAB_JWT_SECRET: "dev-key-32-bytes-minimum-length!",
  LAB_JWT_ISSUER: "lab-management-system",
  LAB_JWT_TTL_SECONDS: "3600",
  LAB_JWT_REFRESH_TTL_SECONDS: "604800",
  NEXT_PUBLIC_SAAS_BASE_URL: "http://localhost:5101",
  NEXT_PUBLIC_LAB_APP_CODE: "lab-management",
  NEXT_PUBLIC_SAAS_OAUTH_CLIENT_ID: "lab-management",
  // R3 calc 代理（spec 2026-11-23 G2）：calc-proxy route requireEnv，缺 seed 则 500。
  // route 测试对 env 缺失语义自行删键覆写（500 用例），其余测试走黑洞 5214 等价。
  LAB_RULES_API_URL: "http://localhost:5214",
  // rules 域直连（spec 2026-11-23 rules 域直连改造 Task 3）：env.ts 顶层 throw 组，
  // 缺 seed 则全量测试 import env.ts 即炸。rules-dispatch 测试对缺失语义自行删键覆写。
  NEXT_PUBLIC_LAB_RULES_API_URL: "http://localhost:5214",
};
for (const [k, v] of Object.entries(ADR0019_TEST_ENV)) {
  if (process.env[k] === undefined) process.env[k] = v;
}
