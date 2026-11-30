# PLAN：报告预览 PDF 模板架构（105 试点）

> 规格：`docs/superpowers/specs/2026-11-30-pdf-template-report-preview-design.md`（2026-11-30 人批）
> fn-ID 锚点：**M03.F09.I03 锚点说明**（现有 ID，已上线；渲染内核替换，入口不变，无需新 ID）
> 试点范围：`105_混凝土抗压强度检测报告` 一份模板全链路；其余 29 份模板批量生成另批。
> **⚠ v2 翻案（同日人裁）：叠印观感否决 → AcroForm 表单域填充。见文末「v2 任务面」节；
> T1-T7 已按 v1 执行完毕（gate 绿），v2 复用其产物，改动集中在 T2/T3/T7。**

## 任务依赖图

```
T1 依赖引入 ─┬→ T3 renderer 纯函数 ─┬→ T5 弹窗切换 ─→ T6 打印 ─┐
T2 COM 管线 ─┘   （T2/T3 可并行）      T4 字体嵌入 ─┘            ├→ T8 收官
                              T7 模板产物静态服务 ──────────────┘
```

- T2 在 Windows + WPS/Word 本机跑（COM），T1/T3/T4 纯代码可并行
- T5 前 T2、T3、T4 必须全部就位

---

### 任务 1: 引入 pdf-lib 与 fontkit 并登记 version-lock

- fn-ID: M03.F09.I03（支撑件，无独立子项）
- 文件: `package.json` / `package-lock.json` / `version-lock.json`
- 测试先行: 无（依赖任务，不适用 red-first）
- 内容: `pdf-lib` + `@pdf-lib/fontkit` 进 devDependencies，版本登记 version_lock，
  npm 走 registry.npmmirror.com
