# R3 calc 前端面 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** nextjs 侧 M06.F10 收官——I01 公式求值（代理 rules 5214，取代 F3 本地内联计算）+ I02 记录复现 + prod env 补键。

**Architecture:** 浏览器只打同源 `/api/calc/*` route（本地 401 拦截 + Bearer 透传）→ route 转发 `LAB_RULES_API_URL`（rules 5214）。前端公式卡片计算列的值改由 I01 异步返回（hook 一次求值、四点评测点共用），F3 本地求值路径退役；跨值组装逻辑保留为 I01 备料。I02 复现卡挂 ReceiptDetail 记录行。

**Tech Stack:** Next.js 14 App Router route handlers / TS strict / vitest（node + jsdom 双项目）/ orval 生成 client（axios customFetch）/ fnTest + FnReporter trace。

**Spec:** `docs/superpowers/specs/2026-11-23-r3-calc-frontend-design.md`（人裁六项已落稿：代理形态、取代 F3、钢筋系全覆盖、脏数据优先、verdict 一致性镜像、prod 同批）

## Global Constraints

- 门命令一律 `npx --no -- <tool>` 形状；npm 走 npmmirror
- ADR-0019：`LAB_RULES_API_URL` 用 `requireEnv`（`src/lib/env-required.ts`，惰性求值——函数内调用，禁顶层）；缺失 throw
- 测试标题禁含 M/F/I 字面量（fnReporter 误吞，先例 `tests/api/auth-native-login-proxy.test.ts:13`）
- fn 锚用 `fnTest(ids, name, body)` helper（`tests/fn.ts:30`），禁 `@fn` 注释；skip 测试不得挂 fn
- 新 env 键测试不读 `.env*`——须在 `tests/setup.ts` ADR-0019 seed 段（26-58 行）补种或测内 `process.env` 直种
- commit 尾注 `Co-Authored-By: Claude Code <noreply@anthropic.com>`；每任务至少一 commit
- prod deploy env-file 唯一生产者 `deploy/lab-management-system-nextjs.sh`，key 集合与 `.env.production` 严格对齐（`tests/deploy-env-parity.test.ts` 锁死）
- F3 退役范围仅 `algorithmType === "formula"` 路径（`algorithms.ts` REGISTRY.formula/formulaEval）；cement-strength 等其他本地算法不动
- rules 错误形状透传不加工：400/401/404 语义由 rules 定义；nextjs 只新增两个语义——无 Bearer 本地 401（不外发）、上游不可达 502；env 缺失 500

## Review Focus

1. **rules 中途不可达**：录入一半 rules 挂了 → 卡片如实错误态（「计算服务不可达」），**绝不回退本地旧值假装没坏**——钉在 Task 4（dom 测试：fetch reject 后计算列显错误且不显示陈旧数值）
2. **快速连续击键**：300ms 防抖窗口内连打多键 → 只发末次请求、乱序返回时末次语义胜出不滞旧——钉在 Task 4（dom 测试：两次 mock 响应乱序 resolve，卡片显示第二次输入的结果）
3. **strengths 数组脏值**：ext 里数组含非有限值/空 → 过滤后展开，不产 NaN context——钉在 Task 3（node 测试）
4. **无 Bearer 外发泄漏**：未登录请求打 calc route → 本地 401 且 fetchMock 零调用——钉在 Task 2（route 测试断言 fetch 未被调用）
5. **env 缺失可诊断**：`LAB_RULES_API_URL` 未种 → route 500 且 message 指名键名——钉在 Task 2（route 测试）

---

### Task 1: LAB_RULES_API_URL env 键四面 + deploy 自举 + parity

**Files:**

- Modify: `.env.local`（dev 值 `http://localhost:5214`）、`.env.example`（占位 `http://localhost:5214`）、`.env.production`（`https://lab-rules.xiangru.uk`）、`.env.test`（`http://localhost:5214`）
- Modify: `tests/setup.ts`（ADR-0019 seed 段补 `process.env.LAB_RULES_API_URL ??= "http://localhost:5214"`）
- Modify: `deploy/lab-management-system-nextjs.sh`（key-append 迁移循环的 key 清单 146-155 行区域补 `LAB_RULES_API_URL`，与 `.env.production` 对齐）
- Test: `tests/deploy-env-parity.test.ts`（既有，应自然覆盖新键——先红后绿验证）

**Interfaces:**

