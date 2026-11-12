# PLAN — 建筑工程实验室管理系统 · Next.js 全栈

> 待办与迭代方向。详细上下文见 `.state/session.json` 与 `docs/adr/`。

## 待办

（空——批 2 连带修已清偿；批 A 三资产已收官进本仓，后续批次移交 suite 侧推进）

## 生成管线批次移交（2026-11-12 批 A 收官）

- 批 B（P1 技术要求全自动改造：import-rebar-tech-req.py 升机械验证组 + 直入
  verified + 换版版本行通路）——spec
  `xr-code-suite/docs/superpowers/specs/2026-11-12-standard-generation-design.md` §4/§7
- 批 C（P2+P3 生成器：消费批 A 三资产 + 批 2 引擎；锚规则抽取为主 + LLM 复检）——
  消费面：`semantic-dictionary.json` terms[].configField/formulaKey、
  `standard-extract-anchors.json` rules[].target/titlePattern、
  `card-templates.ts` 六族模板函数
- 批 D（抽检报告 + 拒收分类汇总 + 差异表输出）；**批 B 收官附记（2026-11-12）**：
  批B 全链验收 DIFF_CLEAN（70 行 regen 与人工产物语义全一致，无差异表交人）；
  换版退役通路已落纯函数（retireSuperseded）+ 测试，**实标换版首跑待新标准入库
  触发**；accepted.json 语义 = gate 过门行（merge 前，含被 append-only skip 的
  62+8=70 行），Task 5 对比脚本消费面，CLI 签名未变。
  **批 B 终审 deferred minor 四件**（fix pass 未修，批 C/D 顺手清）：
  ① 比值 unit 豁免按 expression 形状（^[≥≤]\d+\.\d+$）而非参数域，重量偏差类
  小数限值丢 unit 也会放行——收窄候选=参数码白名单；
  ② semanticQuad 对 comparison 逐字比，`=` 与 `eq` 语义等价但会假拒
  CROSS_SOURCE_MISMATCH（当前形状对齐 rejected=0，属形状耦合）；
  ③ limitKey 在 gate（私有）与 pipeline（导出）双份实现，漂移即键域分叉——
  应单份导出复用；
  ④ CLI accepted.json 无尾换行（种子回写有），纯一致性。
- 终审移交三件（2026-11-12 批 A 终审）：① welding 形态（steel_tensile/welding_tensile、
  manual/welding_bend）模板未覆盖，批 C 接管前补槽或扩族；② decimals/computed[].from[]
  为 B 档人裁固化（深等价锚=人裁记录），换版遇不同修约位数 → 差异表人裁 → 届时加槽位；
  ③ 字典匹配语义钉死精确匹配（alias 有子串歧义：直径 ⊂ 弯心直径/公称直径），
  批 C 查找实现禁 contains，并补 alias 非空校验（终审 deferred minor）。
- **批 C 收官附记（2026-11-12）**：P2/P3 双管线收官（引擎门/回归锚/逐键差异表/append-only，
  双 CLI dry-run 默认）；回放验收 skip/reject 全部有据（单位约定分叉=回归锚首个真实捕获，
  人裁面挂账批 D：公式字符串改 kN 语境或 REGISTRY 改 N 语境）；P3 差异表落盘
  `_work/interface-config-import-report.md`（人裁唯一输入，DIFF_CLEAN 非门槛）；
  版本感知回放（v2/v3 现行行被 v1 键回放视新键）挂账批 D；LLM 复检另批挂账
  （批C 纯确定性，2026-11-12 人裁）。
- **批 D 三件人裁已锁（2026-11-12 用户批）**：① 单位分叉翻向=**公式面改 kN 语境**
  （录入面 F=270→710 惯例与 REGISTRY ×1000 为多数派；种子公式 Fm 键语义改 kN，引擎不动，
  批D 生成器按 kN 语境产出）；② 版本感知回放=**pipeline 按 code 查现行版**
  （新行 version=现行+1 换版语义，接批B retireSuperseded；同 version 才 skip）；
  ③ 真值回放=**批D 首任务值面种子化**（历史 test_records 提值载荷生成真
  regression-contexts，替换字典合成值；expected null=无有效组照拒）。
  差异表处置推荐（待人认）：welding-bend defaultValue 保留现行 90、reverse-bend label
  保留现行「弯曲性能评定」（均工程产物非标准条文）；拒收 3 件走扩字典（强屈比/超强比/
  最大荷重 term）后重抽回放证收敛。
- **扩展域方向（2026-11-12 用户裁）**：其他标准域（混凝土/焊接/砂浆/外加剂等）照钢筋域
  同款处理——四链+机械门+回归锚+append-only 纪律全盘复用，不另立方法；逐域供货三件
  （语料/语义字典条目/锚规则）后按链走，差异逐条人裁（spec §6「人工产物为准」同款）。

## 执行裁定（2026-11-12 批 2 执行中）

- **引擎 mean 口径**（plan 拍板，批 3a 装配器人审时复核）：mean = 有效组全精度均值，
  引擎不再修约；展示/报告口径由调用侧决定（spec §3.2「中间值不修约」推论）。
- **-3^2 = -9**：一元负号作用于幂（数学惯例），`power()` 折叠负号实现。
- **super_ratio data 键 = superRatios**（既有 2026-11-10 人裁，一致性测试对照时复认）。

## 迭代方向

- **批 3a 引擎接线**（前置 = 本批全绿已达成）：DynamicFormRenderer 内按 calc 行
  （formula 非空）改派发到引擎；修 half-up → 五成双时同步更新
  `tests/lib/calc-engine/consistency.test.ts` 用例 4 的 code 断言（1.13→1.12）；
  装配器 + 消费切点形状按 spec §4.3/§10。
