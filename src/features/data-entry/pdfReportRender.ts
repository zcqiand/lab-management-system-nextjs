/**
 * 报告预览 PDF 渲染内核（fn-ID: M03.F09.I03，v2 AcroForm 翻案批）。
 *
 * 输入单件模板 PDF（版式 + AcroForm 域一体，scripts/build-template-fields.mjs
 * 建库期产物）：按域名字段填值 → 逐域按真字宽换行重算自绘外观流（AP.N）→
 * flatten(updateFieldAppearances:false) 拍平 → 成品 bytes。域即 SSOT，不读 coords。
 *
 * 探针实证纪律（_work/probe-acroform-v2.mjs，设计文档 v2 节，禁翻回）：
 *   - pdf-lib 1.17.1 内置外观生成器对 CJK multiline 把首行 baseline 推出裁剪框
 *     → 文本层有字视觉无字——**禁用内置外观**，AP.N 一律自绘；
 *   - flatten 必须传 {updateFieldAppearances:false}——默认 true 会重生成内置
 *     外观打回隐形；1.17.1 无 disableUpdating()，此参数是唯一关口；
 *   - MK 默认白底黑框盖背景表格线——建库期已删（build 脚本），内核不再碰 MK；
 *   - encodeText 本版本回 PDFHexString 非 Uint8Array——asBytes() 归一。
 *
 * 换行：软断点分段（`-` `/` `.` 后可断）+ 最少行适配 wrapFit——字号随行数一起定，
 * 短值缩字排单行、窄格长编号两行断点对齐、表头长值单行不换行；极端长文超容量
 * （maxLines，由域 Rect 几何反推）末行截断加 …。空值约定：flat 缺失/空串/纯空白
 * → 「—」（现行约定）。
 * 字号：域 DA 里建库期钉的 Tf 值（field.setFontSize）——缺 DA 即 throw（禁兜底）。
 *
 * CellM 格内居中（任务 12 标定）：表内域建库期 Rect=整格 + widget /CellM 标记，
 * 内核按 Word 单元格对齐语义绘制（逐行水平居中 + 值块 ink 垂直居中）——coords.y
 * 来自占位符落点、占位符比典型值宽会自己换行（骑格线根因，T12 探针定量在案），
 * 表内域禁用 baseline 模式。表外/表头域维持 baseline 模式（首行钉域顶几何）。
 */
import fontkit from "@pdf-lib/fontkit";
import {
  PDFArray,
  PDFBool,
  PDFDocument,
  PDFDict,
  PDFField,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFFont,
  PDFString,
  PDFTextField,
  StandardFonts,
} from "pdf-lib";

/** 行距系数（倍行高）。与 build-template-fields.mjs 同值。 */
/** 最少行适配的可读字号下限（pt）：缩字不低于此，极端长文塞不下最多行时回退
 *  下限字号 + 末行截断（…）。 */
const FS_FIT_FLOOR = 5.5;
const LINE_HEIGHT = 1.4;
/** descent 占字号比例（域 Rect 底边在末行 baseline 下的余量）。与 build 脚本同值。 */
const DESCENT = 0.3;
/** ascent 占字号比例（CJK 字形顶在首行 baseline 上方）。CellM 居中用。 */
const ASCENT = 0.88;
/** CJK 字形实墨底边占字号比例（baseline 下方）。垂直居中按「实墨」算，
 *  不用 DESCENT（0.3 是域 Rect 余量，拿它居中会让字视觉偏低）。 */
const INK_DESCENT = 0.12;
/** 域内左右留白（pt）：文字起画 x = PAD。 */
const PAD = 1;
/** 页面级居中的标题域（2026-11-30 用户反馈：检测公司名称/报告名称应在页面居中）
 *  ——建库 Rect 横向定位遗留超页宽（jgmc [301.2,751.2] > 页宽 595.28），PAD 起画
 *  整体左偏；这两个域改按「行宽在页宽内居中」落画，不受 Rect 横向位置影响。 */
const PAGE_CENTER_TAGS = new Set(["jgmc", "bgmc"]);

