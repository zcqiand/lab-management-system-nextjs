# 报告模板 PDF 管线（2026-11-30 人批设计，105 试点，v2 AcroForm 填域拍平）

> **【本仓残留面已退役 2026-12-03】pdf-lib 五件套收口（「建库产物校验归 print 仓」人裁）**：
> 12-01 退役批遗留的建库产物与索引生成段已清——`src/data/templates/*.pdf`（30 件
> 版式+AcroForm 单件真源副本）、`*.coords.json`（30 件建库期中间件）、
> `public/templates/*.pdf`（30 件分发副本）全部删除；gen-template-index.mjs 的
> pdf 扫描/拷贝/陈旧清理段退役，PDF_TEMPLATES 改硬编码（名单=print 仓
> TemplateRegistry 登记面，增删模板先落 print 仓再改这份名单）；依赖 pdf-lib 及
> 三件消费方测试（templateFields / templateCoords / templateAssetsReachable）
> 同批移除。PDF 模板版式/AcroForm 域/建库校验现归 print 仓唯一持有
> （TemplateRegistryTest + RenderAll 双渲染确定性探针两门永久化）。
>
> **【已退役 2026-12-01】print 立项批次（Task 9-12）收口**：105 成品渲染已迁移到
> print 渲染服务（X19 槽 5215，`https://lab-print` 形态见 print 仓），nextjs 侧
> ReportPreviewModal 经同源 `/api/print/*` 薄代理三步链取成品 PDF（Task 11 换调）。
> 本仓旧「本地叠印内核 + CJK 字体 embed + 建库期脚本」管线已随 Task 12 删除
> （pdfReportRender.ts / pdfReportRender.test.ts / src/assets/fonts / public/fonts /
> export-template-pdf.{mjs,ps1} / build-template-fields.mjs / subset-report-font.py）；
> 模板建库管线（Word COM 导出 + AcroForm 建域）现归 print 仓
> `scripts/`，字体资产归 print 仓 `src/main/resources/print/assets/fonts/`。
> 本文以下内容为退役前的历史记录，探针纪律与几何结论对 print 仓同源管线仍有参考价值。
>
> 背景：docx-preview 浏览器渲染保真度差（库架构上限），v1「背景 PDF + 坐标叠印」
> 因浮层效果被用户否决（字体问题/位置漂移/不是嵌在内容里/行超出会跨行）。现行
> **v2 路线：单件模板 = 版式 + AcroForm 域一体**。运行时 pdf-lib 按域名字段填值 →
> 逐域按真字宽换行重算自绘外观（AP.N）→ flatten 拍平 → 预览 = 打印 = 存档同一份。
> 值真正嵌进页面内容流，长值自动换行。设计全文见
> `docs/superpowers/specs/2026-11-30-pdf-template-report-preview-design.md`。

## 什么时候跑

**模板 docx 改版时才跑**（低频）。运行时零服务端依赖——Linux VPS 部署不需要
Office/LibreOffice，建库期管线只在 Windows + 装 Word 的开发机可跑。

## 怎么跑（三步链）

```powershell
node scripts/export-template-pdf.mjs 105_混凝土抗压强度检测报告   # ① Word 导出背景件 + 坐标
node scripts/build-template-fields.mjs 105_混凝土抗压强度检测报告  # ② 建域（产单件正式件）
node scripts/gen-template-index.mjs                               # ③ 分发到 public/templates/
```

- ② 产物：`<basename>.pdf` 直接**覆写**为「版式 + AcroForm 域」单件正式件
  （`<basename>.coords.json` 只是建库期中间件，不分发运行时）
- 之后 `npx prettier --write src/data/templates/manifests.ts`（见 gen-index 尾注）
- exit code：0 成功 / 1 用法或导出失败 / 2 超时（60s 强杀，含 WINWORD 残留清理）

## 域几何与对齐（cell 模式）

