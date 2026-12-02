import { defineConfig } from "vitest/config";
import FnReporter from "./tests/fnReporter";

/**
 * vitest 配置。Next.js 项目里两件事必须分开：
 *  1. 排除 .next/、node_modules/，让 vitest 走原生 ESM 解析而不是 next 的编译器
 *  2. 测试默认连 ":memory:" 的 SQLite，避免污染仓库里的 data/dev.db
 *
 * 双环境约定（vitest 4 方式）：`*.dom.test.tsx` / `*.dom.test.ts` 跑 jsdom
 * （组件/页面测试，拿 tests/setup.dom.ts 的 RTL 清理 + msw node server）；
 * 其余维持 node 环境。vitest 4 已移除 environmentMatchGlobs，
 * 用 test.projects 双项目实现同款按文件名分流。
 *
 * `server-only` alias：Next 的 RSC bundler 根据上下文换 server index.js / client empty.js，
 * 但在裸 Node ESM（vitest）里直接执行会 throw。把空模块重定向到 server-only 空 stub。
 */
import { fileURLToPath } from "node:url";

const sharedExclude = ["node_modules", "dist", ".next", "src/**/*.{test,spec}.{ts,tsx}"];
// 真库分层（家族约定 CI=编译性 / gate=真库，aspnetcore Category!=RealDb /
// springboot -DexcludedGroups=pg 的 vitest 等价物）：CI 设 VITEST_SKIP_PG=1
// 排除 *-pg.test.ts——CI 的 postgres service 只有空库（db.smoke 自建 schema
// 不受影响），真库行为由本机 gate 对 lab_test 验证。
// 注意 vitest 的 CLI --exclude 不过滤文件（list/run 实测均忽略），必须走 config。
// 2026-12-02：pgExclude 双项目同挂 + glob 扩 *.dom 变体——jsdom 侧也有真库测试
// （test-records-pg.dom.test.tsx，B1 Phase3 PG 自播面），此前 jsdom project 无
// pg 门，CI 空库必炸（PostgresError: relation "test_records" does not exist 实锤）。
const pgExclude =
  process.env.VITEST_SKIP_PG === "1"
    ? ["tests/api/*-pg.test.ts", "tests/api/*-pg.dom.test.tsx"]
    : [];
const resolveAlias = {
  "@": new URL("./src", import.meta.url).pathname,
  "server-only": fileURLToPath(new URL("./tests/server-only.stub.ts", import.meta.url)),
};

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias: resolveAlias },
        // node 环境的纯逻辑测试也可能 import .tsx 组件源文件（如
        // concretePermeability.test.ts → ConcretePermeabilityCard.tsx 取纯函数），
        // 同样需要 oxc JSX 转译（与 jsdom project 同款，见下）。
        // 必须放 project 级（test 外层）——vitest 4 每个 project 自建 vite server。
        oxc: { jsx: { runtime: "automatic" } },
        test: {
          name: "node",
          environment: "node",
          include: ["tests/**/*.test.{ts,tsx}"],
          exclude: [...sharedExclude, "tests/**/*.dom.test.{ts,tsx}", ...pgExclude],
          setupFiles: ["tests/setup.ts"],
          env: { DB_PATH: ":memory:" },
          testTimeout: 10000,
          // db.smoke 的 beforeAll 要跨网跑 13 个 V*.sql，默认 10s hookTimeout 会掐死
          hookTimeout: 120000,
        },
      },
      {
        resolve: { alias: resolveAlias },
        // jsdom project 需要自己的 oxc 声明：vitest 4 组装 project vite server 时
        // 只从顶层 oxc 转发 `{ target }`（jsx 字段会被 cli-api 重建覆盖丢掉），
        // project 级的 oxc 才会进该 project 的 vite:oxc transform 插件。
        oxc: { jsx: { runtime: "automatic" } },
        test: {
          name: "jsdom",
          environment: "jsdom",
          include: ["tests/**/*.dom.test.{ts,tsx}"],
          exclude: [...sharedExclude, ...pgExclude],
          setupFiles: ["tests/setup.ts", "tests/setup.dom.ts"],
          env: { DB_PATH: ":memory:" },
          testTimeout: 10000,
          // setup.dom.ts beforeAll 动态 import vendor/msw：全量并行时各 worker 冷
          // transform 竞态可超默认 10s（单跑 122ms，全量偶发挂死整套 suite——
          // 2026-10-31 实证，挂的 suite 每轮不同）。与 node 项目 hookTimeout 同款豁免。
          hookTimeout: 120000,
        },
      },
    ],
    reporters: ["default", new FnReporter()],
  },
});
