# =============================================================================
# lab-management-system-nextjs — 生产镜像
#
#   builder  → 装 deps + gen:shared(orval → src/api/endpoints/) + next build
#   runtime  → node:24-slim + standalone server, 监听 PORT=5201
#
# 数据库:PostgreSQL(远程)。容器内不持有 DB 文件 —— 运行期必须通过 DATABASE_URL
#         环境变量注入连接串(由 VPS saas.env 注入)。
#         `pg` 是 native binding, 不能打入 server bundle 普通产物 —— Next 默认
#         external + serverExternalPackages: ["pg"] 显式声明。
#
# generated/schema.ts:CI deploy job 在 docker build 之前对 postgres service 跑
#                   sync-db + drizzle-kit pull,产物落 generated/schema.ts。
#                   本 Dockerfile 直接 COPY . . 就能拿到。
#
# 迁移 / seed:runtime entrypoint 跑 scripts/sync-db.mjs + scripts/seed-db.mjs
#         (seed 仅首启执行,靠 __schema_migrations 是否为空判断)。
#
# 端口:容器内 next start 监听 :5201;VPS nginx 反代到 publish 出的端口(默认 8022)。
#
# 节点用户:slim 镜像只有 root;我们用 `node` 用户跑 next。
# =============================================================================


# ---------- Stage 1: builder ----------
FROM node:24-slim AS builder
WORKDIR /app

# 硬约束:npm 依赖一律走 npmmirror(CLAUDE.md §2)。
RUN npm config set registry https://registry.npmmirror.com

# node:24-slim 默认无 git / ca-certificates,装上以 clone sibling 仓
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# 拉 sibling 仓（gen:shared 需要 shared sibling 存在）
# msw: package.json 的 @lab/management-system-msw@file:vendor/msw（已 2026-09-23
#   2cb61b6 vendor 进仓内；msw 仓 2026-09-17 已删，不能再 clone sibling）
# shared: npm run gen:shared emit-openapi 读 ../lab-management-system-shared
RUN git clone --depth 1 https://github.com/zcqiand/lab-management-system-shared.git ../lab-management-system-shared

# rules sibling（REQ-2026-044 批② labRules orval entry 读
# ../lab-management-system-rules/generated/openapi/openapi.yaml——生成物已入库，
# clone 即得。v0.3.98 首航实锤漏 clone=Docker build orval ENOENT deploy 红）
RUN git clone --depth 1 https://github.com/zcqiand/lab-management-system-rules.git ../lab-management-system-rules

# vendor/msw 必须先 COPY 进容器：package.json 的 file:vendor/msw 依赖在
# `npm install` 阶段就要解析；COPY . . 是后续步骤（line 56 起），会把
# vendor/msw 也带进去但 npm install 早跑完了——ENOENT path /app/vendor/msw/package.json
# 会让 file: 依赖解不出，exit 254。
COPY vendor/msw ./vendor/msw

COPY package.json package-lock.json ./
# 用 npm install 不是 npm ci：package.json 引用 file:vendor/msw
# (file path 版本,无具体版本号)，旧 lockfile 锁了 0.1.0 → npm ci 严格不匹配。
# npm install 按 package.json + vendor/msw 实际版本安装，自动重写 lockfile。
# --legacy-peer-deps 兼容某些宽松 peer 依赖。
# --install-links: file: 依赖打包复制进 node_modules 而不是 symlink 回 vendor/msw。
#   symlink 时 TS/webpack 解析到 vendor/msw 真实路径，跨过 boundary 但 dev 装
#   链上 msw 依赖，import "msw" 往上找不到 → build 阶段 module not found。
#   复制后 msw/jose 等依赖提升到 /app/node_modules，解析恢复。
RUN npm install --install-links --legacy-peer-deps --no-audit --no-fund

