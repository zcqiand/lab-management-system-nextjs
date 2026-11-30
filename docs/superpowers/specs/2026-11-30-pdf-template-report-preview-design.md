# 设计：报告预览改 PDF 模板架构（Word 背景 + 坐标叠印）

> 2026-11-30 人批。取代 docx-preview 浏览器渲染路线（保真度差，库架构上限）。
> **⚠ v2 翻案（同日，人裁）：叠印观感否决，架构改 AcroForm 表单域填充——见文末「v2 翻案」节，
> 本节以下保留为 v1 史料。**

## 意图

报告预览/打印保真度太差（docx-preview 用 HTML 模仿 Word，字体/合并格/分页系统性走样）。
改为：**docx 模板在 Windows 上一次性转成 PDF 背景层 + 占位符坐标清单；运行时浏览器内
pdf-lib 按坐标叠印数据**。预览 = 打印 = 存档同一份 PDF，保真度问题从架构上消失。

## 目标 / 非目标

**目标**
- 预览与打印输出与 Word 模板版式一致（背景层 = Word 本尊渲染）
- 运行时零服务端依赖（纯浏览器 pdf-lib，Linux VPS 部署不需要装 Office/LibreOffice）
- 数据组装层（assembleReport / flattenForDocx 的 source 解析）原样复用
- 试点：105_混凝土抗压强度检测报告 一份模板全链路走通；其余模板批量生成另批

**非目标**
- 浏览器内在线编辑 docx（OnlyOffice 路线否决，内存不可承受）
- 套打模式改造（保留现状 HTML 套打，另行评估）
- docx 文件交付改造（docxtemplater 填 docx 链路保留不动，两条输出共用数据组装层）

## 已考虑并否决的路线

| 路线 | 否决原因 |
|---|---|
| 就地打磨 docx-preview | 库架构上限，天花板即现状 |
| LibreOffice 服务端转 PDF | 保真 90-95% 需校准；服务端新增依赖；VPS 要装包 |
| OnlyOffice Document Server | 保真最高但常驻 2-4GB 内存，VPS 余量不足 |
| pdf-lib 直接画整表 | 版式重新表达，与定版 docx 模板形成双真源漂移风险 |

## 架构

### 一次性管线（Windows 开发机，模板改动时才跑）

1. **docx → 空白 PDF**：Word/WPS COM（PowerShell）打开 data/templates 的 docx 模板，
   ExportAsFixedFormat / ExportAsFixedFormat 等价调用导出 PDF（背景层，版式=Word 100%）。
2. **占位符坐标抽取**：同一 COM 会话遍历 document 的 {tag} 占位符 Range，
   取 `Information(wdHorizontalPositionRelativeToPage)` /
   `Information(wdVerticalPositionRelativeToPage)` + 所在页码 →
   `<basename>.coords.json`（tag → {page, x, y, width, fontSize}）。
3. 产物落 `data/templates/`（正式件）：`<basename>.pdf` + `<basename>.coords.json`，
   随 manifests.ts 索引一并经 gen-template-index 分发到 public/templates。

### 运行时（浏览器内，任意 OS）

```
现有链路：initReportTemplateData → assembleReport → flattenForDocx（source 解析，原样复用）
    ↓
pdf-lib：加载 <basename>.pdf 为背景页 → 按 coords.json 逐 tag 在绝对坐标叠印值
    → CJK 用嵌入 TTF 子集（宋体系）；格子内超宽值走 fit 规则（缩字号优先，超限换行截断）
    → 产出成品 PDF（Blob）
    ↓
ReportPreviewModal：docx-preview renderAsync 分支替换为 PDF 展示
    （优先 <iframe>/<embed> 原生 PDF 查看器，零新依赖；样式不合再上 pdf.js——builder 裁量）
```

### 坐标与字体

- 坐标单位 pt（PDF 原生），origin 左下（pdf-lib 惯例）；coords.json 抽取时即换算
- 数据文字体：嵌入 TTF 子集（宋体系，从本机字体取，@pdf-lib/fontkit 子集化），
  与模板正文字体一致；字号随 coords.json 每格携带
- 空值仍打「—」（沿用 flattenForDocx 现行约定）

## 约束

- 新依赖 `pdf-lib`（及可选 `@pdf-lib/fontkit`）必须登记 version-lock.json（版本钉死铁律），
  走 npmmirror
- TDD：renderer 纯函数层（coords+flat data → 画格指令）先红后绿；COM 管线脚本人工验收
- 模板再维护 = 改 docx → 重跑管线（一条命令），仅在 Windows + WPS/Word 机器可跑——
  模板定版低频改动，可接受；管线脚本进仓（scripts/），使用说明进 docs/conventions/
- 功能 ID / reachability：预览入口仍是现有「报告预览」弹窗，触发元素挂 data-fn（现行纪律）

## 风险与对策

