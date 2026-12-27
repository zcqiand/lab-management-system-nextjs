"use client";

// SSO 登录 orchestrator（M01.F05.I03，OAuth 2.0 授权码模式 — 镜像 lab-react）
//
// 流程：
//   1. URL 带 ?code=&state= → 验 state（防 CSRF）→ POST /api/auth/sso/callback
//      body {grant_type:authorization_code, code, redirect_uri}
//      → 拿 lab 自家 JWT → 跳 /
//   2. 已有 token → 跳 /
//   3. 否则 → 生成 state 存 sessionStorage → GET /api/auth/sso/authorize
//      query {response_type=code, client_id=lab, redirect_uri=<callback>, state=<random>}
//      → window.location = authorizeUrl（去 saas 登录页）
//
// saas 端目前还没接好（authorize 路由 + /login ?redirect= 解析），
// 所以这条路径在 dev 里只到 msw mock 层就停了 —— 但接口面是对的（OAuth 2.0 RFC 6749）。
// client_secret 仅后端持（部署 env），不入 OpenAPI yaml。

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/state/auth-context";
import {
  SELECTABLE_BACKENDS,
  getApiBaseUrl,
  getApiMode,
  setRefreshToken,
  setSelectedBackend,
} from "@/api/backend-config";
import { BackendBadge } from "@/components/app/backend-badge";
import { LanguageSwitcher } from "@/components/app/language-switcher";
import { env } from "@/api/env";
import { authSsoAuthorize, authSsoCallback } from "@/api/endpoints/auth/auth";
import { isLocale, setLocale, withLocaleParam } from "@/i18n";
import { useI18n } from "@/i18n/use-i18n";

// OAuth 2.0 client_id：lab 在 saas 注册的应用标识（apps.client_id）。
// 2026-08-28 V014/V015 seed 把 apps.client_id 从字符串 'lab-management' 收敛为固定 UUID
// 'lab-management'（3 个 saas 后端共用同一 app.id）。
// 浏览器侧走 NEXT_PUBLIC_SAAS_OAUTH_CLIENT_ID env 覆盖。
//
// ADR-0019：缺失 throw，不允许 fallback 到 UUID 字面。NEXT_PUBLIC_* 在 build
// 时内嵌 bundle，等于把 client_id 公开发到客户端——fallback 一旦命中，prod
// 即「client_id 公开 + secret 公开」双失效。
const OAUTH_CLIENT_ID = (() => {
  const v = process.env.NEXT_PUBLIC_SAAS_OAUTH_CLIENT_ID;
  if (v === undefined) {
    throw new Error(
      "NEXT_PUBLIC_SAAS_OAUTH_CLIENT_ID env is required (ADR-0019 禁字面默认值). " +
        "Set in .env.local (dev) or Dockerfile ENV (prod).",
    );
  }
  return v;
})();
const SSO_STATE_STORAGE_KEY = "lab.sso.state";
// 发起 authorize 的后端 baseUrl。三个 lab 后端同在 localhost 不同端口 —— cookie 按
// host 共享不分端口、saas code 与旧后端的 authorize 配对，切后端后旧 code/state/
// cookie 全部跨后端失效。callback 时靠这条记账识别陈旧流程，自动对新后端重走，
// 而不是把旧 code POST 过去吃 INVALID_GRANT 死锁。
const SSO_FLOW_BACKEND_KEY = "lab.sso.backend";
// 自愈重启计数（sessionStorage 跨页面加载存活 —— restart 会经历整页跳转）。
// authorize→callback→失败→再 authorize 的循环上限，防 saas 侧异常时无限打转。
const SSO_RESTART_COUNT_KEY = "lab.sso.restarts";
const SSO_MAX_RESTARTS = 1;

