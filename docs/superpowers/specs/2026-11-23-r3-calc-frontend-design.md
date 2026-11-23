# R3 calc 前端面设计（M06.F10 公式求值与记录复现）

> 日期：2026-11-23。人裁两项：①数据面形态=**代理 rules 5214**（非进程内直调）；
> ②范围=**I01 保存前预览 + I02 记录复现一批做完**。
> spec 基准：shared 树 M06.F10（2026-11-22 人批「两点处理」）——
> I01 `POST /api/calc/evaluate`、I02 `GET /api/calc/records/{recordId}`，状态开发中。

## 意图与为什么

M06.F10 的后端实现已在 rules 仓 R2 收官（五域+calc 138/138 CT 绿，prod
lab-rules.xiangru.uk 已上线），但 lab 家族主前端（nextjs）还没有任何消费面——
检验员在录入检测数据时看不到公式算出来是什么、判定过不过，历史记录也没有
「复现」能力。R3 把这两块补上，nextjs 侧 M06.F10 I 级收官。

数据面裁成**代理**形态：浏览器只打 nextjs 同源 route，route 转发 rules 5214。
rules 保持独立后端本体（CT 黑盒打着），nextjs 是它的第一个前端消费者——
「前端不可区分」从 contract-test 断言变成真实部署形态。

## 目标

- **G1 两个代理 route**：`POST /api/calc/evaluate` 与
  `GET /api/calc/records/:recordId`——转发 rules（`LAB_RULES_API_URL`），
  `Authorization: Bearer` 原样透传（家族对称 JWT，同 secret 验签），请求/响应体
  原样透传，错误形状透传（400/401/404 语义由 rules 定义，nextjs 不加工）。
- **G2 env 键**：`LAB_RULES_API_URL`，`requireEnv` fail-fast + 惰性求值
  （ADR-0019 同款：禁 localhost 兜底；顶层求值会崩 next build 的 Collecting
  page data，照 menus/route.ts 先例放函数内）。`.env.local` 与
  `.env.example` 同步补键；缺失时 route 500（不是 503——env 缺失是部署错误，
  与上游不可达分开）。
