// 界面文案目录（六语：zh-CN / zh-TW / en / ja / de / es）。
//
// 2026-12-26 多语言试点（方案 A：只翻译 UI chrome，测试/演示数据保持中文）。
// 默认 zh-CN，保持既有测试断言与选择器不变；键集合由 zh-CN 类型强制对齐，
// 占位符集合由 tests/api/i18n.dom.test.ts 钉住。

import { INNER_MESSAGES } from "./inner-messages";

export const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "de", "es"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "zh-CN";

export const LANGUAGE_NAMES: Record<Locale, string> = {
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  en: "English",
  ja: "日本語",
  de: "Deutsch",
  es: "Español",
};

const zhCN = {
  "language.switch": "界面语言",
  "backend.switch": "切换后端",
  "app.title": "建筑工程实验室管理系统-Next.js",
  "login.subtitle": "SSO 登录（OAuth 2.0 授权码模式）",
  "login.flowHint":
    "流程：lab /login → saas /authorize → saas 登录 → 带 code 回 lab /login → lab 后端换 token",
  "login.demoBackend": "demo 后端：",
  "login.platformSuffix": " · SaaS 多租户多应用身份平台：{saasBaseUrl}",
  "login.backHome": "返回首页",
  "login.status.checking": "检查登录态...",
  "login.status.redirecting": "未登录，正在跳 saas（backend={backend}）...",
  "login.status.authorizeUrlMissing": "authorizeUrl 缺失，请检查 msw / saas 配置",
  "login.status.authorizeFailed": "authorize 调用失败（{backend}）：{message}",
  "login.status.stateInvalid": "state 校验失败（可能 session 过期或被攻击），请重新登录",
  "login.status.exchangingToken": "拿到 saas code，正在换 token...",
  "login.status.loggedInRedirecting": "已登录，正在跳转...",
  "login.status.reason.backendChanged": "检测到后端已切换",
  "login.status.reason.noToken": "code 换 token 失败：响应无 token",
  "login.status.reason.exchangeFailed": "code 换 token 失败",
  "login.status.restarting": "{reason}，正在重新发起登录...",
  "login.status.restartLimit": "{reason}；自动重试已达上限，请重新登录",
  ...INNER_MESSAGES["zh-CN"],
} as const;

export type MessageKey = keyof typeof zhCN;

const zhTW: Record<MessageKey, string> = {
  "language.switch": "介面語言",
  "backend.switch": "切換後端",
  "app.title": "建築工程實驗室管理系統-Next.js",
  "login.subtitle": "SSO 登入（OAuth 2.0 授權碼模式）",
  "login.flowHint":
    "流程：lab /login → saas /authorize → saas 登入 → 帶 code 回 lab /login → lab 後端換 token",
  "login.demoBackend": "demo 後端：",
  "login.platformSuffix": " · SaaS 多租戶多應用身分平台：{saasBaseUrl}",
  "login.backHome": "返回首頁",
  "login.status.checking": "檢查登入狀態...",
  "login.status.redirecting": "未登入，正在跳 saas（backend={backend}）...",
  "login.status.authorizeUrlMissing": "authorizeUrl 缺少，請檢查 msw / saas 設定",
  "login.status.authorizeFailed": "authorize 呼叫失敗（{backend}）：{message}",
  "login.status.stateInvalid": "state 驗證失敗（可能 session 過期或被攻擊），請重新登入",
  "login.status.exchangingToken": "已取得 saas code，正在交換 token...",
  "login.status.loggedInRedirecting": "已登入，正在跳轉...",
  "login.status.reason.backendChanged": "偵測到後端已切換",
  "login.status.reason.noToken": "code 換 token 失敗：回應無 token",
  "login.status.reason.exchangeFailed": "code 換 token 失敗",
  "login.status.restarting": "{reason}，正在重新發起登入...",
  "login.status.restartLimit": "{reason}；自動重試已達上限，請重新登入",
  ...INNER_MESSAGES["zh-TW"],
};

