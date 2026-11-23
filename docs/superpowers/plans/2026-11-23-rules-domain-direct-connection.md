# rules 域前端直连改造实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 浏览器直连 rules 5214 消费 rules 域 8 组端点（含用户新裁的标准三件套），nextjs 侧同名路由物理删除；分页语义分叉客户端适配。

**Architecture:** rules 新增实现标准三件套（实现既有 shared 契约，非契约变更）；nextjs 前端一个共享前缀判定函数接线三条 transport 链（axios 拦截器 / apiRequest fetch / legacy-client），orval 生成物零触碰；删路由后切换即生效。

**Tech Stack:** Next.js App Router + orval/axios + TypeScript strict；rules = Fastify + TS strict + Vitest；contract-test = vitest 黑盒 HTTP。

**Spec:** `docs/superpowers/specs/2026-11-23-rules-domain-direct-connection-design.md`（同仓，先读它；两项人批裁定在其 §6）

## Global Constraints

- 门命令形状 `npx --no -- <tool>`（npm 11 起必须 `--` 分隔）；npm 依赖走 `registry.npmmirror.com`
- **禁 env 默认值兜底**（ADR-0019）：`NEXT_PUBLIC_LAB_RULES_API_URL` 未设（undefined）必须 throw；**空串 "" 视为显式同源**（测试模式，msw 相对路径 handler 依赖此语义）——与 `NEXT_PUBLIC_API_BASE_URL` 同语义
- env 字面量访问：必须 `process.env.NEXT_PUBLIC_LAB_RULES_API_URL` 字面形式（webpack DefinePlugin build 期替换，经 helper 中转 = 浏览器 undefined，env.ts:21-26 注释在案）
- **禁改 shared 契约**；分页家族语义「lab 不切片」CT 钉死，禁改
- rules 新端点 ⇒ contract-test 同批同步（suite 硬约束 §2：端点增/改/删必须同步 CT 仓）
- 测试标题禁含 M/F/I 字面（fnReporter 误吸）；禁给 skip 测试挂 fn-ID
- phase lock：写测试自动入红，出红需红灯证据；护栏修旧（改后全绿无新红）走用户交互 `--force`，模型不能自批
- commit 尾注 `Co-Authored-By: Claude Code <noreply@anthropic.com>`；**push 需用户指令**
- 过程件进 `_work/`
- rules 与 nextjs 读同一个 lab_dev/lab_test PG，三件套无数据迁移

## Review Focus

1. **翻页重复行**：rules 域列表不切片（items 全量），任何残留服务端翻页消费端第 2 页起渲染重复行——Task 5 dom 测试钉死三组件跨页集合不相交。
2. **前缀误吞**：`/api/inspection` 整段前缀会吞掉留驻 nextjs 的 objects/specialties/其余 links——前缀清单必须是**具体路径**（`/api/inspection/standards`、`/api/inspection/parameters`、`/api/inspection/links/standard-parameter`），Task 3 单测含负例（`/api/inspection/objects` 不命中）。
3. **legacy-client 重写路径**：`API_ROUTES` 值（如 `/api/catalog/models`）经 `apiClient` 拦截器发出，必须同样命中分类——Task 4 用 apiClient 实例断言。
4. **apiRequest 无 token 调用方**：dispatch 后 rules 401 门更硬（rules 验签失败/缺 claim 共用 401）——Task 4 审计 migrated 域全部 apiRequest 调用方都传 `getToken()`（现两处：useCalcEvaluate.ts:75、CalcReproductionCard.tsx:33，已合规，防新增遗漏）。
5. **prod build 烘焙**：`NEXT_PUBLIC_LAB_RULES_API_URL` 缺席 = prod 浏览器启动即 throw——Task 3 三 env 文件同 commit；Task 7 部署清单核验 Dockerfile build env 传递。

---

### Task 1: rules 新增标准三件套（inspection/standards + inspection/parameters + links/standard-parameter）