/** renderPdfReport 输入：单件模板 PDF（含域）+ 扁平数据（+ 可选自定义字体 bytes）。 */
export interface RenderPdfReportInput {
  /** 单件模板：版式 + AcroForm 域一体（build-template-fields.mjs 产物）。 */
  pdfBytes: Uint8Array | ArrayBuffer;
  /** tag（=域名字段）→ 值；缺失/空 → 「—」。 */
  flat: Record<string, string>;
  /** 不传 → 标准 Helvetica（仅 ASCII 值）；传 → embedCjkFont 嵌入（中文必需）。 */
  fontBytes?: Uint8Array | ArrayBuffer;
}

/**
 * CJK 字体嵌入（v1 实证决策不变）：registerFontkit + subset:false 全量嵌入 +
 * 字形覆盖守卫。嵌入路线是实证决策，不是默认值——105 探针证明 pdf-lib subset:true
 * 的 FontFile2 只含子集字形但内容流 CID 引用越界 GID → 渲染大面积空字形（文本层
 * 因 ToUnicode CMap 仍正确，结构断言测不出）；换 fonttools 预清洗源字体仍缺字
 * ——坐实 subsetter GID 重映射缺陷，与源字体无关。subset:false 渲染 100% 正确。
 * 代价（全量嵌入 14.8MB 原字体不可接受）由建库期 fontTools 预子集消化：资产已是
 * GB2312 全集子集（~3MB，再生成见 scripts/subset-report-font.py），每份报告增量
 * ≈ 子集字体体积。charset 外字符（如 𠮷）不静默兜底——fontkit 覆盖检查 fail-fast，
 * 缺字 throw 并列出全部缺失字符（禁兜底铁律同源）。扩字 = 改 RANGES 重跑再生成。
 */
export async function embedCjkFont(
  pdfDoc: PDFDocument,
  fontBytes: Uint8Array | ArrayBuffer,
  texts: Iterable<string>,
): Promise<PDFFont> {
  const fkFont = fontkit.create(Buffer.from(new Uint8Array(fontBytes)));
  const missing = new Set<string>();
  for (const text of texts) {
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      // 换行/控制字符不是字形诉求，跳过；其余逐字符查覆盖
      if (cp < 0x20 || /\s/.test(ch)) continue;
      if (!fkFont.hasGlyphForCodePoint(cp)) missing.add(ch);
    }
  }
  if (missing.size > 0) {
    throw new Error(
      `报告字体缺字形（fail-fast，禁兜底）：${[...missing].join(" ")}。` +
        `扩字：改 scripts/subset-report-font.py 的 RANGES 后重跑再生成资产。`,
    );
  }
  pdfDoc.registerFontkit(fontkit);
  return pdfDoc.embedFont(fontBytes, { subset: false });
}

/** encodeText 归一：本版本 pdf-lib 对 PDFFont.encodeText 回 PDFHexString，asBytes 取字节。 */
function encodedBytes(font: PDFFont, text: string): Uint8Array {
  const encoded: unknown = font.encodeText(text);
  if (encoded instanceof Uint8Array) return encoded;
  return (encoded as { asBytes(): Uint8Array }).asBytes();
}

/** 文本 → token 序列：ASCII 连续段（!-~）整段一个 token（日期/编号不拆），其余逐字符。 */
function tokenize(text: string): string[] {
  return text.match(/[\x21-\x7E]+|[\s\S]/g) ?? [];
}

/** ASCII run → 软断点分段：`-` `/` `.` 后可断（断点附前段尾）——编号/日期/标准号
 *  的排版断法；CJK/空白已由 tokenize 逐字成段。 */
function segmentize(text: string): string[] {
  const segments: string[] = [];
  for (const token of tokenize(text)) {
    if (token.length <= 1 || !/^[\x21-\x7E]+$/.test(token)) {
      segments.push(token);
      continue;
    }
    let start = 0;
    for (let i = 0; i < token.length; i++) {
      if (i === token.length - 1 || "-/.".includes(token[i]!)) {
        segments.push(token.slice(start, i + 1));
        start = i + 1;
      }
    }
  }
  return segments;
}