- Produces: `process.env.LAB_RULES_API_URL` 在四类环境（dev/example/prod/test）齐备；后续所有任务经 `requireEnv("LAB_RULES_API_URL")` 消费

- [ ] **Step 1: 先红**——在 `tests/deploy-env-parity.test.ts` 附近新增一个直断测试：读 `.env.production` 与 deploy 脚本文本，断言两者都含 `LAB_RULES_API_URL`。跑 `npx --no -- vitest run tests/deploy-env-parity.test.ts`，Expected: FAIL（键不存在）
- [ ] **Step 2: 四 env 文件 + setup.ts + deploy 脚本补键**（值按上面 Files 段钉死）
- [ ] **Step 3:** `npx --no -- vitest run tests/deploy-env-parity.test.ts` → PASS；`npx --no -- tsc --noEmit` 干净
- [ ] **Step 4: Commit** `chore(env): LAB_RULES_API_URL 键落地四面+deploy 自举（R3 前置）`

### Task 2: 两条代理 route（I01/I02 服务面）

**Files:**

- Create: `src/app/api/calc/evaluate/route.ts`
- Create: `src/app/api/calc/records/[recordId]/route.ts`
- Test: `tests/api/calc-proxy.test.ts`

**Interfaces:**

- Consumes: `requireEnv`（Task 1 键）；rules 端点语义（`POST {base}/api/calc/evaluate`、`GET {base}/api/calc/records/{recordId}`，错误形状见 rules `src/routes/calc.ts`）
- Produces: 同源 route 语义表——无 Bearer → 401 `{"code":"UNAUTHORIZED"}`（**fetch 零调用**）；上游 2xx → 原样透传 body+status；上游 4xx/5xx → 原样透传（不加工）；fetch 网络错误（上游不可达）→ 502 `{"code":"RULES_UNREACHABLE"}`；`requireEnv` throw → 500 且 message 含 `LAB_RULES_API_URL`

- [ ] **Step 1: 先红**——`tests/api/calc-proxy.test.ts` 五个用例（照 `auth-native-login-proxy.test.ts` 先例：`vi.stubGlobal("fetch", fetchMock)` + 动态 import route handler + 构造 `Request`）：
  - `proxy forwards bearer and body to rules evaluate`（fetchMock 返回 200 `{"strengths":[],"mean":null,"errors":[],"verdict":""}`，断言透传 + fetch 收到 `Authorization` 头与正确 URL）
  - `rejects without bearer locally`（401 + `expect(fetchMock).not.toHaveBeenCalled()`）
  - `passes upstream error shapes through`（fetchMock 返回 404 `{"code":"CALC_METHOD_NOT_FOUND"}` → 透传 404）
  - `returns 502 when rules unreachable`（fetchMock reject `new TypeError("fetch failed")` → 502）
  - `returns 500 naming env when unset`（删 `process.env.LAB_RULES_API_URL` → 500 + message 含键名）
  跑 `npx --no -- vitest run tests/api/calc-proxy.test.ts` → Expected: FAIL（route 不存在，import 报错）
- [ ] **Step 2: 实现**——两 route 共用一个小 helper（`src/app/api/calc/_proxy.ts`：`const RULES_BASE = () => requireEnv("LAB_RULES_API_URL")` 惰性 + `proxyJson(req, path, init)`：Bearer 校验→透传→502/500 收口）。`[recordId]` 动态段取 `params.recordId`。挂 `fnTest(["M06.F10.I01"], ...)` 于 evaluate 透传用例、`fnTest(["M06.F10.I02"], ...)` 于 records 透传用例（把 `it(` 改 `fnTest([...], name, fn)`，名称去 M/F/I 字面量）
- [ ] **Step 3:** `npx --no -- vitest run tests/api/calc-proxy.test.ts` → PASS；全套 `npx --no -- vitest run` 无新红
- [ ] **Step 4: Commit** `feat(api): calc 代理 route——I01/I02 转发 rules（本地 401/透传/502/500 语义）`

### Task 3: 请求组装器（contexts 展开 + techReq 镜像选取）

**Files:**

- Create: `src/features/data-entry/models/calc-request.ts`
- Test: `tests/features/data-entry/calc-request.test.ts`

**Interfaces:**