**Files:**
- Create: `output/lab-management-system-rules/src/routes/inspection.ts`
- Modify: rules 仓路由注册文件（现 `src/app.ts` 或 server 装配处，照 `routes/catalog.ts` 的注册形状）
- Test: rules 仓现有 vitest 测试布局（照 calc/catalog 路由测试的落位与 PG 夹具形状）

**Interfaces:**
- Consumes: shared 契约 = `output/lab-management-system-shared/generated/openapi/openapi.yaml` 五个 path（:1524 `/api/inspection/links/standard-parameter`、:1762/:1856 `/api/inspection/parameters{,/{code}}`、:2042/:2136 `/api/inspection/standards{,/{code}}`）；行为参照 = nextjs 同名路由（**删前参照**，见 Task 6 顺序约束）；auth/CORS/错误封装照 `routes/catalog.ts` 现形
- Produces: rules 侧 `GET/POST /api/inspection/standards`、`GET/PUT/DELETE /api/inspection/standards/{code}`、parameters 同构、`GET/POST/DELETE /api/inspection/links/standard-parameter`——方法集以 shared openapi 为准（参照件只补行为细节：FK 校验、keyword 筛选、错误码）

- [ ] **Step 1: 读契约与参照**——openapi.yaml 五 path 逐方法读；nextjs `src/app/api/inspection/standards{,/[code]}/route.ts`、`parameters{,/[code]}/route.ts`、`links/standard-parameter/route.ts` 逐个读；rules `routes/catalog.ts` + 其测试读（auth 门/错误形状/不切片语义的现形）
- [ ] **Step 2: 写红测**——vitest 新 describe 覆盖：standards 列表回显分页不切片（page/pageSize 回显、items 全量、有 ORDER BY）、`{code}` GET 404 形状、PUT/DELETE、parameters 同构、links GET/POST（FK 不存在 → nextjs 参照件同款错误码）、links DELETE、无 token 401（形状与 CT `tests/anonymous-401.test.ts` 对齐）。测试标题不带 M/F/I 字面
- [ ] **Step 3: 跑红**——`npx --no -- vitest run <测试文件>`，预期 FAIL（模块不存在）
- [ ] **Step 4: 实现 `routes/inspection.ts`**——三组端点，DB 直读 lab PG（DATABASE_URL，照 catalog 现形）；列表不切片；links POST 做 FK 存在性校验（对象/参数/标准三父链同库可查）
- [ ] **Step 5: 跑绿**——同命令 PASS；再跑 rules 全套 vitest 防回归
- [ ] **Step 6: rules 门禁**——`python scripts/gate.py -p lab-management-system-rules` exit 0
- [ ] **Step 7: Commit**（rules 仓，`feat(inspection): 标准三件套实现——standards/parameters/standard-parameter links 直连面`）

### Task 2: contract-test 同步验证 rules 三件套覆盖

**Files:**
- Modify（如需）: `output/lab-management-system-contract-test` 的 rules 目标配置/断言
- Test: `tests/inspection-dictionary.test.ts` / `tests/inspection-dictionary-write.test.ts`（已存在，针对三件套）

**Interfaces:**
- Consumes: Task 1 产出的 rules 端点（起服 5214）
- Produces: CT 对 rules 三件套全绿证据（硬约束 §2 的「同批同步」收口）

- [ ] **Step 1: 查 CT 目标接线**——CT 如何选后端目标（run-live 清单/env）；确认 rules 已是可跑目标；确认 inspection-dictionary 两文件覆盖三件套全部方法面（对照 Task 1 Produces 清单，缺断言则补）
- [ ] **Step 2: 起服 rules（dev env，照 `_work` 或仓内起服清单形状）+ 跑 CT inspection-dictionary 两文件对 rules 目标**
- [ ] **Step 3: 全绿留证**（输出落 `_work/`）；缺断言处补齐并同批 commit
- [ ] **Step 4: Commit**（CT 仓，如有改动；无改动则在 nextjs CHANGELOG 记「CT 覆盖验证过零改动」）

### Task 3: env 键 + rules-dispatch 判定模块（TDD）

