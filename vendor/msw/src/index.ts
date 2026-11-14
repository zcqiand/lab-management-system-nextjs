// Public API surface for @lab/management-system-msw
// Note: setupNodeMocks is NOT re-exported here — it pulls msw/node which fails
// to bundle in browser environments. Import directly from
// "@lab/management-system-msw/node" if you need it (test setup only).
// ADR-0012 + v0.3.0: Service Worker mode 完全删除（msw/browser 不再 re-export）；
// 浏览器侧 MSW 走 @mswjs/http-middleware 起的独立 HTTP server（src/server.ts）。
// B1 Phase4 Task 13：fixtures 导出面删除（种子唯一源=shared/seeds，测试基建
// = src/canned.ts 最小 canned 集）；包面只留 handlers/node/jwt-signer/templates。
export { handlers } from "./handlers-array";
