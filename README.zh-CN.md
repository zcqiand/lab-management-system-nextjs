# 建筑工程实验室管理系统 · Next.js 全栈

[English](README.md) | 简体中文 | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md)

建筑工程实验室管理系统的 Next.js 全栈前端（App Router）—— 前端 UI + API routes + schema emit infra。

本仓为《Next.js 从入门到项目实战》案例一「建筑工程实验室管理系统」（第 28-34 章，另第 41 章测试策略跨仓取材本仓）的案例仓，书稿代码块挂本仓 source= 锚点（章节映射见下）。

## 快速开始

```bash
npm install            # 安装依赖（提供 pg / drizzle / orval / next）
npm run gen:shared     # shared emit:openapi + 本仓 orval → src/api/endpoints/
npm test               # 全量测试（无 Key / 无 Docker / 无网可跑）
npm run dev            # 本地开发
npm run build          # 生产构建
```

## 功能特性

- **前端**：AppShell + SidebarNav（菜单来自 saas）+ M01 合同管理页面；orval(axios) 调后端
- **后端**：`src/app/api/auth/*` M00 auth 路由 + `/api/contracts/*` 业务路由（msw fixtures 驱动）
- **infra 副作用**：`scripts/emit-schema.mjs` 等 emit 链 + `generated/`（gitignored）
- SSO 对接 SaaS 多租户多应用身份平台（SAAS_IDP_URL / SAAS_UI_BASE_URL 拆分）

## 技术栈

| 技术 | 版本 |
| :--- | :--- |
| Next.js | ^15.1.0 |
| React | ^19.0.0 |
| @tanstack/react-query | ^5.101.4 |
| Drizzle ORM | ^0.36.4 |
| postgres / pg | ^3.4.9 / ^8.23.0 |
| jose | ^5.10.0 |
| orval（axios client） | ^7.21.0 |
| TypeScript | ^5.7.0 |
| Vitest | ^4.0.0 |

> 依赖版本与 `version-lock.json` 的 `version_lock` 一致，不引入 lock 外的库。

## 配套书籍及章节映射

> 同一案例仓后续接入其他书籍时，在此节下新增书籍小节。

### 书一《Next.js 从入门到项目实战》

- 书稿定位：案例一「建筑工程实验室管理系统」，第 28-34 章正文代码块挂本仓 source= 锚点；第 41 章「测试策略」跨仓取材本仓 vitest 体系；第 42 章为概念收官章（无摘码）
- 书稿绑定 tag：`v0.3.86-20260926`（指向 xr-know-004 fn 源锚点提交 e10c075，src/ 与当前 HEAD 一致；正文 source= 锚点文件均在该 tag 内）

