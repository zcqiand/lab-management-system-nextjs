import { defineConfig } from "orval";
export default defineConfig({
  msw: {
    // 2026-11-17 vendor 收容修：msw 仓收容进 nextjs/vendor 后，旧兄弟相对路径
    // （../lab-management-system-shared）已断——shared 真源在 nextjs 的上一级。
    input: "../../../lab-management-system-shared/generated/openapi/openapi.yaml",
    output: {
      mode: "split",
      target: "./src/handlers.msw.ts",
      mock: {
        type: "msw",
        generateEachHttpStatus: false,
        baseURL: "http://localhost:5173",
      },
    },
  },
});