表内纯值格走 **cell 模式**：Rect = 整格，widget 打 `/CellM` + `/CA /CV`
（PDFBool：true 居中 / false 左·顶；缺省=居中）。内核按 Word 单元格对齐语义绘制：
水平居中 = `(格宽−行宽)/2`（左贴钉 PAD）；垂直居中 = 值块 ink 在格内居中
（`ink=(ASCENT+DESCENT)·fs+(n−1)·LH·fs`）；顶贴 = 首行 `h−ASCENT·fs`。表外/表头域
走 baseline 模式（首行 baseline 钉域顶几何）。

**格边界真源 = 背景 PDF 栅格线**（build-template-fields.mjs 内提取：解码内容流，
跟踪 q/Q/cm 矩阵栈，收 m/l 水平段与细 re 矩形，按 y 聚类合并）；**列拓扑与对齐
真源 = docx XML**（export-template-pdf.ps1 pass e 直读 document.xml：w:jc / w:vAlign /
w:vMerge / gridSpan，产出 colCellIdx/colCells）。两者与 Word COM 的 marker 坐标
（仅当窗口 seed）在 build 期对账，缺契约键即 fail-fast。

### Word COM 系统性不可信（T12 标定实证，勿回头依赖）

- `Information(6)` 对右列（col 9+）纯值格**谎报整整一行（20.7pt）**；marker y 只能
  当窗口 seed，不能当边界
- `ParagraphFormat.Alignment` 对样式继承居中的格读出 0（左）——对齐必须读 XML w:jc
- `Cell.Height` 对合并格只报首行高（20.7 ≠ 合并区真高）；表头布局表报 wdUndefined
- 单字符 marker（占位符换成 ¤ 再读）可杀占位符自换行误差（6.24pt→0），但救不了
  Information(6) 谎报

### 金标验证结论（calib PDF 实测）

Word 自渲染金标与内核公式全部 ≤0.6pt 吻合：行盒垂直居中偏差 0.6pt；baseline
公式（topGap+descent·fs）偏差 0.44pt；水平居中 459.29 vs 459.35。注意 calib docx
与正式模板表格上方内容长度不同 → 表体整体 y 平移（105 实测 −31.2pt），金标只能
做**相对几何**验证，绝对 y 不可比。

## 拍平缺陷对冲（内核已装，勿删）

pdf-lib 1.17.1 `flatten` 只烘 AP 进页内容 + 清空 AcroForm /Fields，**不清页
/Annots**——widget 对象已删而注释引用悬空，严格解析器（MuPDF/pypdf/归档阅读器）
报 cannot find object in xref。内核拍平后手工清各页 /Annots + 从目录摘除 AcroForm
（回归红线：tests `拍平产物无悬空引用`，禁删）。

## 运行时字体

- 填域字体 = `src/assets/fonts/NotoSerifSC-Regular.ttf`（**fontTools 预子集
  ~3MB**，GB2312 全集口径）。charset 外字符运行时 fail-fast throw（禁兜底）。
- 扩字：改 `scripts/subset-report-font.py` 的 RANGES → 重跑再生成资产 →
  `npx vitest run tests/features/data-entry/pdfReportRender.test.ts`。
  **文件名保持稳定**（ReportPreviewModal 的字体 URL 与测试 mock 钉死）。
- 嵌入走 subset:false（pdf-lib subset:true 对 CJK 有 GID 重映射缺陷，
  实证见 pdfReportRender.ts 注释，**禁翻回 subset:true**）。

## 护栏与已知约束

- COM 弹窗卡死：脚本内 DisplayAlerts=0 + 60s 超时 + PID-diff 强杀
- marker（¤ U+00A4）不得先存于模板（fail-fast）；读后即删
- 完整性对账：wrapper 用 pizzip 对 docx 占位符数 × coords 键数双向 diff，
  不齐即 fail-fast（禁半成品入库）
- 已知亚点级余量：相邻格 Rect 有 ≤3.5pt 横向交叠（COM cellLeft 亚格误差）；
  居中绘制值不相撞，目检无碍。核验工具链在 `_work/`（dump-field-rects /
  verify-filled-geometry / gold-gridlines，过程件不入库）
- 完整模板家族（其余 29 份）批量建域另批；未登记模板自动回退 docx-preview
  旧链路（行为不变）