| 章 | 书稿章节 | 主要取材 |
| :--- | :--- | :--- |
| 28 | 案例立项：建筑工程实验室管理系统的工程骨架 | app-shell / sidebar-nav、api/auth/menus、orval.config、src/db |
| 29 | SSO 登录：OAuth 授权码流与会话管理 | api/auth/sso/{authorize,callback}、login、auth-context、api 客户端 |
| 30 | 合同管理：第一个业务闭环 | src/api/contracts.ts、api/contracts/route.ts |
| 31 | 接样登记：表单校验与三态过滤器 | features/receipts、api/receipts、flow-pipeline |
| 32 | 任务分配：流程状态机的起点 | features/task-assignment、flow-stages、state/flowStore |
| 33 | 数据录入：动态表单与检测记录 | features/data-entry、api/test-records |
| 34 | 报告六阶段管线与汇总仪表盘 | features/reports、features/summary |
| 41 | 测试策略（跨仓部分） | vitest.config、tests/fn*、tests/api/* |

### 书二《Claude Code 从入门到项目实践》（卷三）

- 书稿定位：xr-know-002，第 27、28、29、30、31、32、33 章正文代码块挂本仓 `source=` 锚点
- 配套版本：`v0.3.86-20260926`（registry 冻结 tag，代码以此为准）

| 章 | 章题 | 对应源文件 |
| :--- | :--- | :--- |
| 27 | 需求规约与项目初始化 | `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` + `src/components/app/sidebar-nav.tsx` |
| 28 | 架构决策与生成约束 | `src/api/legacy-client.ts` + `src/app/api/test-records/route.ts` |
| 29 | 领域建模与数据库接入 | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 30 | 任务拆解与核心编码 | `src/features/flow-pipeline/flow-stages.ts` + `src/features/reports/ReportReviewPage.tsx` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/reports/ReportApprovePage.tsx` + `src/features/reports/ReportIssuePage.tsx` + `src/features/reports/ReportArchivePage.tsx` |
| 31 | 测试驱动与缺陷自动修复 | `src/features/receipts/ReceiptList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/features/reports/ReportReviewPage.tsx` + `src/app/(console)/contracts/page.tsx` |
| 32 | 版本控制与提交管理 | `src/features/summary/SummaryPage.tsx` |
| 33 | 本地构建与交付复盘 | `src/features/receipts/ReceiptDetailPage.tsx` |

### 书三《Codex 从入门到项目实践》

- 书稿定位：xr-know-003，第 28、29、30、31、32、33、34 章正文代码块挂本仓 `source=` 锚点
- 配套版本：`v0.3.86-20260926`（registry 冻结 tag，代码以此为准）

| 章 | 章题 | 对应源文件 |
| :--- | :--- | :--- |
| 28 | 产品定位与首版范围 | `src/app/(console)/layout.tsx` + `src/app/api/auth/menus/route.ts` |
| 29 | 功能蓝图与优先级 | — |
| 30 | 数据骨架与核心模型 | `src/features/inspection-capability/CalculationMethodList.tsx` + `src/features/inspection-capability/TechnicalRequirementList.tsx` |
| 31 | 基础数据先行 | `src/features/dicts/CategoryDictList.tsx` |
| 32 | 检测能力从无到有 | `src/features/inspection-capability/InspectionCapabilityPage.tsx` |
| 33 | 第一次端到端走通 | `src/features/data-entry/DataEntryPage.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowStore.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/receipts/ReceiptDetailPage.tsx` |
| 34 | 上线验收与产品复盘 | `src/features/inspection-capability/ParamInterfaceList.tsx` + `src/features/inspection-capability/ParamInterfacePreviewModal.tsx` |

### 书四《Pi 从入门到项目实践》

- 书稿定位：xr-know-017，第 28、29、30、31、32、33、34、35、36 章正文代码块挂本仓 `source=` 锚点
- 配套版本：`v0.3.87-20261004`（registry 冻结 tag，代码以此为准）

| 章 | 章题 | 对应源文件 |
| :--- | :--- | :--- |
| 28 | 七仓家族中的 lab 仓定位 | — |
| 29 | schema 变更链 | `src/features/data-entry/SampleExtFieldsModal.tsx` |
| 30 | 预约模块 | `src/features/receipts/ReceiptList.tsx` |
| 31 | 资源管理与联动 | `src/features/dicts/CategoryDictList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` |
| 32 | 跨仓协同 | `src/api/legacy-client.ts` |
| 33 | 复杂缺陷攻坚 | `src/app/api/test-records/route.ts` + `src/features/data-entry/DataEntryPage.tsx` |
| 34 | 慢查询定位优化 | `src/features/summary/SummaryPage.tsx` |
| 35 | 工程化沉淀 | — |
| 36 | 双仓复盘与工作流 | — |

### 书五《OpenCode 从入门到项目实践》（卷四）

- 书稿定位：xr-know-018，第 25、26、27、28、29、30、31、32、33 章正文代码块挂本仓 `source=` 锚点
- 配套版本：`v0.3.86-20260926`（registry 冻结 tag，代码以此为准）

| 章 | 章题 | 对应源文件 |
| :--- | :--- | :--- |
| 25 | 项目一启动 | `src/app/api/auth/menus/route.ts` + `src/components/app/sidebar-nav.tsx` |
| 26 | 脚手架与数据模型落地 | `src/features/inspection-capability/InspectionCapabilityFormModal.tsx` |
| 27 | 核心业务模块（一） | `src/app/(console)/contracts/page.tsx` + `src/api/legacy-client.ts` |
| 28 | 核心业务模块（二） | `src/features/receipts/ReceiptList.tsx` + `src/components/app/app-shell.tsx` + `src/components/app/tenant-switcher.tsx` |
| 29 | 前端组件体系与页面打磨 | `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/dicts/CategoryDictList.tsx` + `src/features/summary/SummaryPage.tsx` |
| 30 | 用 OpenCode 建测试防线 | `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` + `src/features/flow-pipeline/FlowStagePage.tsx` |
| 31 | 调试实战 | `src/app/(console)/layout.tsx` + `src/components/app/app-shell.tsx` |
| 32 | 容器化与 CI 上线 | — |
| 33 | 项目一收官 | — |

### 书六《Grok Build 从入门到项目实践》（卷一—卷二—卷三—卷四—卷五）

- 书稿定位：xr-know-034，第 1、2、3、4、5、6、7、8、9、10、11、12、13、14、15、16、17、18、19、20、21、22、23、24、25、26、27、28、29、30、31、32 章正文代码块挂本仓 `source=` 锚点
- 配套版本：`v0.3.100-20261215`（registry 冻结 tag，代码以此为准）

| 章 | 章题 | 对应源文件 |
| :--- | :--- | :--- |
| 1 | Grok Build 是什么：AI 编码智能体与换牌血统 | — |
| 2 | 安装与首次运行：Agents Window 与 grok CLI | — |
| 3 | 界面与核心概念全景 | — |
| 4 | 第一次对话到第一次代码修改 | — |
| 5 | Grok Build vs Cursor vs Claude Code：同源与差异 | — |
| 6 | 模型与订阅：grok-code-fast-1 与定价档位 | — |
| 7 | Plan Mode：先问后做的计划式开发 | — |
| 8 | Agent 模式：自主多步任务执行 | — |
| 9 | Ask/Debug/Design/Max：四模式分工 | — |
| 10 | Tab 补全与 Side chats：行级效率 | — |
| 11 | Terminal 工具与命令执行 | — |
| 12 | Browser 与 Search：让智能体看网页 | — |
| 13 | Canvases 与 Worktrees：草稿与并行分支 | `src/app/(console)/contracts/page.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` |
| 14 | Rules：项目规范注入 | — |
| 15 | Skills 与 Plugins：能力包机制 | — |
| 16 | Hooks：流程自动化挂点 | — |
| 17 | MCP：外部工具协议接入 | — |
| 18 | Subagents：子智能体编排 | — |
| 19 | Extensions 与生态 | — |
| 20 | Find Issues：逐行审查与拦截 | — |
| 21 | Multi-agent：多臂并行开发 | — |
| 22 | Background Agents：后台长任务 | — |
| 23 | Cloud Agents：云端执行 | — |
| 24 | headless：grok CLI 脚本化与 CI 集成 | `src/app/api/auth/menus/route.ts` + `src/app/(console)/contracts/page.tsx` + `src/features/receipts/ReceiptList.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` + `src/features/summary/SummaryPage.tsx` |
| 25 | Agent Client Protocol 与外部集成 | — |
| 26 | 企业控制：SSO/SCIM/Privacy Mode 与安全 | — |
| 27 | 实战一（saas 案例）：从需求到功能上线 | — |
| 28 | 实战二（lab 案例）：存量项目重构 | `src/features/flow-pipeline/FlowStagePage.tsx` + `src/features/receipts/ReceiptDetailPage.tsx` + `src/features/data-entry/DataEntryPage.tsx` |
| 29 | 实战三：测试与修 bug 工作流 | `src/components/app/user-menu.tsx` + `src/components/app/tenant-switcher.tsx` + `src/api/legacy-client.ts` + `src/app/api/auth/sso/authorize/route.ts` + `src/app/api/auth/sso/callback/route.ts` + `src/app/login/page.tsx` + `src/state/authStore.ts` |
| 30 | 实战四：Cursor 项目迁移到 Grok Build | `src/components/app/user-menu.tsx` + `src/components/app/tenant-switcher.tsx` + `src/app/api/auth/menus/route.ts` + `src/app/(console)/layout.tsx` + `src/app/(console)/contracts/page.tsx` + `src/features/receipts/ReceiptList.tsx` |
| 31 | 团队协作与规范化落地 | `src/components/app/user-menu.tsx` + `src/app/api/auth/menus/route.ts` + `src/app/(console)/layout.tsx` + `src/features/task-assignment/TaskAssignmentPage.tsx` + `src/state/flowReducer.ts` + `src/state/flowStore.ts` + `src/state/transitions.ts` |
| 32 | 时效对冲：文档快照与版本维护策略 | — |

### 书七《Antigravity 从入门到项目实践》（卷一—卷二—卷三—卷四）

- 书稿定位：xr-know-033，第 1、2、3、4、5、6、7、8、9、10、11、12、13、14、15、16、17、18、19、20 章正文按冻结 tag 实录引用本仓（正文摘码不挂 `source=` 锚点）
- 配套版本：`v0.3.100-20261215`（registry 冻结 tag，代码以此为准）

| 章 | 章题 | 对应源文件 |
| :--- | :--- | :--- |
| 1 | Antigravity 是什么：从补全工具到 agent 平台 | — |
| 2 | 装好并登进去：安装、认证与环境工程第一课 | — |
| 3 | 第一个 agent 任务：从提示词到验收回执 | — |
| 4 | 双入口地图：CLI 与 IDE 扩展怎么分工 | — |
| 5 | Projects 与工作区：agent 的边界与权限 | `src/components/app/user-menu.tsx` + `src/components/app/tenant-switcher.tsx` |
| 6 | 会话管理：执行模式与权限预设 | — |
| 7 | 看 agent 干活：artifact 回看与 diff 审查链 | — |
| 8 | 终端沙箱与命令安全 | — |
| 9 | 上下文工程：rules、@引用与知识供给 | — |
| 10 | 多 agent 协作：swarms 拆解大任务 | — |
| 11 | 验收工作流：IDE Review 与 CLI /diff 双路径 | — |
| 12 | agy CLI 全解：工程师的主力执行面 | — |
| 13 | CLI 执行模式与 diff 审查 | — |
| 14 | IDE 扩展：把 agent 装进主力编辑器 | — |
| 15 | 自动化雏形：CLI 脚本化与批处理 | — |
| 16 | 贯穿项目选型：什么样的项目值得打穿双入口 | — |
| 17 | 项目骨架：合约先行的任务拆解 | — |
| 18 | 命令行实现：CLI 内核心功能开发 | — |
| 19 | 回归与自动化对账：CLI 脚本化巡检 | — |
| 20 | 项目收束：从开发到交付的双表面工程链复盘 | — |
## 章级验证工程（lab/chNN）

《Antigravity 从入门到项目实践》的章级验证工程落在本仓 `lab/chNN/` 目录：每章一个目录，可按书中标注的版本对照复跑：

- `lab/ch15/` — 巡检链脚本（`patrol_chain.ps1`、`turbo_batch_demo.ps1`）与按时间戳归档的运行回执 `patrol-out/`（Windows PowerShell）。
- `lab/ch19/` — 回归对账脚本（`inspect_static.py`、`run_dynamic.py`）、对账记录 `reconciliation-record.md` 与 `before/`、`after/` 证据快照。

## ## 快速链接

- [CLAUDE.md](CLAUDE.md) — 入口、门禁、禁止事项
- [系统架构.md](docs/ARCHITECTURE.md) — 结构 / 边界 / 数据流 / 决策
- [功能规格.md](docs/functions/function-tree.md) — 功能名称、描述与验收标准
- [未来开发计划](PLAN.md) — 待办与迭代方向
- [更新日志](CHANGELOG.md) — 版本变更记录
