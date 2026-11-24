// HTTP client — axios + 1:1 endpoint mapping via local orval codegen.
//
// 与 lab-react 的 http-client.ts 同款，但 nextjs 有 SSR 维度：
//   - 客户端组件：本文件 + .client.tsx 后缀消费方走 axios 拦截
//   - 服务端组件：直接用 pg client / 或走 fetch 拿 raw token
//
// 本仓库「nextjs 即后端」模式下，'nextjs' 模式的 baseUrl 是 ""，
// 客户端组件发出的 fetch/axios 会自动命中本仓 API routes（src/app/api/.../route.ts）。

import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { getApiBaseUrl } from "./backend-config";
import { resolveRulesDispatch, resolveRequestUrl } from "./rules-dispatch";

/**
 * rules 域直连（spec 2026-11-23 Task 4）：axios 请求命中 rules 域前缀时把
 * baseURL 覆写为 rules base（url 保持相对 path 交 axios 拼接）。"" 同源语义下
 * 覆写为 ""，与现行同源行为等价；未命中维持现行 baseURL 逻辑。
 * 返回是否命中——命中必须短路后续兜底（"" 是 falsy，不短路会被运行时切换
 * 的后端 base 二次覆写）。
 */
function applyRulesDispatchBaseURL(config: { url?: string; baseURL?: string }): boolean {
  const rulesBase = resolveRulesDispatch(config.url ?? "");
  if (rulesBase !== null) {
    config.baseURL = rulesBase;
    return true;
  }
  return false;
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API ${status}`);
    this.status = status;
    this.body = body;
  }
}

export function toApiError(err: unknown): ApiError {
  if (axios.isAxiosError(err)) {
    const axErr = err as AxiosError<unknown>;
    return new ApiError(
      axErr.response?.status ?? 0,
      axErr.response?.data ?? null,
      axErr.message,
    );
  }
  if (err instanceof ApiError) return err;
  if (err instanceof Error) return new ApiError(0, null, err.message);
  return new ApiError(0, null, String(err));
}

/**
 * 注入运行时 baseUrl + Bearer token + withCredentials + 401 单飞刷新。
 * 在 auth-context 模块加载时调一次（客户端引导，见该文件说明）。
 * 幂等 = eject 旧拦截器再装新的：重复调用（HMR / 意外二次引导）不叠加，
 * 链尾旧闭包覆盖新 token 的 pileup 是 lab-react 踩过的坑。
 *
 * onUnauthorized：任一请求 401 时回调（401 且刷新失败时落匿名链路）；
 * tryRefresh：401 时单飞刷新入口（成功回新 access token 则重放一次，_retry
 * 防循环；失败落 onUnauthorized）。两参缺省时不装行为——is401 门槛含
 * onUnauthorized 已装判断，旧 1 参调用方行为完全不变。
 * 镜像 lab-react efe7f04 同款（2026-11-24 refresh-token 链批）。
 */
type UnauthorizedHandler = () => void;
type TryRefresh = () => Promise<string | null>;
let currentOnUnauthorized: UnauthorizedHandler | null = null;
let currentTryRefresh: TryRefresh | null = null;

// 单飞：并发 401 共享同一次 refresh。
let refreshInflight: Promise<string | null> | null = null;

let interceptorId: number | null = null;
let responseInterceptorId: number | null = null;

export function installHttpClient(
  getToken: () => string | null,
  onUnauthorized?: UnauthorizedHandler,
  tryRefresh?: TryRefresh,
): void {
  // 测试环境可能把 axios mock 成无拦截器面的对象 —— 引导装不上就跳过，
  // 别让模块加载炸掉（真实 axios 恒有 interceptors）。
  if (!axios?.interceptors?.request?.use) return;
  if (onUnauthorized) currentOnUnauthorized = onUnauthorized;
  if (tryRefresh) currentTryRefresh = tryRefresh;
  if (interceptorId !== null) {
    axios.interceptors.request.eject(interceptorId);
  }
  interceptorId = axios.interceptors.request.use((config) => {
    // rules 域直连（spec 2026-11-23 Task 4）：命中前缀覆写 baseURL，其余走现行逻辑
    const rulesHit = applyRulesDispatchBaseURL(config);
    if (!rulesHit && !config.baseURL) {
      config.baseURL = getApiBaseUrl();
    }
    // 跨源后端（aspnetcore/springboot）的 SSO state cookie 依赖 withCredentials：
    // 没有它，跨源响应的 Set-Cookie 不被存储、后续请求也不携带（lab-aspnetcore
    // StateCookieManager 报 "missing lab_sso_state cookie" → 500）。同源模式无副作用。
    // 后端 CORS 已配 AllowCredentials（labFrontend policy）。镜像 lab-react 同款。
    config.withCredentials = true;
    const token = getToken();
    // _retry 的重放请求已由 401 handler 写入新 Authorization，
    // getToken 的旧 token 不再覆盖（getToken 返回 null 时也保留原头）。
    if (token && !(config as InternalAxiosRequestConfig & { _retry?: boolean })._retry) {
      config.headers.set("Authorization", `Bearer ${token}`);
    }
    return config;
  });
  if (responseInterceptorId !== null) {
    axios.interceptors.response.eject(responseInterceptorId);
  }
  responseInterceptorId = axios.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      const is401 =
        axios.isAxiosError(error) &&
        error.response?.status === 401 &&
        currentOnUnauthorized !== null;
      if (!is401) return Promise.reject(error);

      const config = error.config as
        (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
      const url = config?.url ?? "";
      // refresh 端点自身 401：不重入，直接落 onUnauthorized。
      if (
        !currentTryRefresh ||
        !config ||
        url.includes("/api/auth/refresh") ||
        config._retry
      ) {
        currentOnUnauthorized?.();
        return Promise.reject(error);
      }

      // 单飞刷新：await 共享 inflight；null = 刷新失败 → 回匿名链路。
      const token = await (refreshInflight ??= currentTryRefresh().finally(() => {
        refreshInflight = null;
      }));
      if (token === null) {
        currentOnUnauthorized?.();
        return Promise.reject(error);
      }

      // 重放一次（_retry 防循环）；新 Authorization 覆盖旧头。
      // rules 前缀命中的请求：config 原样重放，请求拦截器重跑仍命中前缀，
      // baseURL 维持 rules base（直连不被同源 base 冲掉）。
      config._retry = true;
      config.headers.set("Authorization", `Bearer ${token}`);
      return axios.request(config);
    },
  );
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...options.headers,
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  // rules 域直连（spec 2026-11-23 Task 4）：URL 终态统一经 rules-dispatch 分流
  const res = await fetch(resolveRequestUrl(path), {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