/** 贪心换行（粒度=软断点段）：单独超宽的段内按字符硬拆。行拼接恒还原原值。 */
function greedyWrap(
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  segments: string[],
): string[] {
  const fits = (s: string): boolean => font.widthOfTextAtSize(s, fontSize) <= maxWidth;
  const lines: string[] = [];
  let cur = "";
  for (const seg of segments) {
    // 超宽段（放不进空行的 ASCII 段）按字符硬拆成多行——
    // 拆前先冲掉 cur（硬拆行是整行起画，带着 cur 会拼出超宽行）
    let rest = seg;
    if (!fits(rest) && rest.length > 1 && cur) {
      lines.push(cur);
      cur = "";
    }
    while (!fits(rest) && rest.length > 1) {
      let take = rest.length;
      while (take > 1 && !fits(rest.slice(0, take))) take--;
      lines.push(cur + rest.slice(0, take));
      cur = "";
      rest = rest.slice(take);
    }
    if (fits(cur + rest)) {
      cur += rest;
      continue;
    }
    if (cur) {
      lines.push(cur);
      cur = "";
    }
    cur = rest;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** 最少行适配（2026-11-30 用户截图反馈 + 模板原版参考件确认的排版口径）：
 *  L 从 1 起逐级试探，取「换行 ≤ L 行的最大字号（≥ 可读下限）」的最小可行 L。
 *  短值（日期/编号/CJK 短词）缩字排单行；窄格长编号缩到两行软断点对齐；
 *  表头长值单行不换行——根治换行第 2 行 baseline 落进下一行域带的串行
 *  （表头域 Rect 高 27.9pt≈2 行容量 vs 行距 15.6pt=1 行带的模板错位，
 *  最少行规则优先 L=1，错位不再被触发）。
 *  全部 L 不可行（极端长文塞不下最多行）→ 下限字号贪心换行 + 末行截断加 …。 */
function wrapFit(
  font: PDFFont,
  daFontSize: number,
  maxWidth: number,
  maxLines: number,
  text: string,
): { fontSize: number; lines: string[] } {
  // DA 字号本身低于可读下限的域以下限为界——不许把能放下的内容缩没了
  const floorFs = Math.min(FS_FIT_FLOOR, daFontSize);
  const segments = segmentize(text);
  const lineCountAt = (fs: number): number =>
    greedyWrap(font, fs, maxWidth, segments).length;
  for (let L = 1; L <= maxLines; L++) {
    if (lineCountAt(floorFs) > L) continue;
    let lo = floorFs;
    let hi = daFontSize;
    // 贪心行数随字号单调不增——二分找「≤ L 行的最大字号」
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (lineCountAt(mid) <= L) lo = mid;
      else hi = mid;
    }
    return { fontSize: lo, lines: greedyWrap(font, lo, maxWidth, segments) };
  }
  return {
    fontSize: floorFs,
    lines: truncateLines(
      font,
      floorFs,
      maxWidth,
      maxLines,
      greedyWrap(font, floorFs, maxWidth, segments),
    ),
  };
}

/** 超容量截断：保留前 maxLines-1 行，余量并回末行按字符截断加 …（≥1 字符）。 */
function truncateLines(
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines: number,
  lines: string[],
): string[] {
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines - 1);
  const rest = lines.slice(maxLines - 1).join("");
  let out = rest;
  const fits = (s: string): boolean => font.widthOfTextAtSize(s, fontSize) <= maxWidth;
  while (out.length > 1 && !fits(`${out}…`)) out = out.slice(0, -1);
  return [...kept, `${out}…`];
}