- **G3 I01 保存前预览（取代 F3 内联计算）**：录入卡片的公式计算列改由
  I01 驱动——取该项 calc method 的 formula + 数值组 contexts + 对应 techReq →
  I01 → strengths/mean/**verdict** 回填卡片计算列。**人裁 2026-11-23：取代
  F3 本地内联计算**（formulaInputFor → 本地引擎预填链退役）：
  - F3 的跨值**组装**逻辑（buildFormulaCrossValues）保留，转为 I01 的
    contexts 采集器；**本地求值**路径退役（cement-strength.ts 本地引擎不再
    是卡片计算源，rules 引擎成为唯一计算权威）
  - F3 既有 @fn 锚点/测试**迁移不删除**：覆盖面逐条改挂到 I01 链路测试
    （同一行为=服务端计算列回填），red-first 铁律不变；plan 逐条列出迁移
    映射，禁静默删锚
  - 只预览，不落库，不改保存链语义
- **G4 I02 记录复现**：已有 test record 的行加「复现」入口 →
  I02 → 展示复算结果（同一结果卡组件）。只读，不产生写请求。
- **G5 测试与 trace**：route 层 vitest（mock fetch 到 rules——mock-friendly
  纪律）；UI 层 vitest+RTL；红先行（red-first），`@fn M06.F10.I01/.I02` 锚 +
  trace_cmd 产 trace.json；gate 全绿 exit 0。
- **G6 dev 运行时**：rules dev server（5214）须在跑——起服清单补 rules 段
  （SERVER_PORT=5214 + DATABASE_URL=dev 库 + JWT/CORS env，与 CT live
  跑法同源）；rules 不在跑时 route 返回 502（上游不可达，REQ-2026-023 先例
  语义），前端结果卡如实显示。
- **G7 prod env-file 自举补键同批**：`LAB_RULES_API_URL` 进 lab-nextjs prod
  deploy env-file 自举清单（deploy 链文件同批改，**人裁 2026-11-23**）——
  新 UI 上 prod 后 calc 面不得 500；部署链指纹「env-file 自举未随后端 env
  契约扩键同批=首航假红」（harness-textrpg 先例）是这次的前车之鉴。

## 非目标

- springboot 的 calc Implementation（CalcApi 已有生成物，实现挂 R5）
- react/vue 兄弟仓镜像（M06.F10 前端面后置另批）
- rules 仓任何改动（本批纯消费）
- 记录复现结果落库（契约明确只读不落库）
- 公式编辑器（formula 来自 calc_methods 编目，人不在前端写公式）
- CT 仓改动（CT 打的是 rules，已绿；nextjs route 不进 CT）

## 反目标（红线）

- 浏览器直调 rules（违反 ADR-0014 env-driven 单 URL）——只允许同源 route
- env 默认值兜底（ADR-0019）
- 为门绿放宽断言；skip 测试挂 fn-ID 伪造覆盖

## 约束

- 门命令 `npx --no -- <tool>` 形状；npm 走 npmmirror
- commit 尾注 `Co-Authored-By: Claude Code <noreply@anthropic.com>`
- 对齐面：M06.F10 在 shared 树为开发中，nextjs 镜像树与 I 级镜像随实现走
  check_align（纵向 M/F + 前端 peer I 级镜像）；L5 查 @fn 锚覆盖
- CHANGELOG 回放纪律（[Unreleased] + 同步清单）

## 已定部分（人裁 + 既有裁定）

| 项 | 裁定 | 来源 |
| --- | --- | --- |
| 数据面形态 | route 代理 rules 5214 | 人裁 2026-11-23 |
| 批次范围 | I01+I02 一批收口 | 人裁 2026-11-23 |
| 预览×卡片关系 | **取代 F3 内联计算**，rules 成为唯一计算权威 | 人裁 2026-11-23（builder check #1） |
| 预览覆盖面 | 钢筋系全覆盖：strengths 数组展开每组一个 context + 跨记录值复用 buildFormulaCrossValues 组装 | 本设计裁（builder check #2） |
| 预览取值 | 脏数据优先：未保存输入覆盖已存 ext（同 paramResultValue fallback 链） | 本设计裁（builder check #3） |
| verdict 一致性 | 前端镜像 rules I02 的 techReq 选取规则（verified 优先 + sortOrder 升序首行）——同记录预览与复现判定必须一致 | 本设计裁（builder check #4） |
| prod env 补键 | LAB_RULES_API_URL 本批连带进 prod env-file 自举（deploy 链文件同批改） | 人裁 2026-11-23（builder check #5） |
| 无 Bearer 处置 | 代理层本地 401 拦截（照 menus 先例，不转发裸请求） | 本设计裁（builder check #6） |
| env 键名 | `LAB_RULES_API_URL` | 本设计定（无既有键） |
| 上游不可达语义 | 502 | REQ-2026-023 先例（502 语义） |
| env 缺失语义 | 500 | ADR-0019（部署错误≠上游故障） |
| JWT | Bearer 原样透传，nextjs 不签不验第二遍 | 家族对称 JWT（细则 §5） |
| 复现/预览共用结果卡 | 一套组件两处挂 | 本设计裁量（builder 可调形状） |

## 留给 builder 的

- 预览/复现结果卡的具体控件形状（折叠面板 vs 弹卡）、verdict 的视觉语义
  （合格/不合格/空 verdict 三态）
- 「复现」入口精确落位：DataEntryPage 已录记录行、ReceiptDetail 记录区——
  默认两处都挂（同一组件），builder 可按 DOM 结构裁掉一处并在 plan 里记裁决
- route 层是否拆成公共代理 helper（auth 路由已有透传先例可抽，但禁顺手
  重构 auth 路由本体）
- L4 vitest 的 fetch mock 面组织（global fetch stub vs 注入 client）
- I01 的 contexts 细节已被 #2/#3 裁定覆盖：组装复用 buildFormulaCrossValues
  与 strengths 数组展开，脏数据优先；builder 在 plan 里钉死取数路径与
  fallback 链（脏 buffer 优先于已存 ext）
