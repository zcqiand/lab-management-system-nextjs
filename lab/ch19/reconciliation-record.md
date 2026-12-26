# ch019 前置实测：TP-A 改前/改后回归对账记录

- 臂：ch019 前置实测臂（巡检链复用，零 agy 额度线）· 日期：2026-12-26
- 方法引用：沿第 15 章巡检链方法（CLI 脚本化巡检；键数核验法三步=先数键→再数件→后读数；三看判读法配对判单命令成败）
- 性质：只读对账——禁改两仓源文件、禁 commit、禁 push、禁 master 触碰，全程未违反（逐仓 git status 干净见 §2）
- 对账项来源：需求书 v1 六条验收标准的可机检面（`_work/ch17-lab/requirements-v1.md` §三），禁扩范围
- 真实输出=本记录唯一来源：全部读数取自 `before/` `after/` 目录逐字落盘日志，零估算零预填

## 1. 双锚与环境事实

| 项 | 值 | 证据 |
|---|---|---|
| 改前锚 | `7f37f8fa394a1fb69309f75c3fa1caa6ec725367`（=tag v0.7.80-20261215） | before/before-01-git-head.log 逐字 |
| 改后锚 | `20403ca6abc3f9b7352ef94f3b055154c7eade0e`（分支 book/xr-know-033-tpa，父=6390852） | after/after-01-git-head.log 逐字 |
| 改前 worktree | `_work/ch19-lab/pre-wt`（`git worktree add --detach` @ 7f37f8fa；add 前 `git worktree list` 确认路径未占用；跑完保留禁删，ch019 正文素材） | 主仓 worktree list |
| 改后 worktree | `_work/ch17-lab/saas-tpa-wt`（HEAD=改后锚，add 前已在册） | 主仓 worktree list |
| shared 兄弟仓 | `saas-identity-platform-shared` HEAD=`47ad8c1c93b8e4818c155a96abdac4bdffd0eae8`，status 干净；两侧共用同一实例（ch19-lab 内 junction 指向 xr-code-suite 侧） | 盘上实测 |
| 依赖面 | 两锚 package.json/package-lock.json **零差异**（`git diff --stat 7f37f8fa 20403ca -- package.json package-lock.json` 空输出）；pre-wt 的 node_modules 以 junction 复用改后侧实件目录（同 lock 前提前提成立，非 npm ci 新装） | 盘上实测 |
| 中间提交 | 7f37f8fa..20403ca 共 3 笔：7f38c31（段 1 数据模型+写入通路+首只集成测试）/ 6390852（段 2 查询端点+报表聚合+两只集成测试）/ 20403ca（段 3 两页+演示种子接入灌库） | git log 逐字 |

## 2. 改前/改后逐项对照表