**Files:**
- Modify: `src/api/env.ts`（新键登记）、`.env.local`、`.env.test`、`.env.production`（三处同 commit）
- Create: `src/api/rules-dispatch.ts`
- Test: `tests/api/rules-dispatch.test.ts`

**Interfaces:**
- Produces: `RULES_DOMAIN_PREFIXES: readonly string[]`（10 条具体前缀，见下）+ `resolveRulesDispatch(path: string): string | null`（命中返回 rules base，未命中 null）+ `resolveRequestUrl(path: string): string`（命中 → `${rulesBase}${path}`；未命中 → `${getApiBaseUrl()}${path}`；供 Task 4 三链接线）
- env: `env.NEXT_PUBLIC_LAB_RULES_API_URL`（字面量访问 + undefined throw + "" 显式同源）

前缀清单（**具体路径，禁用 `/api/inspection` 整段**）：
```
/api/calculation-methods
/api/technical-requirements
/api/param-interfaces
/api/report-name-interfaces
/api/report-names
/api/catalog/
/api/calc/
/api/inspection/standards
/api/inspection/parameters
/api/inspection/links/standard-parameter
```

- [ ] **Step 1: 写红测** `tests/api/rules-dispatch.test.ts`——用 `vi.resetModules()` + 动态 import + 预设 `process.env.NEXT_PUBLIC_LAB_RULES_API_URL` 驱动三种 env 态：undefined → import 即 throw；`""` → 命中前缀仍返回原相对 path（同源）；`http://localhost:5214` → 命中返回绝对 URL。分类断言：上表 10 前缀各自命中（含其子路径，如 `/api/catalog/models/M-1`）；**负例**：`/api/inspection/objects`、`/api/inspection/specialties`、`/api/inspection/links/object-standard`、`/api/samples`、`/api/auth/me` 不命中
- [ ] **Step 2: 跑红**——`npx --no -- vitest run tests/api/rules-dispatch.test.ts` FAIL（模块不存在）
- [ ] **Step 3: env.ts 登记**（字面量 + throw，照 NEXT_PUBLIC_API_BASE_URL 形状）+ 三 env 文件：`.env.test` 加 `NEXT_PUBLIC_LAB_RULES_API_URL=`（空串）；`.env.local` 加 `NEXT_PUBLIC_LAB_RULES_API_URL=http://localhost:5214`（文件缺则建）；`.env.production` 加 `NEXT_PUBLIC_LAB_RULES_API_URL=https://lab-rules.xiangru.uk`
- [ ] **Step 4: 实现 `src/api/rules-dispatch.ts`**——清单常量 + 两函数；`resolveRequestUrl` 复用 `backend-config.getApiBaseUrl`
- [ ] **Step 5: 跑绿**——同命令 PASS
- [ ] **Step 6: Commit**（`feat(api): NEXT_PUBLIC_LAB_RULES_API_URL + rules 域前缀判定模块`）

### Task 4: 三 transport 链接线

**Files:**
- Modify: `src/api/http-client.ts`（两处：`apiRequest` 的 URL 组装改 `resolveRequestUrl`；`installHttpClient` 拦截器内命中时覆写 `config.baseURL`）
- Modify: `src/api/legacy-client.ts`（`apiClient` 请求拦截器同款覆写；`identityClient` 不动——auth 面留 nextjs）
- Test: `tests/api/http-client.test.ts` 扩展 + `tests/api/legacy-rules-dispatch.test.ts` 新建

**Interfaces:**
- Consumes: Task 3 `resolveRulesDispatch` / `resolveRequestUrl`
- Produces: 三链全部 rules 域请求改发绝对 rules URL；业务组件零改动（useCalcEvaluate / CalcReproductionCard 经 apiRequest 自动切换）

