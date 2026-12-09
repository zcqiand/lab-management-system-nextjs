// 后端配置：env 单 URL + 4 后端运行时切换（2026-09-14 用户裁定，对齐 saas 家族）。
//
// ADR-0014 的 env 单 URL 仍是「未选择时」的默认目标；本文件新增 dev/local 诊断用的
// 运行时切换语义（localStorage key `lab.api.backend`，http-client 每请求动态读取，
// 切完下一请求即生效，无需刷新）。端口表 = multi-repo-family §6（lab = 520x 段）。

import { env } from "./env";

// prod 分流（saas 家族 2026-09-13 裁定同款）：prod 构建下选择映射到 prod 域名。
// lab 家族 prod 部署现状：nextjs-self（同源 ""）；aspnetcore / springboot 无 prod
// 部署 → SELECTABLE_BACKENDS 在 prod 构建剔除。2026-09-17 msw 仓已删
//（剔除设计 Phase 4 提前）：msw 切换项与 lab-msw.xiangru.uk prodBaseUrl 移除。
const IS_PROD_BUILD = process.env.NODE_ENV === "production";

// 1.B㉒（2026-12-09 人裁）：注册表 nextjs-self → 家族标准七栈归一（镜像 lab-react
// 1.C-1 正典 `KNOWN_BACKENDS`；ktor 契约缺面挂账不入列）；nextjs 是真默认
//（DEFAULT_BACKEND_KEY），「env 默认」项从切换器退役。nextjs 条目 = 本仓 self，
// baseUrl/prodBaseUrl 均为同源空串（dev 本仓 API routes / prod nginx 反代）。
export const BACKENDS = [
  { key: "nextjs", baseUrl: "", prodBaseUrl: "" },
  {
    key: "aspnetcore",
    baseUrl: "http://localhost:5204",
    prodBaseUrl: "https://lab-aspnetcore.xiangru.uk",
  },
  {
    key: "springboot",
    baseUrl: "http://localhost:5205",
    prodBaseUrl: "https://lab-springboot.xiangru.uk",
  },
  {
    key: "rails",
    baseUrl: "http://localhost:5206",
    prodBaseUrl: "https://lab-rails.xiangru.uk",
  },
  {
    key: "fastapi",
    baseUrl: "http://localhost:5207",
    prodBaseUrl: "https://lab-fastapi.xiangru.uk",
  },
  {
    key: "laravel",
    baseUrl: "http://localhost:5210",
    prodBaseUrl: "https://lab-laravel.xiangru.uk",
  },
  {
    key: "go",
    baseUrl: "http://localhost:5211",
    prodBaseUrl: "https://lab-go.xiangru.uk",
  },
] as const;

// prod 构建下剔除无 prod 部署的项（七栈均有家族域名/self 同源）
export const SELECTABLE_BACKENDS = BACKENDS.filter(
  (b) => !IS_PROD_BUILD || b.prodBaseUrl !== undefined,
);

/** 真默认后端（2026-12-09 人裁）：浏览器未选/无效 key 一律归一到它。 */
export const DEFAULT_BACKEND_KEY = "nextjs";

function resolveBaseUrl(b: (typeof BACKENDS)[number]): string {
  return (IS_PROD_BUILD && b.prodBaseUrl) || b.baseUrl;
}

/** 选择 key → 实际 base URL（prod 返回 prod 域名，dev 返回 localhost）。 */
export function resolveSelectedBackendUrl(key: string): string {
  const hit = BACKENDS.find((b) => b.key === key);
  return hit ? resolveBaseUrl(hit) : "";
}

const BACKEND_LS_KEY = "lab.api.backend";

// token 存储 key 的 SSOT（auth-context 消费）。放本文件而不是 auth-context：
// 切后端清 token 的逻辑在这层（见 setSelectedBackend），不能反向 import tsx。
export const TOKEN_STORAGE_KEY = "lab.token";