/** 域 DA 里的字号（建库期 field.setFontSize 钉入）——缺即 throw（禁兜底）。 */
function daFontSize(widget: PDFDict, fieldDict: PDFDict, tag: string): number {
  const read = (dict: PDFDict): number | null => {
    const da = dict.lookupMaybe(PDFName.of("DA"), PDFString, PDFHexString);
    const s = da ? da.asString() : null;
    if (!s) return null;
    const m = /([\d.]+)\s+Tf/.exec(s);
    return m ? parseFloat(m[1]!) : null;
  };
  const size = read(widget) ?? read(fieldDict);
  if (!size || !Number.isFinite(size) || size <= 0) {
    throw new Error(
      `pdfReportRender: 域 ${tag} 的 DA 无字号（建库期 build-template-fields` +
        ` 须 setFontSize 钉入）——禁兜底`,
    );
  }
  return size;
}

/** 取域的 widget 与 acroField。 */
function resolveWidget(
  pdfDoc: PDFDocument,
  field: PDFField,
): { acro: PDFField["acroField"]; widget: PDFDict } {
  const acro = field.acroField;
  const kids = acro.Kids();
  const widget = pdfDoc.context.lookup(
    kids && kids.size() > 0 ? kids.get(0) : acro.dict,
  ) as PDFDict;
  return { acro, widget };
}

/** 统一字号（2026-12-01 用户反馈：表格单元字号 = 非表格字号）：
 *  取「非表格、非页面标题」域的 DA 字号众数（并列取小）。无此类域 → null
 *  （表内域各用自己的 DA，不兜底造数）。 */