- [ ] **Step 1: 写红测**——①apiRequest：mock fetch 断言 migrated path（`/api/calculation-methods`）请求 URL 是绝对 rules URL、非 migrated（`/api/samples`）是原 URL；②axios 拦截器：装 `installHttpClient` 后对 axios 发 `/api/technical-requirements`，断言实际请求 baseURL = rules base（axios adapter mock 或 `customFetch` 层断言）；③legacy：`apiClient.get("/api/catalog/models")` 断言命中覆写、`apiClient.get("/api/inspection/objects")` 不命中
- [ ] **Step 2: 跑红**——FAIL（行为未接）
- [ ] **Step 3: 三处接线实现**（每处 1-3 行，调 Task 3 函数）
- [ ] **Step 4: 跑绿** + 审计：grep `apiRequest<` 全部调用方，确认 migrated 域调用方均传 `getToken()`（Review Focus #4，现两处已合规，发现遗漏当处补）
- [ ] **Step 5: 全套 vitest**——dom 测试依赖 `.env.test` 空串语义，msw 相对 handler 不受影响（改动零感知）；跑 `npx --no -- vitest run` 全绿
- [ ] **Step 6: Commit**（`feat(api): 三 transport 链 rules 域直连接线`）

### Task 5: 客户端分页适配（三组件，TDD）

**Files:**
- Modify: `src/features/inspection-capability/ParamInterfaceList.tsx`（:95 服务端翻页）、`ReportNameList.tsx`（:94）、`SpecimenInterfaceList.tsx`（:84）
- Test: `tests/features/inspection-capability/{param-interface-list,report-name-list,specimen-interface-list}-client-pagination.dom.test.tsx`（三新建）

**Interfaces:**
- Consumes: 各组件现 loading/翻页 UI 与 mutation refetch 流（照现形，只改取数与切片）
- Produces: 三组件改「fetch 全量（`page: 1, pageSize: BIG_PAGE`，照各文件现成的 BIG_PAGE 形状）+ `items.slice((page-1)*PAGE_SIZE, page*PAGE_SIZE)` 客户端切片 + `total = items.length`」

- [ ] **Step 1: 写红测**（每组件一个 dom 测试文件）——mock 列表端点返回 `2×PAGE_SIZE+3` 条（codes 唯一可辨，如 `PI-001..PI-103`）：①首屏渲染前 PAGE_SIZE 条且 total 正确；②翻第 2 页渲染第 PAGE_SIZE+1 起的条带；③**跨页集合不相交**（page1 可见 codes ∩ page2 可见 codes = ∅——重复行回归锚）；④删除/保存后 refetch 保持切片正确
- [ ] **Step 2: 跑红**——三文件 FAIL（现实现发 `{page, pageSize: PAGE_SIZE}`，mock 按 rules 语义回全量时第 2 页重复行/断言炸）
- [ ] **Step 3: 三组件实现**（取数改 page:1+BIG_PAGE、渲染切片、total 从 items.length）
- [ ] **Step 4: 跑绿** + 三组件既有 dom 测试（如 `param-interface-links-mock-dup.dom.test.ts`、`CalculationMethodList.*`）全绿
- [ ] **Step 5: Commit**（`fix(inspection-capability): 三列表组件客户端分页——rules 不切片语义适配`）

### Task 6: 删 nextjs 重复路由 + 测试清理（切换生效点）

**Files:**
- Delete（28 个 route.ts）:
  - `src/app/api/calculation-methods/route.ts` + `[id]/[parameter]/route.ts`
  - `src/app/api/technical-requirements/route.ts` + `[id]/[parameter]/[standard]/route.ts`
  - `src/app/api/param-interfaces/route.ts` + `links/route.ts` + `[code]/route.ts`
  - `src/app/api/report-name-interfaces/route.ts` + `links/route.ts` + `[code]/route.ts`
  - `src/app/api/report-names/route.ts` + `links/{object,parameter,standard}/route.ts`（3）+ `[code]/route.ts`
  - `src/app/api/catalog/{brands,grades,models,specs}/route.ts`（4）+ 各 `[code]/route.ts`（4）
  - `src/app/api/calc/evaluate/route.ts` + `calc/records/[recordId]/route.ts`
  - `src/app/api/inspection/standards/route.ts` + `[code]/route.ts`
  - `src/app/api/inspection/parameters/route.ts` + `[code]/route.ts`
  - `src/app/api/inspection/links/standard-parameter/route.ts`