| # | 对账项 | 改前值 | 改后值 | 差异判定 |
|---|---|---|---|---|
| 1 | API 路由全量（src/app/api/**/route.ts） | 29 个 | 31 个（+audit-logs、+compliance-report，均在 tenants/[tenantId] 子树） | 需求书 §2.1 API 层落点范围内 |
| 2 | 其中 tenants/[tenantId] 子树 | 9 个 | 11 个 | 同上 |
| 3 | drizzle 表（schema.ts pgTable 导出） | 13 张 | 14 张（+tenantAuditLog→tenant_audit_log） | §2.1 数据层范围内；schema.ts 差异**纯增量零删行**，既有 13 表结构一字未动（§2.2 红线守住） |
| 4 | 测试件全量（tests/**/*.test.ts|tsx） | 34 件 | 39 件（+audit-logs-page.tsx、audit-logs-query.ts、audit-member-roles.ts、compliance-report-page.tsx、compliance-report.ts） | §2.1 种子与测试落点范围内 |
| 5 | 其中 tests/integration | 29 件 | 34 件 | 同上 |
| 6 | tsc --noEmit（npm run typecheck） | exit 0，零报错输出 | exit 0，零报错输出 | 验收标准 3/5 的编译面双侧绿 |
| 7 | vitest（npm run test）文件计数 | 33 passed \| 1 skipped（34） | 38 passed \| 1 skipped（39） | 新增 5 件全过；skipped 计数两侧一致（1 件），无既有用例转 skip |
| 8 | vitest 用例计数 | 187 passed \| 5 skipped（192） | 208 passed \| 5 skipped（213） | **既有 187 全部保持通过**=验收标准 3「不阻断主链路」机检面成立；新增 21 用例全过（213−192=21） |
| 9 | src 下 audit / compliance-report 词面文件 | 0 件 | 6 件（2 API 路由+2 页面+lib/audit.ts+seeds/tenant_audit_log.json） | 全部为 TP-A 新增面 |
| 10 | seeds manifest.tables 条目（先数键） | 7 条 | 8 条（+tenant_audit_log.json） | 验收标准 6 登记面 |
| 11 | src/seeds 实件 json（再数件） | 7 件，登记↔实件双向对齐双 [] | 8 件，双向对齐双 [] | 验收标准 6 对齐面 |
| 12 | 逐件元素数 vs 声明 count（后读数） | 7/7 OK | 8/8 OK（tenant_audit_log.json 实际=10=声明=10） | 验收标准 6 读数面 |
| 13 | scripts/seed-db.mjs 引 tenant_audit_log | 无 | 有 | 验收标准 6 灌库面 |
| 14 | src/lib 文件 | 10 件 | 11 件（+audit.ts） | §2.1 服务层范围内 |
| 15 | 两仓 git status（双侧跑时实测） | pre-wt 干净（0 行） | saas-tpa-wt 干净（0 行） | 只读对账红线守住 |

**计划外差异：0 项。** 两锚全量 diff=15 文件+2310 行（11 A + 4 M，逐字清单见 §3），全部落在需求书 §2.1 落点面内；§2.2 负面清单逐项核验见 §4。

## 3. 范围内改动面清单（git diff --name-status 7f37f8fa 20403ca 逐字）

```
M	scripts/seed-db.mjs
A	src/app/api/v1/tenants/[tenantId]/audit-logs/route.ts
A	src/app/api/v1/tenants/[tenantId]/compliance-report/route.ts
M	src/app/api/v1/tenants/[tenantId]/members/[userId]/roles/route.ts
A	src/app/tenants/[tenantId]/audit-logs/page.tsx
A	src/app/tenants/[tenantId]/compliance-report/page.tsx
M	src/db/schema.ts
A	src/lib/audit.ts
M	src/seeds/manifest.json
A	src/seeds/tenant_audit_log.json
A	tests/integration/audit-logs-page.test.tsx
A	tests/integration/audit-logs-query.test.ts
A	tests/integration/audit-member-roles.test.ts
A	tests/integration/compliance-report-page.test.tsx
A	tests/integration/compliance-report.test.ts
```

改动形态抽查（两处 M 件）：
- `src/db/schema.ts`：删行=0（纯增量 tenantAuditLog 一张表+两索引+外键+7 条 check）。
- `members/[userId]/roles/route.ts`：+54/−4，删行全部为 import 行与 verifyPathTenant 调用行改写（改 capturing 形态 `const claims = await verifyPathTenant(...)`，校验语义保留）；增量=变更前角色采集+审计摘要构造+recordTenantAudit 埋点。

## 4. §2.2 负面清单逐项核验（防越界）

| 负面清单项 | 核验结果 |
|---|---|
| 既有权限模型表结构不动 | schema.ts 零删行；sysRole/sysRoleMenu/tenantMemberRole 三表定义一字未改（pgTable 清单逐字对照） |
| 不做跨租户聚合报表 | compliance-report 路由/页面均挂 tenants/[tenantId]/ 单租户粒度路径 |
| 不动 OAuth 端点与登录链路 | oauth/authorize、oauth/token 两路由两侧清单逐字同名同在；两锚 diff 无任何 oauth/login 件 |
| 不引入新外部依赖 | package.json/package-lock.json 零差异 |