function unifiedBodyFontSize(pdfDoc: PDFDocument, fields: PDFField[]): number | null {
  const count = new Map<number, number>();
  for (const field of fields) {
    const tag = field.getName();
    if (PAGE_CENTER_TAGS.has(tag)) continue;
    const { acro, widget } = resolveWidget(pdfDoc, field);
    if (widget.get(PDFName.of("CellM")) != null) continue;
    const size = daFontSize(widget, acro.dict, tag);
    count.set(size, (count.get(size) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestN = 0;
  for (const [size, n] of count) {
    if (n > bestN || (n === bestN && best != null && size < best)) {
      best = size;
      bestN = n;
    }
  }
  return best;
}

/** 填域渲染：加载单件模板 → 逐域填值 + 自绘外观 → 拍平 → bytes。 */
export async function renderPdfReport(input: RenderPdfReportInput): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(input.pdfBytes);
  const form = pdfDoc.getForm();
  const fields = form.getFields();
  if (fields.length === 0) {
    throw new Error(
      "pdfReportRender: 模板 PDF 无 AcroForm 域——须先跑 scripts/build-template-fields.mjs 建域",
    );
  }

  // 值先定（空值「—」约定 + 字体覆盖守卫吃全量文本）
  const values = new Map<string, string>();
  for (const field of fields) {
    const raw = input.flat[field.getName()];
    values.set(field.getName(), raw != null && raw.trim() !== "" ? raw : "—");
  }
  const font =
    input.fontBytes != null
      ? await embedCjkFont(pdfDoc, input.fontBytes, values.values())
      : await pdfDoc.embedFont(StandardFonts.Helvetica);
  // 标准 Helvetica 只吃 WinAnsi（≈Latin-1）：CJK/全角/谚文不可编码——不传
  // fontBytes 就遇 CJK 值是调用方缺陷，fail-fast（禁兜底），不抛 WinAnsi 神秘错
  if (input.fontBytes == null) {
    // CJK/全角/谚文区段（不含 U+2014 等通用标点——「—」空值标记走 WinAnsi 可编码）
    const NON_LATIN = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿︐-﹯＀-￯]/;
    for (const [tag, v] of values) {
      if (NON_LATIN.test(v)) {
        throw new Error(
          `pdfReportRender: 域 ${tag} 含 CJK/全角值但未传 fontBytes——` +
            `须传 CJK 嵌入字体（src/assets/fonts/NotoSerifSC-Regular.ttf）`,
        );
      }
    }
  }

  // 字号统一（2026-11-30 用户反馈「字体要跟书签标题一样大，不许有大有小」）：
  // 格内域先按 DA 字号（=建库期钉的书签标题字号）贪心换行——行数 ≤ 容量即贴 DA
  // 排（全表统一大字）；放不下才退最少行适配缩字。表头/表外域保持最少行适配
  // （单行优先：第 2 行会压进下一行域带=串行根因，2026-11-30 探针实证）。
  const pageW = pdfDoc.getPage(0).getWidth();
  const bodyFontSize = unifiedBodyFontSize(pdfDoc, fields);
  for (const field of fields) {
    const tag = field.getName();
    const { acro, widget } = resolveWidget(pdfDoc, field);
    const cellMode = widget.get(PDFName.of("CellM")) != null;
    // 表内域字号 = 非表格字号（统一字号）；表外域用自己的 DA
    const fontSize =
      cellMode && bodyFontSize != null
        ? bodyFontSize
        : daFontSize(widget, acro.dict, tag);

    // 域几何：Rect = [x1 y1 x2 y2]（build 脚本 addToPage 落下的矩形）
    const rectArr = widget.lookup(PDFName.of("Rect"), PDFArray);
    const nums = rectArr
      .asArray()
      .map((n) => (n instanceof PDFNumber ? n.asNumber() : NaN));
    let w = nums[2]! - nums[0]!;
    const h = nums[3]! - nums[1]!;
    // 容量反推（build 脚本几何：h = (DESCENT + LINE_HEIGHT·maxLines)·fontSize）
    // 表内域 Rect=整格，几何与字号无关 → 按实际字号 floor 反推容量。
    const rawCap = (h / fontSize - DESCENT) / LINE_HEIGHT;
    const maxLines = Math.max(
      1,
      cellMode ? Math.floor(rawCap + 1e-6) : Math.round(rawCap),
    );

    // CellM 格内模式（任务 12 标定）：build 期 Rect=整格 + /CellM 标记的表内域，
    // 按 Word 单元格对齐语义绘制。/CA（horizontal Center Align）/CV（vertical）
    // = PDFBool：true 居中 / false 左·顶；缺省=居中（105 表内数据格的常态）。
    // 左上格（备注/结论）：x 钉 PAD、首行 baseline = h − ASCENT·fs（格顶下移）。
    // 否则（表外/表头域）：baseline 模式，首行 baseline 钉 Rect 顶几何、左起 PAD。
    const caFlag = widget.lookupMaybe(PDFName.of("CA"), PDFBool);
    const cvFlag = widget.lookupMaybe(PDFName.of("CV"), PDFBool);
    const cellCenterX = cellMode && (caFlag == null || caFlag.asBoolean() !== false);
    const cellTopAlign = cellMode && cvFlag != null && cvFlag.asBoolean() === false;
    // 标题域（jgmc/bgmc）Rect 横向归一化（页面居中前置，2026-11-30 用户反馈）：
    // 建库遗留 Rect 超页宽（jgmc [301.2,751.2]——起点 301.2 已在页面中心右侧，
    // 盒内负 x 会被 AP BBox 裁剪、clamp 则假居中），横向拉齐整页宽带 [0, pageW]
    // 后居中落画恒在盒内。纵向几何不动。
    if (PAGE_CENTER_TAGS.has(tag) && !cellMode) {
      nums[0] = 0;
      nums[2] = pageW;
      w = pageW;
      widget.set(PDFName.of("Rect"), pdfDoc.context.obj([0, nums[1], pageW, nums[3]]));
    }
    const availW = w - 2 * PAD;
    const value = values.get(tag)!;
    // 字号统一（2026-12-01 改：表格单元字号 = 非表格字号，见 unifiedBodyFontSize）：
    // 格内域先按统一字号贪心换行，行数 ≤ 容量即贴该字号排；放不下才退最少行适配
    // 缩字。表外域直接最少行适配（单行优先：第 2 行会压进下一行域带=串行根因）。
    const daLines = greedyWrap(font, fontSize, availW, segmentize(value));
    const { fontSize: fs, lines } =
      cellMode && daLines.length <= maxLines
        ? { fontSize, lines: daLines }
        : wrapFit(font, fontSize, availW, maxLines, value);
    let ops = "";
    lines.forEach((line, i) => {
      const lineWidth = font.widthOfTextAtSize(line, fs);
      let xInBox: number;
      let baselineInBox: number;
      if (cellMode) {
        if (cellTopAlign) {
          // 顶对齐：首行贴格顶（ASCENT·fs 下移），逐行下移——与 Word 顶对齐一致
          baselineInBox = h - ASCENT * fs - i * LINE_HEIGHT * fs;
        } else {
          // 垂直居中（2026-12-01 用户反馈：表格单元行垂直居中）：
          // 整个值块的实墨（首行顶 ASCENT·fs → 末行底 INK_DESCENT·fs）在格高内居中
          const inkH =
            (ASCENT + INK_DESCENT) * fs + (lines.length - 1) * LINE_HEIGHT * fs;
          baselineInBox = (h + inkH) / 2 - ASCENT * fs - i * LINE_HEIGHT * fs;
        }
        xInBox = cellCenterX ? Math.max(0, (w - lineWidth) / 2) : PAD;
      } else {
        // 表外域统一实墨居中（2026-12-01 用户居中语义；对齐精度由 build 侧
        // Rect 钉标签行保证——marker y 与标签 baseline 的偏差逐页漂移，内核
        // 拿矩形盲猜必然此页对彼页歪，见 build-template-fields.mjs 标签行实测）
        const inkH = (ASCENT + INK_DESCENT) * fs + (lines.length - 1) * LINE_HEIGHT * fs;
        baselineInBox = (h + inkH) / 2 - ASCENT * fs - i * LINE_HEIGHT * fs;
        // 标题域（jgmc/bgmc，Rect 已归一化整页宽带）：行宽在页宽内居中
        xInBox = PAGE_CENTER_TAGS.has(tag) ? (pageW - lineWidth) / 2 : PAD;
      }
      const hex = Buffer.from(encodedBytes(font, line)).toString("hex").toUpperCase();
      ops += `BT 0 0 0 rg /F1 ${fs} Tf 1 0 0 1 ${xInBox.toFixed(2)} ${baselineInBox.toFixed(2)} Tm <${hex}> Tj ET\n`;
    });
    const apStream = pdfDoc.context.flateStream(ops, {
      Type: "XObject",
      Subtype: "Form",
      FormType: 1,
      BBox: pdfDoc.context.obj([0, 0, w, h]),
      Matrix: pdfDoc.context.obj([1, 0, 0, 1, 0, 0]),
      Resources: pdfDoc.context.obj({ Font: { F1: font.ref } }),
    });
    const apDict = pdfDoc.context.obj({});
    apDict.set(PDFName.of("N"), pdfDoc.context.register(apStream));
    widget.set(PDFName.of("AP"), apDict);
    // 建库期只建 Text 域（build-template-fields.mjs）——非 Text 域是模板缺陷 fail-fast
    if (!(field instanceof PDFTextField)) {
      throw new Error(`pdfReportRender: 域 ${tag} 非 Text 域（建库契约只建 Text 域）`);
    }
    field.setText(values.get(tag)!);
  }

  // 拍平：updateFieldAppearances:false 直接烘自绘 AP（默认 true 会重生成内置
  // 外观打回隐形——探针实measured 事故，禁翻回）。拍平后预览=打印=存档同一份。
  form.flatten({ updateFieldAppearances: false });
  // pdf-lib 1.17.1 flatten 缺陷对冲：拍平把 AP 烘进页内容并清空 AcroForm /Fields，
  // 但不清理页 /Annots——widget 对象已删，注释引用悬空，严格解析器（MuPDF/pypdf/
  // 归档阅读器）报 cannot find object in xref。拍平产物必须是干净存档件：
  // 页 /Annots 摘除 + AcroForm 从目录摘除（域值已进页内容流，注释层整体退役）。
  for (const page of pdfDoc.getPages()) {
    page.node.delete(PDFName.of("Annots"));
  }
  pdfDoc.catalog.delete(PDFName.of("AcroForm"));
  return pdfDoc.save();
}