- Delete（整文件）: `tests/api/calc-proxy.test.ts`、`tests/api/calc-techreq-pg.test.ts`、`tests/api/param-interfaces-route.test.ts`、`tests/api/standards-delete-fk-pg.test.ts`
- Trim: `tests/api/fixtures-token.test.ts`（删 calculation-methods/technical-requirements/param-interfaces 三段路由测试；**保留** samples/test-records/summary/inspection-links 段——这些路由留驻）
- Modify: `src/middleware.ts` 与 `.env.*` 的 server 侧 `LAB_RULES_API_URL`（代理已删，键退役）+ `.env.example` key 集合同步（prod 注释：key 集合与 .env.example 严格对齐）

**Interfaces:**
- Consumes: Task 1-5 全部就位（rules 有实现、前端已直连）——本 commit 合入后浏览器请求即落 5214
- Produces: nextjs 侧 rules 域路由面归零

- [ ] **Step 1: 删 28 个 route.ts**（对照上清单逐一删；删前确认无第三引用：`grep -r "app/api/<域>" src/ --include="*.ts*"` 除路由文件本身外应无命中）
- [ ] **Step 2: 测试清理**——四整删 + fixtures-token 裁段（裁后跑该文件全绿）
- [ ] **Step 3: 全套 vitest**——预期全绿；凡因删路由炸出的测试按「该测试测的是被删路由 ⇒ 删，测的是组件行为 ⇒ 修 mock」逐个处置，处置清单记入 commit body
- [ ] **Step 4: L3/L1**——`npx --no -- tsc --noEmit`、prettier unchanged
- [ ] **Step 5: Commit**（`feat!: rules 域 nextjs 路由删除——浏览器直连 5214 生效`）

### Task 7: deploy 面与 CHANGELOG（三仓）

**Files:**
- Modify: rules 仓 deploy 五件套中 CORS env 示例值（`LAB_CORS_ALLOWED_ORIGINS` 加 `https://lab-nextjs.xiangru.uk`）
- Modify: 三仓 CHANGELOG `[Unreleased]`（nextjs 主条 + rules CORS 前置条 + CT 验证注记）
- Modify: `output/lab-management-system-nextjs/.state/session.json`（收官时）

- [ ] **Step 1: rules deploy 示例值改**（只改仓内示例/env 自举值；VPS env-file 实际扩键属 push 后 ship 步骤，CHANGELOG 写明**顺序：rules 先重发版，之后才可发 nextjs prod**——人批②）
- [ ] **Step 2: e2e 起服清单**——查 lab e2e 起服清单是否含 rules 5214；不含则加（e2e 仓小改或挂账 CHANGELOG，二选一，改动小就同批做）
- [ ] **Step 3: 三仓 CHANGELOG**——nextjs：架构条（8 组域清单+三件套新裁+两项人批裁定+env 键）；rules：三件套+CORS 前置；CT：验证注记
- [ ] **Step 4: Commit**（各仓分别）

### Task 8: 收官验证

- [ ] **Step 1: 门禁**——`python scripts/gate.py -p lab-management-system-nextjs`、`-p lab-management-system-rules` 均 exit 0（L4 flake 隔离复跑定性，不当断言红修）
- [ ] **Step 2: live 冒烟**——起服 nextjs dev + rules dev（rules 带 `LAB_CORS_ALLOWED_ORIGINS=http://localhost:5201`），登录后：①devtools 断言 `calculation-methods`/`technical-requirements`/`standards`/`parameters`/`standard-parameter`/`calc` 请求落 `localhost:5214` 且 200；②`samples`/`test-records`/`receipts` 仍落 5201；③参数界面维护页翻页无重复行；④计算方法维护页 CRUD 走通；⑤氯离子卡公式求值（I01）与记录复现（I02）直连正常
- [ ] **Step 3: suite gitlink 推进**（rules+nextjs+CT 三 submodule 一笔 `chore(submodules)`）+ session.json 更新
- [ ] **Step 4: push 待用户指令**（ship 顺序：rules 先发版→nextjs prod）