## 5. 范围内观察（如实记，判定归编排层/writer）

**观察 1（埋点覆盖面）：recordTenantAudit 埋点实测仅 1 处调用点**——`members/[userId]/roles/route.ts`（成员角色授予/回收）。需求书验收标准 1 所列三类操作中，**成员状态变更**（`members/[userId]/status/route.ts`）与**角色-菜单授权调整**（`roles/[roleId]/menus/route.ts`）两路由 grep audit/Audit 零命中。机检面结论：验收标准 1 的「三类操作各留痕」埋点覆盖=1/3；测试面同样只覆盖角色授予/回收（audit-member-roles.test.ts describe「PUT members/:userId/roles 审计写入」）。此为需求书范围内改动面的覆盖观察（非计划外改动——两锚 diff 无任何超范围文件），ch019 正文与后续臂引用 TP-A 现状时按此实况表述，禁写「三类操作全留痕」。

**观察 2（表约定形态）：tenantAuditLog 为 append-only 形态**——时间列只有 createdAt（default CURRENT_TIMESTAMP），无 updatedAt 列；需求书 §2.1 字样为「沿用既有 drizzle pgTable 定义风格与 updatedAt 约定」。属口径表述与实作的形态差，事实记录，判定归编排层。

## 6. 逐字输出件索引

| 目录 | 件 | 内容 | 行数 |
|---|---|---|---|
| before/ | before-index.log | 5 命令索引（时刻/退出码/行数） | 8 |
| before/ | before-01-git-head.log / 02-git-status / 03-git-log | git 态逐字 | 14/13/18 |
| before/ | before-04-typecheck.log | tsc --noEmit 全输出（exit 0） | 17 |
| before/ | before-05-vitest.log | vitest 全输出（exit 0，88 行输出） | 100 |
| before/ | static-inventory.txt | 改前静态清单 | 148 |
| after/ | after-index.log ~ after-05-vitest.log | 同口径 5+1 件 | — |
| after/ | after-04-typecheck.log | tsc --noEmit 全输出（exit 0） | 17 |
| after/ | after-05-vitest.log | vitest 全输出（exit 0，95 行输出） | 107 |
| after/ | static-inventory.txt | 改后静态清单 | 170 |

每份 .log 文件头均含：command/cwd/start/end/duration/exit_code/output_lines 七字段+全文逐字（禁摘录口径由 run_dynamic.py 机制保证）。

## 7. 验收标准可机检面映射

| 验收标准 | 可机检面 | 本记录证据 |
|---|---|---|
| 1 留痕完整性 | 埋点调用点+字段齐全+表落库 | 字段面=观察 2 前的 schema 清单（操作者/动作/对象类型/ID/前后摘要/上下文摘要/结果/时间全齐）；**埋点覆盖=1/3（观察 1）**；「恰好一条/不重复留痕」属行为断言，机检面外，归 writer 实测章口径 |
| 2 租户隔离 | tenant-guard 复用+拒路径测试 | audit-logs-query.test.ts 覆盖「tenant-guard 拒绝路径」（测试文件头逐字）；行为断言归实测章 |
| 3 不阻断主链路 | 既有集成测试全过 | 187 passed 保持（对照表 #8） |
| 4 报表可用 | 报表端点/页面/测试在位 | compliance-report 路由+页面+2 测试件在位；「数据与库内实况一致/空态」行为断言归实测章 |
| 5 回归可跑 | vitest 既有形态可跑 | 39 件全跑，38 passed+1 skipped，exit 0 |
| 6 种子可复现 | manifest 登记+seed-db.mjs 接线 | 对照表 #10-#13 四面全绿 |