// refresh token 独立键（2026-11-24 refresh-token 链批 R1：分存两键，access 键名不动）。
// 同样锁在本文件：切后端清键与 RT 读写 helper 都在这层。
export const REFRESH_TOKEN_STORAGE_KEY = "lab.refreshToken";

/** 当前存储的登录 token（无 / SSR / localStorage 不可用返回 null）。
 * BFF 全域 token 化（2026-09-23 P4）：裸 fetch 的业务取数模块经此附带
 * Authorization: Bearer（axios 链路走 legacy-client / http-client 拦截器）。 */
export function getToken(): string | null {
  try {
    return globalThis.localStorage?.getItem(TOKEN_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** 当前存储的 refresh token（无 / SSR / localStorage 不可用返回 null）。 */
export function getRefreshToken(): string | null {
  try {
    return globalThis.localStorage?.getItem(REFRESH_TOKEN_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** 写/清 refresh token（null = 清键）。真值守卫：空串不清不写（SSO callback
 * 的 `refreshToken ?? ""` 形状统一走 falsy 分支）。 */
export function setRefreshToken(value: string | null): void {
  try {
    if (value) globalThis.localStorage?.setItem(REFRESH_TOKEN_STORAGE_KEY, value);
    else globalThis.localStorage?.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    /* localStorage 不可用（SSR/隐私模式）：忽略 */
  }
}

/** 当前选中的后端 key。浏览器未选/无效 key 归一到 DEFAULT_BACKEND_KEY；
 * SSR（无 window/localStorage）返回 ""——服务端取数保持同源 env 语义，不归一。 */
export function getSelectedBackend(): string {
  try {
    const raw = globalThis.localStorage?.getItem(BACKEND_LS_KEY) ?? "";
    if (raw && SELECTABLE_BACKENDS.some((b) => b.key === raw)) return raw;
    return typeof window !== "undefined" ? DEFAULT_BACKEND_KEY : "";
  } catch {
    return "";
  }
}

export function setSelectedBackend(key: string): void {
  try {
    const prev = globalThis.localStorage?.getItem(BACKEND_LS_KEY) ?? "";
    if (key) localStorage.setItem(BACKEND_LS_KEY, key);
    else localStorage.removeItem(BACKEND_LS_KEY);
    // 切后端 = 换验签方：旧后端铸的 token 对新后端必然无效（各家 JWT key /
    // aud 约定不互通——2026-09-15 事故：5205 自定义 key 铸的 token 带到 5204
    // 持续 401）。真切换时清掉，让登录页自愈链路对新后端重走 SSO；
    // 同值重复 set（dropdown 重选当前项）不清，避免误伤会话。
    if (key !== prev) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      // RT 同批清（refresh-token 链批）：换验签方后旧 RT 同样无效，留着只会
      // 让刷新链拿无效 RT 打新后端 401。
      localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    }
  } catch {
    /* localStorage 不可用（SSR/隐私模式）：忽略 */
  }
}

export function getApiBaseUrl(): string {
  // 运行时切换优先；未选择时走 env。未知/已下线的 key（localStorage 跨构建遗留）
  // 命中失败 → 落 env 默认。env 空串合法（同源），不能 || 吞掉。
  const selected = getSelectedBackend();
  if (selected) {
    const hit = SELECTABLE_BACKENDS.find((b) => b.key === selected);
    if (hit) return resolveBaseUrl(hit);
  }
  return env.NEXT_PUBLIC_API_BASE_URL;
}

export function getApiMode(): string {
  // 显示标签跟随选中项（backend key）；默认档 = 真默认 nextjs（1.B㉒ 归一）。
  const selected = getSelectedBackend();
  if (selected) {
    const hit = SELECTABLE_BACKENDS.find((b) => b.key === selected);
    if (hit) return hit.key;
  }
  return env.NEXT_PUBLIC_API_MODE || DEFAULT_BACKEND_KEY;
}