- Consumes: `CardConfig`（`models/formula-sources.ts:10`）、`formulaIdentsOf`（formula-sources.ts:46）、`TechnicalRequirementRow`（`models/types.ts:15`）、契约类型 `CalcEvaluateRequest`/`CalcTechReqRef`（`src/api/endpoints/model/calcEvaluateRequest.ts`）
- Produces:
  - `buildCalcEvaluateRequest(args: { formula: string; cardConfig?: CardConfig | null; extBag?: Record<string, unknown> | null; paramResultValue: (code: string) => number | undefined; crossRecord?: CrossRecord | null; techReq?: TechnicalRequirementRow | null }): CalcEvaluateRequest`
  - `pickTechReqRef(rows: TechnicalRequirementRow[]): CalcTechReqRef | undefined`——镜像 rules I02 选取：`verificationStatus === "verified"` 优先、组内 `sortOrder` 升序、取首行（`DynamicFormRenderer.tsx:177-184` 的 verified 过滤 + rules calc.ts:119-123 语义合并）
  - `CrossRecord` 类型从 `DataEntryPage.tsx:227-236` 现状提进 types（`{ tensileStrengths: number[]; yieldStrengths: number[]; specStandardYield?: number }`）

- [ ] **Step 1: 先红**——`calc-request.test.ts` 用例（值钉死）：
  - 标量参数：formula `"Rm/(π*d)"` + crossValues `{Rm: 500, d: 18}` → `contexts` 等于单元素数组 `[{Rm: 500, d: 18}]`（undefined 键剔除，rules extToContext 语义）
  - 钢筋比值参数：crossRecord `{tensileStrengths:[542,538,545], yieldStrengths:[431,429,430], specStandardYield:400}` + formula 含数组键 → contexts 三组逐位配对
  - 数组脏值：`tensileStrengths:[542, NaN, 545]` → 只两组（非有限剔除）
  - 脏数据优先：`paramResultValue` 返回 25 且 extBag 同键 20 → context 取 25
  - `pickTechReqRef`：verified sortOrder 10 + 未 verified sortOrder 1 → 取 verified 行的 `{comparison, minValue, maxValue, valueType}`
  跑 → Expected: FAIL（模块不存在）
- [ ] **Step 2: 实现**（数组展开的 formula 键交集判定复用 `formulaIdentsOf`）
- [ ] **Step 3:** 跑绿 + 全套无新红
- [ ] **Step 4: Commit** `feat(calc): I01 请求组装器——contexts 展开 + techReq 镜像选取（verdict 一致性）`

### Task 4: useCalcEvaluate hook + 渲染器四点切换（I01 取代本地求值）

**Files:**

- Create: `src/features/data-entry/useCalcEvaluate.ts`
- Modify: `src/features/data-entry/DynamicFormRenderer.tsx`（四公式点评测点：prefill 279-340、liveFormulaInput memo 345-355、render-time 361-371、onChange 393-412、表元计算列 753-766——全部改为消费 hook 结果；本地 `runAlgorithm` 的 formula 分支在此组件内退役）
- Modify: `src/features/data-entry/DataEntryPage.tsx:630`（`formulaInput` prop 增配 `techReq={selReq}` 传入，供 verdict 一致性选取）
- Modify: `src/features/data-entry/models/algorithms.ts`（`formulaEval` 539-564 标注退役：REGISTRY.formula 仅保留给纯 node 测试路径，渲染面不再调用；**不删文件**）
- Test: `tests/features/data-entry/formulaCardServerEval.dom.test.tsx`（新）；迁移 `tests/features/data-entry/formulaCardAutoEmit.dom.test.tsx`

**Interfaces:**

- Consumes: Task 2 route（同源，经 orval `calcEvaluateCalc` 或同形 fetch——jsdom 下 mock fetch）、Task 3 `buildCalcEvaluateRequest`/`pickTechReqRef`
- Produces: `useCalcEvaluate(input: FormulaInput & { techReq?: TechnicalRequirementRow | null } | undefined): { data: CalcEvaluationResult | null; error: string | null; pending: boolean }`——300ms 防抖、序号守卫只认末次响应、input 变 undefined 即清态

**F3 迁移映射（禁静默删锚）：**

| 既有测试 | 处置 |
| --- | --- |
| `formula-sources.test.ts` 全部（组装面） | 原样保留（buildFormulaCrossValues 不变） |
| `formulaCardAutoEmit.dom.test.tsx` 三 describe | 逐条迁移到 mock `/api/calc/evaluate` 的 fetch stub 下：断言语义不变（值更新/去重/不滞旧），原文件改名归档语义删除旧行 |
| `cement-176-formula-batch.test.ts` 批F3 describe | 种子护栏用例（①②④⑥⑦⑧）原样保留；③b 数值回归锚与 ⑤ 键分叉若断言本地引擎输出则改断 hook 组装+mock 响应映射，映射在本任务报告逐条列出 |
| `formula-calc-wiring.test.ts` | 原样保留（种子/字典面，不涉本地求值） |