// 生成 OAuth 2.0 state（防 CSRF，RFC 6749 §10.12）
function generateOauthState(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// 计算 redirect_uri：lab 自己绝对地址的 /login 路径
function computeRedirectUri(): string {
  if (typeof window === "undefined") return "/login";
  return `${window.location.origin}/login`;
}

type LoginStatus =
  | { kind: "plain"; key: string; params?: Record<string, string | number> }
  | {
      kind: "restart";
      reasonKey: string;
      reasonParams?: Record<string, string | number>;
      limit: boolean;
    };

export default function LoginPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { token, setToken } = useAuth();
  const baseUrl = getApiBaseUrl();
  // hydration：getApiMode() 读 localStorage，SSR 拿不到 → 服务端渲染 env 默认、
  // 客户端首帧渲染选中项，两帧文本不一致 React 19 直接抛 hydration mismatch。
  // 首帧固定用 env 标签（与 SSR 一致），mount 后再同步切换器选择。
  const [apiMode, setApiMode] = useState<string>(env.NEXT_PUBLIC_API_MODE);
  useEffect(() => {
    setApiMode(getApiMode());
  }, []);
  const [status, setStatus] = useState<LoginStatus>({
    kind: "plain",
    key: "login.status.checking",
  });
  // SSO authorize 防重入：StrictMode dev 双调 effect、依赖（apiMode/token）变化都会
  // 重跑下方 effect；第二次 setItem 会覆盖第一个 state → saas 回跳比对必失败
  // （「state 校验失败（可能 session 过期或被攻击）」）。一次登录流程只发一次。
  const ssoStartedRef = useRef(false);
  // callback POST 已发起（本页生命周期内）。state 一次性清除后，StrictMode 第二次
  // effect / 依赖重跑会走「state 缺失」分支 —— 若此时首发的 callback 还在途，
  // 不能自愈重启（会跳转 saas 打断在途登录），静默返回即可。
  const callbackStartedRef = useRef(false);
  // state 校验已拒绝（本页生命周期内）。mismatch 分支会清 URL 上的 code/state
  // ——StrictMode dev 双调 effect 的第二跑此时看到「无 code」会误判为全新登录
  // 重启 authorize 跳 saas，把攻击/过期信号掩盖掉（e2e login AC-2 实证回归）。
  // 拒绝即冻结：后续 effect 重跑一律静默返回，停留错误页。
  const ssoRejectedRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (ssoRejectedRef.current) return;
    const url = new URL(window.location.href);

    const cleanCallbackParams = () => {
      // 清掉 URL 上的 code/state（防 reload / effect 重跑重复触发）；backend
      // 参数同批清——落地即消费，残留在 URL 上 reload 会二次触发落地链
      url.searchParams.delete("code");
      url.searchParams.delete("state");
      url.searchParams.delete("backend");
      url.searchParams.delete("locale");
      window.history.replaceState(
        null,
        "",
        url.pathname +
          (url.searchParams.toString() ? `?${url.searchParams.toString()}` : ""),
      );
    };

    const startAuthorize = () => {
      // 防重入（ssoStartedRef）：StrictMode dev 双调 effect、依赖变化重跑时，
      // 第二次 setItem 会覆盖第一个 state → saas 回跳比对必失败。
      if (ssoStartedRef.current) return;
      ssoStartedRef.current = true;
      // 调用时新鲜读基址（非渲染期闭包 baseUrl）：backend 回传落地 / 记账链
      // 重走要求对新后端发起 authorize，闭包值是旧渲染快照会打回旧后端。
      const authorizeBaseUrl = getApiBaseUrl();
      setStatus({
        kind: "plain",
        key: "login.status.redirecting",
        params: { backend: apiMode },
      });
      const csrfState = generateOauthState();
      sessionStorage.setItem(SSO_STATE_STORAGE_KEY, csrfState);
      sessionStorage.setItem(SSO_FLOW_BACKEND_KEY, authorizeBaseUrl);
      authSsoAuthorize(
        {
          response_type: "code",
          client_id: OAUTH_CLIENT_ID,
          redirect_uri: computeRedirectUri(),
          state: csrfState,
        },
        { baseURL: authorizeBaseUrl },
      )
        .then((res) => {
          const data = res as { authorizeUrl?: string };
          const authorizeUrl = data?.authorizeUrl;
          console.log("[lab/login] authorizeUrl=", authorizeUrl);
          if (authorizeUrl) {
            window.location.href = withLocaleParam(authorizeUrl);
          } else {
            setStatus({ kind: "plain", key: "login.status.authorizeUrlMissing" });
            sessionStorage.removeItem(SSO_STATE_STORAGE_KEY);
            ssoStartedRef.current = false;
          }
        })
        .catch((err: unknown) => {
          console.error("[lab/login] authSsoAuthorize failed:", err);
          setStatus({
            kind: "plain",
            key: "login.status.authorizeFailed",
            params: { backend: apiMode, message: (err as Error).message },
          });
          sessionStorage.removeItem(SSO_STATE_STORAGE_KEY);
          ssoStartedRef.current = false; // 失败后允许重试
        });
    };

    // 自愈：陈旧流程（后端切换 / state 过期 / 换 token 失败）不挂死，
    // 清掉残留 code/state 直接重走一次（上限 SSO_MAX_RESTARTS 防循环）。
    // 原因存 key+params，切换语言后状态文案跟随重译。
    const restartAuthorize = (
      reasonKey: string,
      reasonParams?: Record<string, string | number>,
    ) => {
      const n = Number(sessionStorage.getItem(SSO_RESTART_COUNT_KEY) ?? "0");
      if (n >= SSO_MAX_RESTARTS) {
        sessionStorage.removeItem(SSO_RESTART_COUNT_KEY);
        setStatus({ kind: "restart", reasonKey, reasonParams, limit: true });
        return;
      }
      sessionStorage.setItem(SSO_RESTART_COUNT_KEY, String(n + 1));
      setStatus({ kind: "restart", reasonKey, reasonParams, limit: false });
      startAuthorize();
    };

    // 1. URL 带 code+state（saas OAuth 2.0 回调） → 验 state → POST callback → 存 token → 跳 /
    const code = url.searchParams.get("code");
    const stateParam = url.searchParams.get("state");
    const fromParam = url.searchParams.get("from");
    if (code && stateParam) {
      const expectedState = sessionStorage.getItem(SSO_STATE_STORAGE_KEY);
      const flowBackend = sessionStorage.getItem(SSO_FLOW_BACKEND_KEY);
      if (!expectedState || expectedState !== stateParam) {
        if (callbackStartedRef.current) return;
        ssoRejectedRef.current = true;
        // state 不匹配 = session 过期或 state 被偷换（CSRF 语义）——与 react/vue
        // 同语义：停留 /login 显示错误让人重登，不静默自愈重启跳 saas
        //（自动重启会把攻击/过期信号掩盖掉，e2e login AC-2 实证）。
        sessionStorage.removeItem(SSO_STATE_STORAGE_KEY);
        cleanCallbackParams();
        setStatus({ kind: "plain", key: "login.status.stateInvalid" });
        return;
      }
      // 跳板回传的后端选择（2026-12-13 人裁：回传 backend 参数接线）：saas 登录页
      // 切换器选择随 OAuth 回跳以 ?backend= 带回。state 校验通过后才落地（防伪造
      // URL 翻用户后端偏好）；无效 key 忽略。落地后走既有记账链：新旧基址不一致
      // → 清残留对新后端重走 SSO。
      const backendParam = url.searchParams.get("backend");
      if (backendParam && SELECTABLE_BACKENDS.some((b) => b.key === backendParam)) {
        setSelectedBackend(backendParam);
        // 同值 React bail-out；真变化时刷新切换器显示与「正在跳 saas」文案
        setApiMode(backendParam);
      }
      // 跳板回传的语言选择（2026-12-26 六语试点）：saas 登录页切换器选择随
      // OAuth 回跳以 ?locale=<code> 带回；state 校验通过后才落地（防伪造 URL
      // 翻语言偏好）；无效值忽略。
      const localeParam = url.searchParams.get("locale");
      if (isLocale(localeParam)) {
        setLocale(localeParam);
      }
      // 落地后新鲜读基址——闭包 baseUrl 是渲染期快照，拿不到刚落地的选择
      const effectiveBaseUrl = getApiBaseUrl();
      if (
        flowBackend !== null &&
        flowBackend !== effectiveBaseUrl &&
        !callbackStartedRef.current
      ) {
        // 后端已切换：旧 code 只与旧后端的 authorize 配对（cookie 也是旧后端的
        // —— cookie 按 host 共享不分端口），POST 新后端必 INVALID_GRANT。
        sessionStorage.removeItem(SSO_STATE_STORAGE_KEY);
        cleanCallbackParams();
        restartAuthorize("login.status.reason.backendChanged");
        return;
      }
      // state 一次性：验证通过立即清掉（也兜住 StrictMode 双调不二次 POST）
      sessionStorage.removeItem(SSO_STATE_STORAGE_KEY);
      callbackStartedRef.current = true;
      setStatus({ kind: "plain", key: "login.status.exchangingToken" });
      authSsoCallback(
        {
          grant_type: "authorization_code",
          code,
          redirect_uri: computeRedirectUri(),
          // RFC 6749 §4.1.3 + shared 契约四字段：state 原样回传（后端 cookie 校验 CSRF）
          state: stateParam,
        },
        { baseURL: effectiveBaseUrl },
      )
        .then((resp) => {
          const data = resp as { token?: string; refreshToken?: string };
          if (data.token) {
            sessionStorage.removeItem(SSO_RESTART_COUNT_KEY);
            setToken(data.token);
            // RT 分存第二键（refresh-token 链批 R1 + 终审修复波）：恒覆写——
            // SSO callback 是全新登录（可能换了身份），saas 未发 RT 时路由省略
            // 键，必须清掉上一身份的陈旧 RT（否则刷新链换出错误会话）。与
            // switch-tenant 的「保留现有 RT」裁定相反：login 是新 grant，
            // switch 是同 grant 换租户。
            setRefreshToken(data.refreshToken ?? null);
            cleanCallbackParams();
            router.replace(fromParam ?? "/");
          } else {
            restartAuthorize("login.status.reason.noToken");
          }
        })
        .catch(() => restartAuthorize("login.status.reason.exchangeFailed"));
      return;
    }

    // 无 code 参数 = 全新进入登录页 → 重置自愈计数（新意图重新计上限）
    sessionStorage.removeItem(SSO_RESTART_COUNT_KEY);

    // 2. 已有 token → 跳 /
    if (token) {
      setStatus({ kind: "plain", key: "login.status.loggedInRedirecting" });
      router.replace("/");
      return;
    }

    // 3. 调 SSO authorize → 跳 saas
    startAuthorize();
  }, [apiMode, baseUrl, router, setToken, token]);

  const statusText =
    status.kind === "plain"
      ? t(status.key, status.params)
      : t(status.limit ? "login.status.restartLimit" : "login.status.restarting", {
          reason: t(status.reasonKey, status.reasonParams),
        });
  const saasBaseUrl = process.env.NEXT_PUBLIC_SAAS_BASE_URL ?? "";

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-slate-100 via-white to-slate-200 p-4"
      data-fn="M01.F05.I03"
      data-testid="login-page-sso-orchestrator"
    >
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-2">
          <CardTitle className="break-words text-lg">{t("app.title")}</CardTitle>
          <CardDescription className="break-words">{t("login.subtitle")}</CardDescription>
          {/* 2026-12-26 多语言试点：登录页选语言（六语，默认 zh-CN） */}
          <div className="pt-1">
            <LanguageSwitcher />
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-600">
          <p className="break-words">{statusText}</p>
          <p className="break-words text-xs text-slate-400">{t("login.flowHint")}</p>
          <p className="break-words text-xs text-slate-400">
            {t("login.demoBackend")}
            <span className="font-medium">{apiMode}</span>
            {t("login.platformSuffix", { saasBaseUrl })}
          </p>
          {/* 1.B㉒（2026-12-09 人裁）：切换器只放登录界面（app-shell 内页挂载已撤） */}
          <BackendBadge variant="plain" />
          <div className="pt-2 border-t">
            <a href="/" className="text-blue-600 hover:underline text-xs">
              {t("login.backHome")}
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