# standalone build 不连 DB(除非某 route 顶层 open DB):gen:shared 只读
# yaml 不连 DB;sync-db / seed-db / drizzle-pull 留到 CI deploy job 跑。
COPY . .
# next build 的 "Collecting page data" 会 import 路由 handler → 触发 src/db/index.ts
# 模块加载(顶层 throw if !DATABASE_URL)。给个占位 URL 让 build 过,runtime 真正
# DATABASE_URL 由 deploy 阶段 saas.env 注入(ADR-0009)。
ARG DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder?schema=public
ENV DATABASE_URL=${DATABASE_URL}
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* build-time 烘焙进 client bundle(2026-08-28 起 .env.production
# gitignored,Docker build context 里没有它):prod 值在此显式声明,语义与原
# .env.production 完全一致。空串 = 同源走本仓 /api/* Route Handler(ADR-0014)。
ENV NEXT_PUBLIC_API_BASE_URL=""
ENV NEXT_PUBLIC_API_MODE=nextjs
ENV NEXT_PUBLIC_SAAS_BASE_URL=https://saas-nextjs.xiangru.uk
ENV NEXT_PUBLIC_LAB_APP_CODE=lab-management
# rules 域直连（spec 2026-11-23 Task 6 / 终审修1）：src/api/env.ts:38-44 对
# NEXT_PUBLIC_LAB_RULES_API_URL 同款模块顶层 undefined-throw，且被三链 transport
# 全量引用——运行时 lab.env 注入对 client bundle 无效，必须在此 build-time 烘焙。
ENV NEXT_PUBLIC_LAB_RULES_API_URL=https://lab-rules.xiangru.uk
# ADR-0019:login/page.tsx 顶层 throw if undefined(删了 UUID 字面兜底),
# next build "Collecting page data" 阶段即崩。NEXT_PUBLIC_* build-time 烘焙进
# bundle,运行时 lab.env 注入对 client 侧无效,必须在此声明。
ENV NEXT_PUBLIC_SAAS_OAUTH_CLIENT_ID=lab-management
RUN npm run build
# public/ 兜底（2026-12-04 v0.3.95 首航指纹）：docx 退役批把 public/ 内容清空后
# git 不跟踪空目录，CI 克隆无 public/ → runtime 段 COPY --from=builder /app/public
# 缺源即红（buildkit 经典 COPY 缺源不宽容，「不存在也 COPY」旧注释证伪）。build 后
# mkdir 兜底空目录，COPY 语义=空目录也照搬。
RUN mkdir -p /app/public


# ---------- Stage 2: runtime ----------
FROM node:24-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=5201
ENV HOSTNAME=0.0.0.0
# DATABASE_URL 由 deploy/ 阶段 lab.env 注入(ADR-0009)。不在 Dockerfile 写死。
# DB_PATH=/data/lab.db 是历史 SQLite 残留,src/db/index.ts 实际用 postgres-js → DATABASE_URL。
# migrate-db.mjs 入口在 /lab-management-system-shared/scripts/,它本身读
# drizzle.config.ts + drizzle/。无独立 env 变量需要 —— PG_* 由 drizzle.config.ts
# 读,运行时由 deploy/ 阶段 lab.env 注入 DATABASE_URL,build 时 MIGRATIONS_DIR
# 这类老 env 已死(sync-db.mjs 时代)。

# standalone/server.js 是 Next 生成的入口
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# public/ 由 builder 段 mkdir 兜底（见上），空目录也照搬
COPY --from=builder --chown=node:node /app/public ./public

# standalone 默认只 trace app/ pages/ src/ 入口路径下的 import 图,scripts/ 不在
# 范围 → .next/standalone/node_modules/ 是最小集,scripts/migrate-db.mjs runtime
# require('pg') 找不到。pg 是 devDep(CLAUDE.md §3 硬约束不能升 dependencies),
# transitives(pg-types → postgres-array/date/bytea/interval, pgpass, pg-int8 等)
# 数量多且版本相关,逐个 COPY 易漏。
# 用 builder 全量 node_modules 覆盖 standalone minimal set —— runtime 镜像略大,
# 但 migrate-db.mjs 必能命中所有 transitives。
COPY --from=builder --chown=node:node /app/node_modules ./node_modules

# ADR-0025 / ADR-0033 阶段一(commit 4587566 2026-09-13)：lab-shared 切到
# Drizzle schema-first 单一真源,删 sql/migrations/ V*.sql + sync-db.mjs,改
# drizzle/ + drizzle.config.ts + scripts/migrate-db.mjs(用 drizzle-kit migrate)。
# runtime 启 migrate-db.mjs 在 /lab-management-system-shared/ 跑(它本身
# SHARED_ROOT = __dirname/.. 算到那里);drizzle-kit 从 sibling node_modules 解析。
# 老的 sync-db.mjs + sql/migrations/ 路径已死,本 Dockerfile 同步替换。
#
# 需要 COPY 的有(都要到 /lab-management-system-shared/ 绝对路径):
#   - drizzle/                 schema DDL + meta/_journal.json + meta/*_snapshot.json
#   - drizzle.config.ts        drizzle-kit 读它取 PG_* env
#   - scripts/migrate-db.mjs   入口脚本
#   - node_modules/            drizzle-kit CLI(drizzle-kit@^0.28.1 在 shared devDep)
#                             + drizzle-orm + pg + transitives 全套
COPY --from=builder --chown=node:node /lab-management-system-shared/drizzle /lab-management-system-shared/drizzle
COPY --from=builder --chown=node:node /lab-management-system-shared/drizzle.config.ts /lab-management-system-shared/drizzle.config.ts
COPY --from=builder --chown=node:node /lab-management-system-shared/scripts/migrate-db.mjs /lab-management-system-shared/scripts/migrate-db.mjs
# shared 整个 node_modules(含 drizzle-kit devDep + drizzle-orm + pg + transitives)。
# 包大但只此一份能确保 migrate-db.mjs spawn drizzle-kit 一切 transitive 都到位。
COPY --from=builder --chown=node:node /lab-management-system-shared/node_modules /lab-management-system-shared/node_modules

# scripts/ 与 package.json(runtime seed-db.ts + drizzle 借链 + gen:shared 等用)
COPY --from=builder --chown=node:node /app/scripts ./scripts
COPY --from=builder --chown=node:node /app/package.json ./package.json

# seed-db.ts import ../src/lib/db-map(toSnake,row↔DTO 纯函数零 import)。
# standalone 只 trace app 运行时 import 图,scripts/ 不在内 -> 显式 COPY 这一个文件。
# 整个 src/ 不进 runtime(scripts 不拖业务链,CLAUDE.md §3)。
COPY --from=builder --chown=node:node /app/src/lib/db-map.ts ./src/lib/db-map.ts

# data/ 占位(docker run -v 挂载点;裸跑不挂卷也不至于炸)
RUN mkdir -p /data && chown -R node:node /data

# entrypoint
COPY --chown=root:root deploy/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 5201

# slim 没有 wget/curl,用 node fetch 探活
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5201/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