| 风险 | 对策 |
|---|---|
| COM 抽坐标对 vMerge/表格 cell 精度不够 | 105 试点先验证；不行则降级为「表格网格推坐标」（从 docx XML 读表格几何） |
| 格子内长值溢出 | fit 规则：缩字号 → 换行 → 截断，试点模板逐格核 |
| Word/WPS COM 弹窗卡死后台转换 | DisplayAlerts=0 + 绝对路径 + 超时强杀进程（护栏写进管线脚本） |

## 验收

- 105 模板预览弹窗显示 PDF：版式与 Word 打开原模板一致，数据落位与旧预览对照无错位
- 打印输出（浏览器打印 PDF）与预览逐像素一致
- `python scripts/gate.py -p lab-management-system-nextjs` 全绿

---

## v2 翻案：AcroForm 表单域填充（2026-11-30 人裁）

> v1 叠印实现过门后，用户目检预览截图否决：「不是浮在上面，而是嵌在内容里面的，
> 比如行超出了会跨行」——浮层叠印与内容不连续、位置漂移、字体观感问题并存。
> 用户选定 AcroForm 表单域填充路线（PDF 表单域填充 + 替换的经典方案：模板内建
> Text Field，按域名字段填值，拍平），并纠正拓扑误解：**没有独立背景件**——
> 模板是**单文件**：版式内容 + AcroForm 域烘焙在同一份 PDF 里（合同/申报表形态）。

### 与 v1 的差异

| 面 | v1（叠印，废弃） | v2（AcroForm，现行） |
|---|---|---|
| 模板产物 | 空白背景 PDF + coords.json（运行时消费） | **单件** `<basename>.pdf`：版式 + 域一体；coords.json 仅建库期建域用，不分发运行时 |
| 运行时写入 | pdf-lib 按绝对坐标 drawText 叠印 | 按域名字段取 Text Field → setText → 拍平 |
| 长值 | fit 规则（缩字号优先） | **真跨行**（域内换行，真字宽度量），超域高截断加 … |
| 观感 | 浮在内容上、漂移可见 | 嵌进内容流；域只是几何容器，拍平后即正文 |

### 探针结论（_work/probe-acroform-v2.mjs → 105-acroform-v2-filled.pdf，目检过）

- pdf-lib 1.17.1 **内置外观生成器不可托付**：multiline 首行 baseline 被推出裁剪框
  （探针实measured y=-7.066 vs 裁剪 y∈[2,18.8]）→ 文本层有字视觉无字；且 MK 默认
  白底黑框盖表格线。**外观流自己画**：`BT … Tf … Tm <hex> Tj ET`，
  `doc.context.flateStream(ops, {Type:"XObject", Subtype:"Form", BBox, Matrix,
  Resources:{Font:{F1: font.ref}}})` 挂 widget 的 AP.N
- `flatten({ updateFieldAppearances: false })`：1.17.1 无 `disableUpdating()`，
  此参数直接烘自定义 AP、禁内置重生成——拍平后 0 域，预览=打印=存档同一份
- 次序纪律：先 `addToPage`（空值）再 `setText`——反序会在 addToPage 内触发内置外观
  生成，WinAnsi 编码 CJK 直接炸
- encodeText 本版本回 PDFHexString 非 Uint8Array——`asBytes()` 归一
- 换行：按 `font.widthOfTextAtSize` 真字宽贪心逐字符断行；ASCII 连续段（日期/编号）
  不许拆——实现期 wrap 加 token 边界

### 建库期管线（替代 v1 管线的输出面）

1. COM 导出 + 坐标抽取不变（v1 管线复用），但产物语义变：coords.json 是
   **建库期中间件**——由 build 脚本据此在 PDF 上**建域**（createTextField +
   自定义空 AP），产出单件模板 PDF；coords.json 与中间 PDF 不分发到 public
2. 域几何：name=tag、Rect 由 coords 推（首行 baseline 钉 y，底边容 maxLines 行
   descent）；maxLines 应来自 Word 格高（建库期可知），而非探针的统一 2 行
3. 已知标定债（建库期修，随本路线实施）：COM 抽 width 偏大（首行压右侧列）、
   表内 cell 坐标漂移（强度值骑格线）、页首两枚域错位

### 运行时

```text
assembleReport → flattenForDocx（原样复用）
    ↓
加载单件模板 PDF → getForm() 按 tag setText（域即 SSOT，不再读 coords）
→ embed CJK 字体（覆盖守卫同 v1）→ 换行用真字宽逐域重算 AP.N
→ flatten({updateFieldAppearances:false}) → 成品 PDF（Blob）
    ↓
ReportPreviewModal：展示/打印分支同 v1（原生 PDF 查看器优先）
```

### 约束 / 验收（v1 条款继续有效，增补）

- pdf-lib 外观自绘三禁：禁内置外观生成器（CJK multiline 必隐形）、禁翻回
  `updateFieldAppearances` 默认 true、禁 MK 默认底色边框
- 验收增补：长值在格内真跨行（不缩字号不出格）；拍平后域数=0；文本层与视觉一致
