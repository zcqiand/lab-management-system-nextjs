import { defineConfig } from "orval";

// orval config — produces TS api-client from shared OpenAPI.
// Source: ../lab-management-system-shared/generated/openapi/openapi.yaml
//
// client: 'axios-functions'（保持）— nextjs 服务端组件用 plain function（不挂 react hook）。
//
// 兼容 axios 1.7+ 的 strict-mode 类型：
//   'axios-functions' 默认生成 `Promise<TData>` 函数签名，但 axios 1.7 的 axios.get 返回
//   Promise<AxiosResponseResult<...>>（5-arg 条件类型），与函数声明的 Promise<AxiosResponse<...>>
//   在 strict mode 下不兼容（TS2322）。
//   override.mutator 用 customFetch 把返回类型 cast 成 any，绕过 strict-mode 推断（仅影响
//   orval 输出，不影响运行时）。这是 orval 官方推荐的 axios 兼容性 workaround。
//
// Architecture (spec §2.1, saas-react PR #8 pilot):
// - mode: "tags-split" — 按 shared tsp 的 @tag 拆成多文件，schemas 抽到 model/ 子目录
// - target: 目录（不是文件）—— orval tags-split 必须 dir，不能 file
// - schemas: 单独 model/ 目录—— schemas 跨 tag 复用，集中放便于 import + tree-shaking
export default defineConfig({
  lab: {
    input: {
      target: "../lab-management-system-shared/generated/openapi/openapi.yaml",
      filters: {
        mode: "exclude",
        tags: ["frontend-bind-meta"],
      },
    },
    output: {
      mode: "tags-split",
      target: "./src/api/endpoints",
      schemas: "./src/api/endpoints/model",
      // clean：生成前清空目标目录（2026-09-17 SSOT 清理）——tags-split 不会删除
      // 已从契约移除的 tag 旧目录/旧模型，残留死 hooks 固化进仓库。整个 endpoints/
      // 目录 must stay orval-owned：手写文件一律放 src/api/ 下，不得混入。
      clean: ["./src/api/endpoints"],
      client: "axios-functions",
      override: {
        useDates: false,
        mutator: {
          path: "./src/api/mutator/custom-fetch.ts",
          name: "customFetch",
        },
      },
    },
  },
  // REQ-2026-044 批②（ADR-0061 2026-12-13 人裁）：M06/M04 域 SSOT 迁 rules 仓，
  // 生成源切换双 entry——本 entry 后跑（clean 只挂 lab entry，本 entry 追加写），
  // 产出 8 个 M06/M04 tag 目录（inspection-dictionary/inspection-catalog/
  // technical-requirements/calculation-methods/report-names/param-interfaces/
  // report-name-interfaces/calc），tag/operationId 与旧 shared 生成物同形状，
  // 业务 import 零改动。rules 是本地源，freshness 由 rules 仓自身 gate 承担。
  labRules: {
    input: {
      target: "../lab-management-system-rules/generated/openapi/openapi.yaml",
      filters: {
        mode: "exclude",
        tags: ["frontend-bind-meta"],
      },
    },
    output: {
      mode: "tags-split",
      target: "./src/api/endpoints",
      schemas: "./src/api/endpoints/model",
      client: "axios-functions",
      override: {
        useDates: false,
        mutator: {
          path: "./src/api/mutator/custom-fetch.ts",
          name: "customFetch",
        },
      },
    },
  },
});