const en: Record<MessageKey, string> = {
  "language.switch": "Language",
  "backend.switch": "Switch backend",
  "app.title": "Construction Lab Management System - Next.js",
  "login.subtitle": "SSO sign-in (OAuth 2.0 authorization code flow)",
  "login.flowHint":
    "Flow: lab /login → SaaS /authorize → SaaS sign-in → return to lab /login with code → lab backend exchanges for token",
  "login.demoBackend": "Demo backend: ",
  "login.platformSuffix":
    " · SaaS multi-tenant multi-app identity platform: {saasBaseUrl}",
  "login.backHome": "Back to home",
  "login.status.checking": "Checking sign-in status...",
  "login.status.redirecting": "Not signed in, redirecting to SaaS (backend={backend})...",
  "login.status.authorizeUrlMissing":
    "authorizeUrl is missing. Check the msw / SaaS configuration.",
  "login.status.authorizeFailed": "authorize call failed ({backend}): {message}",
  "login.status.stateInvalid":
    "State verification failed (session may have expired or been tampered with). Please sign in again.",
  "login.status.exchangingToken": "Received SaaS code, exchanging for token...",
  "login.status.loggedInRedirecting": "Signed in, redirecting...",
  "login.status.reason.backendChanged": "Backend switch detected",
  "login.status.reason.noToken":
    "Failed to exchange code for token: response has no token",
  "login.status.reason.exchangeFailed": "Failed to exchange code for token",
  "login.status.restarting": "{reason}. Restarting sign-in...",
  "login.status.restartLimit":
    "{reason}. Automatic retry limit reached; please sign in again.",
  ...INNER_MESSAGES.en,
};

const ja: Record<MessageKey, string> = {
  "language.switch": "表示言語",
  "backend.switch": "バックエンドを切り替え",
  "app.title": "建築工学実験室管理システム-Next.js",
  "login.subtitle": "SSO ログイン（OAuth 2.0 認可コードフロー）",
  "login.flowHint":
    "フロー：lab /login → saas /authorize → saas ログイン → code 付きで lab /login に戻る → lab バックエンドで token 交換",
  "login.demoBackend": "デモバックエンド：",
  "login.platformSuffix":
    " · SaaS マルチテナント・マルチアプリ ID プラットフォーム：{saasBaseUrl}",
  "login.backHome": "ホームに戻る",
  "login.status.checking": "ログイン状態を確認中...",
  "login.status.redirecting":
    "未ログインのため SaaS へリダイレクト中（backend={backend}）...",
  "login.status.authorizeUrlMissing":
    "authorizeUrl がありません。msw / saas の設定を確認してください。",
  "login.status.authorizeFailed":
    "authorize 呼び出しに失敗しました（{backend}）：{message}",
  "login.status.stateInvalid":
    "state の検証に失敗しました（セッションの期限切れまたは改ざんの可能性があります）。もう一度ログインしてください。",
  "login.status.exchangingToken": "SaaS の code を取得しました。token と交換中...",
  "login.status.loggedInRedirecting": "ログイン済み、リダイレクト中...",
  "login.status.reason.backendChanged": "バックエンドの切り替えを検出しました",
  "login.status.reason.noToken": "code の token 交換に失敗：応答に token がありません",
  "login.status.reason.exchangeFailed": "code の token 交換に失敗",
  "login.status.restarting": "{reason}。ログインを再開始しています...",
  "login.status.restartLimit":
    "{reason}。自動再試行の上限に達しました。もう一度ログインしてください。",
  ...INNER_MESSAGES.ja,
};

