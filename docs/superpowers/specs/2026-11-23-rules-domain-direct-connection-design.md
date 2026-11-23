# rules 域前端直连改造设计（nextjs 删重复路由，浏览器直连 rules 5214）

> 2026-11-23。方向经用户四轮消息裁定（裁定原文见 nextjs CHANGELOG 挂账条）。
> 本批是氯离子三修复批之后的独立批次。

## 1. 背景与现状

- rules 仓（X18，Fastify+TS，5214）已在 R2 五域+calc 收官（REQ-2026-043，CT 138/138）实现
  rules 域全部端点：`calculation-methods` / `technical-requirements` / `catalog`（四码表）/
  `param-interfaces`(+links) / `report-name-interfaces`(+links) / `report-names`(+links/*) /
  `calc`（evaluate + records 复现）/ `auth`（服务用户）/ `health`。**rules 侧本批零新增端点。**
- nextjs 仓「nextjs 即后端」模式下，上述每一路 rules 域端点都有一份**重复实现**
  （`src/app/api/**/route.ts` 自读 lab_dev PG），浏览器请求全落 5201 同源。
- 家族 JWT 已对齐（rules 与 nextjs 同 secret 验签），浏览器 token 直连 rules 的
  401 问题已于 2026-11-23 修复并 live 验证通过（I01/I02 三方向探针全绿）。

## 2. 目标（用户裁定）

1. rules 域端点：**浏览器直连 rules**，nextjs 侧同名路由**直接删除**（不是退化成薄代理——
   用户原话：「搬到rules后，不是退化而是直接删除」）。
2. 非 rules 域保持 nextjs 自读 PG（用户裁定：接样/样品/租户/auth 不动）。

## 3. 域分类（边界清单）

**搬（7 组，rules 已实现，路径含 `/api` 前缀两侧一致，透传即可）：**

| 域 | nextjs 待删路由 | rules 对应路由 |
|---|---|---|
| 计算方法 | `/api/calculation-methods`(+`[id]/[parameter]`) | `routes/calculation-methods.ts` |
| 技术要求 | `/api/technical-requirements`(+`[id]/[parameter]/[standard]`) | `routes/technical-requirements.ts` |
| 参数界面 | `/api/param-interfaces`(+links+`[code]`) | `routes/param-interfaces.ts` |
| 报告名称界面 | `/api/report-name-interfaces`(+links+`[code]`) | `routes/report-name-interfaces.ts` |
| 报告名称 | `/api/report-names`(+links/{object,parameter,standard}+`[code]`) | `routes/report-names.ts` |
| 四码表 | `/api/catalog/{brands,grades,models,specs}`(+`[code]`) | `routes/catalog.ts` |
| 公式求值 | `/api/calc/{evaluate,records/[recordId]}`（现薄代理） | `routes/calc.ts` |
| **标准清单**（2026-11-23 用户加裁「标准相关的，标准参数等」三件套之一） | `/api/inspection/standards`(+`[code]`) | **rules 新增实现** |
| **检测参数清单**（三件套之二） | `/api/inspection/parameters`(+`[code]`) | **rules 新增实现** |
| **标准-参数关联**（三件套之三，即「标准参数」） | `/api/inspection/links/standard-parameter` | **rules 新增实现** |

**留（nextjs 自读 PG，本批禁区）：**
`/api/inspection/*` 其余（objects/specialties/links/{specialty-object,object-standard,object-parameter}——
rules 未实现且不在三件套内，搬迁另批）、`receipts`、`samples`、`test-records`、
`summary`、`contracts`、`auth/*`、`health`。

**三件套注记**：三者均已在 shared 契约（`generated/openapi/openapi.yaml`
:1524/:1762/:1856/:2042/:2136），CT 已有 `inspection-dictionary{,-write}.test.ts`
断言——rules 是**实现既有契约**，无 shared 变更；CT 同批验证 rules 覆盖（硬约束 §2）。
rules 与 nextjs 同读 lab PG，无数据迁移。**前缀匹配须具体路径**（`/api/inspection`
整段会误吞留驻的 objects/specialties/其余 links）。

## 4. 切换点设计（唯一改动面）

前端业务请求有三条 transport 链，分类逻辑收口一个共享判定函数、三处接线：

- orval SDK 链：`customFetch` → axios 默认实例 → `installHttpClient` 全局拦截器
  （[http-client.ts:44](../../src/api/http-client.ts#L44)，设 baseURL + Bearer + withCredentials）
- fetch 链：`apiRequest`（[http-client.ts:74](../../src/api/http-client.ts#L74)，裸 fetch，
  **不经 axios 拦截器**）——`useCalcEvaluate` / `CalcReproductionCard` 走这条
- legacy 链：`legacy-client.ts` 的 `apiClient` / `identityClient` 拦截器
  （映射表含 `"/inspection-calculation-methods": "/api/calculation-methods"`）

**设计：共享一个路径前缀判定函数（如 `resolveRulesDispatch(path) → rulesBaseUrl | null`），
三条链各自接线**（不碰 orval 生成物、不碰业务组件取数代码）：

- 命中 rules 域前缀 → URL 改写为绝对 `rulesBaseUrl + path`，path 原样透传
  （两侧路由同挂 `/api` 前缀，浏览器地址栏将见到 `http://localhost:5214/api/...`）
- 未命中 → 现行为不变（同源 nextjs）
- Bearer 注入逻辑各链已有（家族 JWT，rules 直验）
- rules 域前缀清单与域分类表 1:1，常量收口一处，禁散落

**env 面：**

- 新键 `NEXT_PUBLIC_LAB_RULES_API_URL`（浏览器侧可见），`src/api/env.ts` 登记，
  **fail-fast 禁默认值兜底**（suite 硬约束）：缺失即启动报错
- dev/test：`http://localhost:5214`；prod：`https://lab-rules.xiangru.uk`
  （.env.local / .env.test / .env.production 三处同批）

## 5. 删除面

- §3 表「nextjs 待删路由」全部 `route.ts` 物理删除（7 组约 14 个文件）
- `/api/calc/*` 代理文件删除；`useCalcEvaluate` / `CalcReproductionCard` 的
  代理调用改直连（经 axios 拦截器自动分类，业务代码大概率零改，plan 时核实）
- 被删路由专属的 route 级测试删除或重写为「直连分类」断言（见 §7）
- `require-tenant` 等 wrapper 仅保留仍被存路由消费的部分

## 6. 影响面与两项人批裁定（2026-11-23）

- **分页切片分叉（人批①：本批内适配）**：nextjs 现路由对 `param-interfaces` /
  `report-name-interfaces`（`pageOf`）与 `report-names`（`wrapDict`）列表做**服务端切片**，
  rules 契约级**不切片**（page/pageSize 仅回显，items 全量，CT 钉死，家族语义「lab 不切片」）。
  直连后 `ParamInterfaceList`（PAGE_SIZE=50 翻页）/ `ReportNameList`（页码状态）翻页会
  渲染重复行。**本批内把迁移集内所有依赖服务端分页的列表消费端改为客户端分页**
  （fetch 全量 + 本地切片）；plan 时全量审计迁移集列表组件，防第三个隐藏消费端。
- **prod 发布顺序（人批②：rules 先行）**：rules prod 容器 `LAB_CORS_ALLOWED_ORIGINS`
  必须先扩 nextjs prod origin 并重发版，**之后**才可发 nextjs prod——顺序写入两仓
  CHANGELOG 同步清单，push 时同批执行（rules 仓 deploy 五件套 env 示例值同批改）。
- CORS dev 面：rules dev 启动 env 已含 `localhost:5201`（2026-11-23 已带）
- **e2e 仓**：起服清单五进程需加 rules 5214（data-entry 页 now 依赖 rules 活着）——
  e2e 仓另 commit 或挂账，plan 时定
- **contract-test**：零新增（rules 契约已验 138/138）；nextjs 删路由不涉 CT
- **MSW/单测**：测试里 mock 同源 `/api/...` 的 rules 域用例需改拦绝对 URL 或注入 env
- **nextjs 门禁**：L3 tsc / L4 vitest 全绿为收官条件

## 7. 验收

1. 红测先行：拦截器分类函数单测（rules 域前缀 → 绝对 rules URL；其余 → 同源；
   前缀清单与 §3 表 1:1）
2. dom 冒烟：数据录入页打开氯离子卡，devtools 见 `calculation-methods` /
   `technical-requirements` 落 `localhost:5214`，`test-records` / `samples` 仍落 5201
3. CRUD 冒烟：计算方法维护页增删改查走 rules 直连成功
4. 全门绿：nextjs L0-L5 exit 0；rules 门不回退

## 8. 明确不做（本批禁区）

- inspection 域（objects/parameters/specialties/standards/links）搬迁——rules 未实现
- react/vue 等兄弟前端同型改造（它们连自家后端，无 nextjs 路由面）
- shared 树/契约变更（本批纯消费端接线，端点契约两侧本就一致）
- shared 契约分页语义变更（「lab 不切片」是家族语义，CT 钉死，禁改）