- 验证: `npm install` 干净通过；`node -e "require('pdf-lib')" 可加载；
  gate -p lab-management-system-nextjs 不因版本漂移红

### 任务 2: COM 管线脚本（docx → 空白 PDF + coords.json）

- fn-ID: M03.F09.I03（工具链，产物为模板正式件）
- 文件: `scripts/export-template-pdf.ps1`（COM：ExportAsFixedFormat 导 PDF +
  遍历 {tag} Range 取 `Information(wdHorizontal/VerticalPositionRelativeToPage)`
  + 页码 + 字号）+ `scripts/export-template-pdf.mjs`（包装：参数化模板 basename，
  调 ps1，产物落 `src/data/templates/<basename>.pdf` + `<basename>.coords.json`）
- 测试先行: 管线本体 COM 不可单测——**coords 消费端先红**：
  先写 `tests/features/data-entry/templateCoords.test.ts`
  （schema 校验：每 entry 含 page/x/y/fontSize，单位 pt、origin 左下换算约定），
  对 105 的 coords.json 断言含已知占位符 tag（如 wtdw/bgbh/rows 相关）
- 风险预案（设计已批）: COM Range 坐标精度不足时降级「docx XML 表格几何推坐标」，
  该降级另开任务，不静默改路线
- 护栏（写死在 ps1）: DisplayAlerts=0、绝对路径、单实例、超时 60s 强杀 WINWORD/wps
- 验证: `node scripts/export-template-pdf.mjs 105_混凝土抗压强度检测报告`
  产出两件；vitest coords 测试转绿；肉眼开 PDF 核版式

### 任务 3: renderer 纯函数层（coords + flat data → 成品 PDF bytes）

- fn-ID: M03.F09.I03（渲染内核）
- 文件: `src/features/data-entry/pdfReportRender.ts` +
  `tests/features/data-entry/pdfReportRender.test.ts`
- 测试先行（red）: 两层断言——
  1. 纯排布函数 `layoutTexts(coords, flat)`：坐标换算（pt、origin 翻转）、
     fit 规则（格子超宽→缩字号→换行→截断）、空值打「—」（沿用现行约定）
  2. 集成：用最小空白 PDF（测试内 pdf-lib 现造 1 页 A4）+ 伪造 coords +
     flat data → `renderPdfReport()` 输出 bytes → pdf-lib 重新加载，
     断言页数与提取文本含期望值
- 实现: `renderPdfReport({pdfBytes, coords, flat, fontBytes}) : Promise<Uint8Array>`
- 验证: `npx vitest run tests/features/data-entry/pdfReportRender.test.ts` 由红转绿

### 任务 4: CJK 字体嵌入

- fn-ID: M03.F09.I03（支撑件）
- 文件: 字体资产（本机宋体系 TTF 取子集，落 `src/assets/fonts/`，正式件）+
  `src/features/data-entry/pdfReportRender.ts` 内 `embedCjkFont()`（fontkit）
- 测试先行: `tests/features/data-entry/pdfReportRender.test.ts` 追加用例——
  嵌字体后 drawText 中文（`混凝土`）→ 输出 PDF 重载提取含该文本
- 验证: 同任务 3 命令，全部绿

### 任务 5: ReportPreviewModal 切换 PDF 渲染（105 试点路径）

- fn-ID: M03.F09.I03
- 文件: `src/features/data-entry/ReportPreviewModal.tsx`（renderPreview 内：
  模板存在 `<basename>.pdf` + coords → 走 PDF 叠印出 blob；
  否则保留 docx-preview 分支回退——非试点模板行为不变）+
  `tests/features/data-entry/pdfPreviewModal.dom.test.tsx`
- 测试先行: dom 测试（msw mock 数据）——断言弹窗渲染 `<iframe>`（blob URL）
  而非 docx-preview 容器；模板无 PDF 产物时回退旧链路（回归断言不破）
- 入口: 详情页预览按钮已挂 `data-fn="M03.F09.I03"`
  （ReceiptDetailPage.tsx:80）；**DataEntryPage 入口核对/补挂同款 data-fn**
- 展示形态: 优先 `<iframe>` 原生 PDF 查看器（零新依赖）；样式不合弹窗再上 pdf.js
  （builder 裁量，裁量结果记任务注记）
- 验证: `npx vitest run tests/features/data-entry/pdfPreviewModal.dom.test.tsx`
  及现有 `reportPreviewLoadingGating.dom.test.tsx` 回归绿；
  本机起 dev server 真开 105 预览肉眼核（reachability：按钮→弹窗→PDF 可见）

### 任务 6: 打印链路（打印成品 PDF）

- fn-ID: M03.F09.I03
- 文件: `src/features/data-entry/ReportPreviewModal.tsx`（打印钮：PDF 路径下
  blob → 隐藏 iframe contentWindow.print()；docx 回退路径维持 window.print 现状）+
  打印相关 dom 测试并入任务 5 测试文件
- 测试先行: dom 测试断言 PDF 路径点击打印触发 iframe print（mock）
- 验证: vitest 绿 + 本机实测打印预览（浏览器打印对话框显示 PDF 版式）

### 任务 7: 模板产物静态服务链路

- fn-ID: M03.F09.I03（部署面）
- 文件: `scripts/gen-template-index.mjs`（扩展：索引 *.pdf/*.coords.json 进
  manifests.ts 或独立 coords 索引）+ public/templates 产物拷贝（构建/脚本内）+
  `tests/features/data-entry/templateAssetsReachable.test.ts`
- 测试先行: 断言 105 的 pdf/coords 在 public/templates 下可达（fs 断言 +
  fetch URL 构造与 pickTemplateUrl 同形状）
- 验证: vitest 绿；`npm run build` 通过（产物进 bundle/public 不破构建）

### 任务 8: 收官——功能树说明更新 + CHANGELOG + gate

- fn-ID: M03.F09.I03（元数据）
- 文件: `docs/functions/function-tree.md`（I03 说明「找模板 docx 渲染」→
  「PDF 模板叠印渲染，105 试点，其余回退 docx-preview」——**走 /tree-change 人批**）+
  `CHANGELOG.md`（[Unreleased] + 三仓兄弟同步清单——react/vue 仍 docx-preview，
  是否跟进另批）+ 手簿 `docs/conventions/`（COM 管线使用说明：仅 Windows + WPS/Word）
- 验证: suite 根 `python scripts/gate.py -p lab-management-system-nextjs` 全绿；
  `/handoff` 更新 `.state/session.json`

---

## 明确不做（本批）

- 其余 29 份模板的 PDF 产物批量生成（105 验收后另批）
- 套打模式（HTML overlay）改造——保留现状
- 旧叠印链路保留为死代码待清（运行时不再消费 coords.json；public/templates 的
  coords.json 不再分发——见 T9）
- docxtemplater 填 docx 交付链路——保留不动
- react / vue 兄弟仓同款改造——nextjs 试点验收后另行决策

---

## v2 任务面（AcroForm 翻案批，2026-11-30 人裁后新增）

> 探针已定设计细节（_work/probe-acroform-v2.mjs 目检过）：外观自绘 + flatten
> `{updateFieldAppearances:false}` + addToPage/setText 次序 + 真字宽换行。
> fn-ID 仍锚 M03.F09.I03；旧叠印任务的代码不回滚，只替换运行时内核。

### 任务 9: 建域脚本（coords + 背景 PDF → 单件 AcroForm 模板）

- fn-ID: M03.F09.I03（工具链，产物为模板正式件）
- 文件: `scripts/build-template-fields.mjs`（coords.json + 现背景 PDF →
  逐 tag createTextField + 自定义空 AP（探针 v2 几何：首行 baseline 钉 y、
  底边容 maxLines 行 descent、MK /BG /BC 删除）→ 覆写写回
  `src/data/templates/<basename>.pdf`；产物=单件正式件）+
  `tests/features/data-entry/templateFields.test.ts`（schema 断言：单件模板
  域数=coords 数、域 name=tag、无 MK 底色）
- 测试先行: 对 105 单件模板断言（templateFields.test.ts 先红——现 PDF 无域）
- 验证: `node scripts/build-template-fields.mjs 105_混凝土抗压强度检测报告`
  产出单件；vitest 绿；pdf-lib 重载断言 getFields().length=89、无 MK
- 注记: coords.json 建库期中间件身份不变，但**不再进 public/templates 分发**（T9 连带清理）

### 任务 10: 运行时内核替换（叠印 drawText → 填域 + 自绘 AP + 拍平）

- fn-ID: M03.F09.I03
- 文件: `src/features/data-entry/pdfReportRender.ts`（内核重写：加载单件模板 →
  getForm() 逐域 setText（域=SSOT，不读 coords）→ embed CJK 字体（覆盖守卫同 v1）→
  逐域真字宽换行重算 AP.N（ASCII 连续段不拆）→ flatten
  `{updateFieldAppearances:false}` → bytes）+
  `tests/features/data-entry/pdfReportRender.test.ts`（重写断言面：
  长值跨行（文本层多行）、拍平后域数=0、文本层=视觉值、缺 tag→throw）
- 测试先行: red-first（新断言对现内核必红）
- 验证: `npx vitest run tests/features/data-entry/pdfReportRender.test.ts` 由红转绿
- 探针纪律全带：addToPage 空值在前/setText 在后（建域时）、encodeText asBytes 归一、
  MK /BG /BC 删除、禁内置外观生成器

### 任务 11: 弹窗/打印/静态服务三面接 v2 内核

- fn-ID: M03.F09.I03
- 文件: `src/features/data-entry/ReportPreviewModal.tsx`（PDF 分支改调 v2 内核：
  fetch 单件模板 PDF、不再 fetch coords.json）+
  `scripts/gen-template-index.mjs`（停发 coords.json 到 public/templates，
  PDF 索引形状不变）+ `tests/features/data-entry/templateAssetsReachable.test.ts`
  （断言 coords.json 已退出分发面）+ `tests/features/data-entry/pdfPreviewModal.dom.test.tsx`
  （回归绿即可，行为面不变）
- 验证: vitest 全绿；`npm run build` 过；本机 dev server 真开 105 预览肉眼核：
  数据嵌在内容里、长值跨行、无白盒浮层
- 注记: 用户目检是本任务验收的一部分（验收顺序照 live-milestone-verification-order：
  链路探活→单模板→全量）

### 任务 12: 标定债修复（COM 抽取面，建库期）

- fn-ID: M03.F09.I03（工具链精度）
- 文件: `scripts/export-template-pdf.ps1`（width 过采修正——placeholder Range 宽
  不等于可用宽，取所在 cell 文本区宽或右邻锚点回退）+ 表内 cell 坐标漂移修正
  （强度值骑格线、样品编号上移、页首两枚域错位——v1 探针页 1 目检在案）+
  `scripts/build-template-fields.mjs`（maxLines 从 Word 格高推，替换探针统一 2 行）
- 测试先行: 无（COM 管线不可单测——人工目检验收，探针 PDF 逐域核对）
- 验证: 重跑管线 + 建域 → 探针填充目检：无骑线、无错位、无压列；
  templateFields/templateCoords 测试不破
- 注记: 标定精度决定观感上限；若 COM Range 精度仍不足，降级「docx XML 表格几何
  推坐标」预案（设计已批）另开任务

### 任务 13: 收官 v2——文档/CHANGELOG/gate

- fn-ID: M03.F09.I03（元数据）
- 文件: `docs/conventions/report-template-pdf.md` 手簿改写（v1 叠印 → v2 AcroForm
  单件模板 + 探针纪律五条进手簿）+ `CHANGELOG.md`（v2 翻案记全）+
  `/tree-change` I03 说明更新提案改文案（叠印 → AcroForm 填域拍平）
- 验证: suite 根 gate 全绿；`/handoff` 更新 session.json