const de: Record<MessageKey, string> = {
  "language.switch": "Sprache",
  "backend.switch": "Backend wechseln",
  "app.title": "Bauingenieur-Laborverwaltungssystem – Next.js",
  "login.subtitle": "SSO-Anmeldung (OAuth 2.0 Authorization Code Flow)",
  "login.flowHint":
    "Ablauf: lab /login → SaaS /authorize → SaaS-Anmeldung → mit Code zurück zu lab /login → lab-Backend tauscht Token",
  "login.demoBackend": "Demo-Backend: ",
  "login.platformSuffix":
    " · SaaS Identity-Plattform für mehrere Mandanten und Apps: {saasBaseUrl}",
  "login.backHome": "Zurück zur Startseite",
  "login.status.checking": "Anmeldestatus wird geprüft...",
  "login.status.redirecting":
    "Nicht angemeldet, Weiterleitung zu SaaS (backend={backend})...",
  "login.status.authorizeUrlMissing":
    "authorizeUrl fehlt. Bitte msw-/SaaS-Konfiguration prüfen.",
  "login.status.authorizeFailed":
    "authorize-Aufruf fehlgeschlagen ({backend}): {message}",
  "login.status.stateInvalid":
    "State-Prüfung fehlgeschlagen (Sitzung abgelaufen oder manipuliert). Bitte melden Sie sich erneut an.",
  "login.status.exchangingToken": "SaaS-Code erhalten, Token wird ausgetauscht...",
  "login.status.loggedInRedirecting": "Angemeldet, Weiterleitung läuft...",
  "login.status.reason.backendChanged": "Backend-Wechsel erkannt",
  "login.status.reason.noToken":
    "Code-Token-Austausch fehlgeschlagen: Antwort enthält kein Token",
  "login.status.reason.exchangeFailed": "Code-Token-Austausch fehlgeschlagen",
  "login.status.restarting": "{reason}. Anmeldung wird neu gestartet...",
  "login.status.restartLimit":
    "{reason}. Automatische Wiederholungsgrenze erreicht; bitte erneut anmelden.",
  ...INNER_MESSAGES.de,
};

const es: Record<MessageKey, string> = {
  "language.switch": "Idioma",
  "backend.switch": "Cambiar backend",
  "app.title": "Sistema de gestión de laboratorio de ingeniería civil - Next.js",
  "login.subtitle": "Inicio de sesión SSO (flujo de código de autorización OAuth 2.0)",
  "login.flowHint":
    "Flujo: lab /login → SaaS /authorize → inicio de sesión SaaS → vuelve a lab /login con el código → el backend de lab canjea el token",
  "login.demoBackend": "Backend de demostración: ",
  "login.platformSuffix":
    " · Plataforma de identidad SaaS multiinquilino y multiaplicación: {saasBaseUrl}",
  "login.backHome": "Volver al inicio",
  "login.status.checking": "Comprobando estado de sesión...",
  "login.status.redirecting":
    "Sesión no iniciada, redirigiendo a SaaS (backend={backend})...",
  "login.status.authorizeUrlMissing":
    "Falta authorizeUrl. Revise la configuración de msw / SaaS.",
  "login.status.authorizeFailed": "Error al llamar a authorize ({backend}): {message}",
  "login.status.stateInvalid":
    "Falló la verificación de state (la sesión puede haber caducado o haber sido manipulada). Inicie sesión de nuevo.",
  "login.status.exchangingToken": "Código de SaaS recibido, canjeando por token...",
  "login.status.loggedInRedirecting": "Sesión iniciada, redirigiendo...",
  "login.status.reason.backendChanged": "Se detectó un cambio de backend",
  "login.status.reason.noToken":
    "Error al canjear el código por token: la respuesta no contiene token",
  "login.status.reason.exchangeFailed": "Error al canjear el código por token",
  "login.status.restarting": "{reason}. Reiniciando el inicio de sesión...",
  "login.status.restartLimit":
    "{reason}. Se alcanzó el límite de reintentos automáticos; inicie sesión de nuevo.",
  ...INNER_MESSAGES.es,
};

export const MESSAGES: Record<Locale, Record<MessageKey, string>> = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
};