- [ ] **Step 1: 先红**——新 dom 测试四用例（jsdom，fetch stub）：
  - formula 卡录入数值后 fetch 收到 evaluate 请求且计算列显示响应 mean（round2）
  - 响应 `errors` 非空 → 计算列 `—` + 警示文案含 errors[0].message
  - fetch reject → 计算列显「计算服务不可达」且**不**回退显示任何旧数值（Review Focus #1）
  - 乱序双响应 → 显示第二次输入对应的结果（Review Focus #2）
  跑 → Expected: FAIL（hook 不存在）
- [ ] **Step 2: 实现 hook + 渲染器切换**（verdict 直接用响应 `verdict` 字段展示，不再前端 autoVerdict formula 面）
- [ ] **Step 3: 迁移既有 dom 测试**（按上表），逐条跑绿
- [ ] **Step 4:** 全套 `npx --no -- vitest run` 无新红；`npx --no -- tsc --noEmit` 干净
- [ ] **Step 5: Commit** `feat(data-entry): 公式卡计算列改由 I01 服务端驱动——F3 本地求值退役（人裁 2026-11-23）`

### Task 5: 记录复现卡（I02 消费面）

**Files:**

- Create: `src/features/calc/CalcReproductionCard.tsx`
- Modify: `src/features/receipts/ReceiptDetail.tsx`（记录区 302-344：每记录行加「公式复现」展开动作，挂复现卡）
- Test: `tests/features/calc/calc-reproduction.dom.test.tsx`

**Interfaces:**

- Consumes: Task 2 route（orval `calcGetCalcRecord`）；`CalcEvaluationResult` 展示
- Produces: `<CalcReproductionCard recordId: string />`——展开时请求 I02；404 `CALC_METHOD_NOT_FOUND` 显「该记录无适用计算方法」；502/网络错误显「计算服务不可达」；成功显 strengths/mean/errors/verdict 只读四段

- [ ] **Step 1: 先红**——dom 测试三用例：展开后显示复算 mean 与 verdict；404 形状文案；502 文案。跑 → Expected: FAIL
- [ ] **Step 2: 实现卡 + ReceiptDetail 挂载**。范围裁决：DataEntryPage 无逐记录行 UI（recon 实锤），复现入口**只挂 ReceiptDetail**——设计稿「两处挂」按 DOM 实况裁为一处，此裁决写进任务报告（Recorded ruling）
- [ ] **Step 3:** 跑绿 + 全套无新红
- [ ] **Step 4: Commit** `feat(calc): 记录复现卡 I02——ReceiptDetail 记录行挂复现（只读不落库）`

### Task 6: trace + gate + CHANGELOG 收官

**Files:**

- Modify: `CHANGELOG.md`（[Unreleased] 一条：R3 calc 前端面收官——I01 取代 F3 本地求值 + I02 复现 + LAB_RULES_API_URL 四面+deploy 自举；同步清单列 shared/rules 潜在回放面）
- Modify: `output/<项目>/.state/session.json` 由收官 handoff 另行（不在本 plan）

- [ ] **Step 1:** `npm run trace`（TRACE_MAP=1）——确认 trace.json 出现 `M06.F10.I01`/`M06.F10.I02` 映射
- [ ] **Step 2:** 全门 `npm run gate` exit 0；红则修至绿（最多三轮），exit 2 停下问人。若对齐门报 nextjs 镜像树缺 M06.F10 行，走 tree-change 消费仓免批通道 `python scripts/tree_change.py -p lab-management-system-nextjs --apply`（镜像登记，shared 树 SSOT 已人批在案）
- [ ] **Step 3:** 核对 dev 起服清单 rules 段在位（R2 Task 12 已落在 CT 仓清单：SERVER_PORT=5214 + lab_dev + JWT/CORS env）；缺失则补进清单文档
- [ ] **Step 4:** CHANGELOG 落笔 + 字节回验；Commit `docs(changelog): R3 calc 前端面收官入账`
- [ ] **Step 5:** 收官呈报：迁移映射表、Recorded rulings、挂账余面（react/vue 镜像、springboot Implementation R5）
