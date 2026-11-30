/**
 * 报告预览 PDF 渲染内核测试（fn-ID: M03.F09.I03，v2 AcroForm 翻案批）。
 *
 * 内核契约（设计 v2）：输入单件模板 PDF（版式 + AcroForm 域一体），按域名字段填值
 * → 逐域按真字宽换行重算自绘外观流（AP.N）→ flatten(updateFieldAppearances:false)
 * 拍平 → 成品 bytes。域即 SSOT，不读 coords。
 *
 * 模板自包含现造（镜像 scripts/build-template-fields.mjs 的建域几何），
 * 不依赖外部模板文件。断言面：
 *   - 拍平完整（域数=0）、值进内容流（文本层=视觉值，v1 内置外观隐形事故的回归红线）
 *   - 长值跨行（逐域 maxLines 行内换行）、ASCII 连续段不拆、超限截断加 …
 *   - 空值「—」约定、缺 DA 字号 fail-fast、无域模板 fail-fast
 *   - 字体嵌入通路（embedCjkFont 预子集 + subset:false + 覆盖守卫，v1 实证纪律不变）
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  StandardFonts,
  decodePDFRawStream,
} from "pdf-lib";
import { embedCjkFont, renderPdfReport } from "@/features/data-entry/pdfReportRender";

// —— 测试用模板现造（镜像 build-template-fields.mjs 几何） ——

/** 建域几何常量（与 build 脚本/内核三处同值；内核从 Rect 反推，不隐式依赖）。 */
const LINE_HEIGHT = 1.4;
const DESCENT = 0.3;
/** 域内左右留白（内核同值）：非居中模式文字起画 x = PAD。 */
const PAD = 1;

/** 现造带 AcroForm 域的单页模板。fields: [tag, x, y, width, fontSize, setDA]。
 *  cellH 给定时走 cell 模式（镜像 build-template-fields.mjs）：y = 格底（bottom-up），
 *  Rect = 整格，widget 打 /CellM 标记；否则 y = 首行 baseline。 */
async function fieldedTemplatePdf(
  fields: Array<{
    tag: string;
    x: number;
    y: number;
    width: number;
    fontSize: number;
    setDA?: boolean;
    cellH?: number;
    /** cell 模式对齐：cc = 水平+垂直居中（缺省）；lt = 左对齐+顶对齐（备注/结论格）。 */
    cellAlign?: "cc" | "lt";
    /** 新 build 契约（2026-12-01）：背景标签 baseline（bottom-up）。给定时走
     *  「Rect 钉标签行」几何：rectY = labelY − h/2 + 0.38·fs（表外域专用）。 */
    labelY?: number;
  }>,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const form = doc.getForm();
  for (const f of fields) {
    const rectY =
      f.cellH != null
        ? f.y
        : f.labelY != null
          ? f.labelY - ((DESCENT + LINE_HEIGHT * 2) * f.fontSize) / 2 + 0.38 * f.fontSize
          : f.y - (DESCENT + LINE_HEIGHT) * f.fontSize;
    const rectH = f.cellH ?? (DESCENT + LINE_HEIGHT * 2) * f.fontSize;
    const field = form.createTextField(f.tag);
    field.addToPage(page, {
      x: f.x,
      y: rectY,
      width: f.width,
      height: rectH,
      borderWidth: 0,
      borderColor: undefined,
      backgroundColor: undefined,
    });
    if (f.cellH != null) {
      // cell 模式标记（镜像 build 脚本：/CellM + /CA /CV 对齐标记，缺省=居中）
      const kids = field.acroField.Kids();
      const widget = doc.context.lookupMaybe(kids!.get(0), PDFDict);
      widget?.set(PDFName.of("CellM"), PDFBool.True);
      if (f.cellAlign === "lt") {
        widget?.set(PDFName.of("CA"), PDFBool.False);
        widget?.set(PDFName.of("CV"), PDFBool.False);
      }
    }
    // setDA=false 造「缺 DA 字号」模板（内核必须 fail-fast，禁兜底）：
    // addToPage 会写默认 DA——造真正缺 DA 的域须把域/两级 widget 的 DA 都删掉
    if (f.setDA !== false) {
      field.setFontSize(f.fontSize);
    } else {
      const acro = field.acroField;
      acro.dict.delete(PDFName.of("DA"));
      const kids = acro.Kids();
      if (kids && kids.size() > 0) {
        doc.context.lookupMaybe(kids.get(0), PDFDict)?.delete(PDFName.of("DA"));
      }
    }
  }
  return doc.save();
}

/** 拍平后内容提取：解码文档全部 PDFRawStream，按 `<hex> Tj` 还原文本段。
 *  拍平把外观流以 XObject 挂进页面——文本散在 page contents 与 AP 流两处，
 *  全流扫描不依赖落点。返回所有 Tj 段（每段 = 一行）。 */
function allStreamTextSegments(doc: PDFDocument): string[] {
  const segments: string[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const raw = new TextDecoder("latin1").decode(decodePDFRawStream(obj).decode());
    const re = /<([0-9A-Fa-f]+)>\s*Tj/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const hex = m[1]!;
      segments.push(
        Array.from({ length: hex.length / 2 }, (_, k) =>
          String.fromCharCode(parseInt(hex.slice(k * 2, k * 2 + 2), 16)),
        ).join(""),
      );
    }
  }
  return segments;
}

// —— v2 内核：填域 + 自绘外观 + 拍平 ——

describe("renderPdfReport — 填域拍平（标准 Helvetica，无 fontBytes）", () => {
  it("拍平完整：域数归零、页数不变、值进内容流", async () => {
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "bgbh", x: 400, y: 780, width: 120, fontSize: 10 },
      { tag: "dbz", x: 100, y: 500, width: 60, fontSize: 9 },
    ]);
    const out = await renderPdfReport({
      pdfBytes,
      flat: { bgbh: "B203-2026-001", dbz: "42.5" },
    });
    expect(out).toBeInstanceOf(Uint8Array);
    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getForm().getFields().length).toBe(0);
    expect(reloaded.getPageCount()).toBe(1);
    const segments = allStreamTextSegments(reloaded);
    expect(segments).toContain("B203-2026-001");
    expect(segments).toContain("42.5");
  });

  it("拍平产物无悬空引用：页 /Annots 清除 + AcroForm 摘除（pdf-lib flatten 缺陷对冲）", async () => {
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "bgbh", x: 400, y: 780, width: 120, fontSize: 10 },
      { tag: "dbz", x: 100, y: 500, width: 60, fontSize: 9 },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { bgbh: "X", dbz: "1" } });
    const reloaded = await PDFDocument.load(out);
    for (const page of reloaded.getPages()) {
      expect(page.node.get(PDFName.of("Annots"))).toBeUndefined();
    }
    expect(reloaded.catalog.get(PDFName.of("AcroForm"))).toBeUndefined();
  });

  it("flat 缺失 / 空串 / 纯空白的 tag → 「—」（现行报告预览约定）", async () => {
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "a", x: 72, y: 700, width: 100, fontSize: 10 },
      { tag: "b", x: 72, y: 650, width: 100, fontSize: 10 },
      { tag: "c", x: 72, y: 600, width: 100, fontSize: 10 },
    ]);
    const out = await renderPdfReport({
      pdfBytes,
      flat: { a: "", b: " 　\t ", c: undefined } as unknown as Record<string, string>,
    });
    const segments = allStreamTextSegments(await PDFDocument.load(out));
    // 「—」(U+2014) 经 Helvetica WinAnsi 编码 = 0x97，latin1 解出 \u0097
    expect(segments).toContain("\u0097");
    expect(segments.filter((s) => s === "\u0097")).toHaveLength(3);
  });

  it("长值跨行：超宽值拆成多行 Tj 段，行拼接还原原值（Helvetica 路径走 ASCII 值）", async () => {
    // 26 字母 run ≈134pt：3 run 两空格 ≈405pt @10，width 160（avail 158）
    // → L=1 需 ≈3.9pt < 下限不可行；最少行适配 L=2（≈5.6pt 两行），
    // 行拼接还原原值（两行以下塞不下，≥2 段即跨行成立）
    const run = "abcdefghijklmnopqrstuvwxyz";
    const value = `${run} ${run} ${run}`;
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "wtdw", x: 72, y: 700, width: 160, fontSize: 10 },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { wtdw: value } });
    const segments = allStreamTextSegments(await PDFDocument.load(out));
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.join("")).toBe(value);
  });

  it("ASCII 连续段不拆：DA 字号软断点两行排（不切成 2026-0 / 7-26 中段碎片，整值 @10 统一字号）", async () => {
    // "abc 2026-07-26" ≈70pt：width 60（avail 58）贴 DA 软断点 → "abc 2026- / 07-26"
    // 两行 @10（CellM 格 maxLines 4 容得下，不触发缩字路径）
    const pdfBytes = await fieldedTemplatePdf([
      {
        tag: "syrq",
        x: 72,
        y: 700,
        width: 60,
        fontSize: 10,
        cellH: 62.1,
      },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { syrq: "abc 2026-07-26" } });
    const doc = await PDFDocument.load(out);
    expect(allStreamTextSegments(doc)).toEqual(["abc 2026-", "07-26"]);
    const ops = streamTextOps(doc);
    for (const op of ops) {
      expect(op.size).toBe(10);
    }
  });

  it("窄格长编号最少行适配：单行放不下且低于可读下限 → 缩到两行软断点对齐（YP-2026- / F0101-01），不 4pt 微缩、不中段碎片（2026-11-30 用户截图反馈 + 模板原版参考件确认：窄格=可读字号换行，非缩字）", async () => {
    // "YP-2026-F0101-01" @10pt ≈ 82pt：width 40（avail 38）单行需 ≈4.6pt < 可读下限
    // 5.5 → L=1 不可行；最少行适配取 L=2：软断点（连字符）对齐两行
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "ybbh", x: 72, y: 700, width: 40, fontSize: 10 },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { ybbh: "YP-2026-F0101-01" } });
    const segments = allStreamTextSegments(await PDFDocument.load(out));
    expect(segments).toEqual(["YP-2026-", "F0101-01"]);
  });

  it("表头单行带长值最少行适配：长值缩字排进单行不换行（2026-11-30 用户截图反馈：检测依据第二行压进主要设备行=串行根因，模板原版表头每行=单行格）", async () => {
    // 3 个标准号 ≈262pt @10.5：width 180（avail 178）单行需 ≈7.1pt ≥ 下限 5.5
    // → L=1 可行：整值单行，绝不产生落到下一行域带的第 2 行
    const value = "GB/T 50081-2019, JTG 3420-2020, SL/T 50081-2016";
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "jcyj", x: 72, y: 700, width: 180, fontSize: 10.5 },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { jcyj: value } });
    const segments = allStreamTextSegments(await PDFDocument.load(out));
    expect(segments).toEqual([value]);
  });

  it("日期窄格统一字号：DA 字号放得下就贴 DA 两行排（2026-07-26 → 2026- / 07-26 @10.5，不缩字——2026-11-30 用户反馈：字号要跟书签标题一致，不许有大有小）", async () => {
    // 真模板 105 的 p*_cxrq 即此几何（33.85 宽 × 62.1 高 CellM 格，maxLines 4）
    const pdfBytes = await fieldedTemplatePdf([
      {
        tag: "cxrq",
        x: 72,
        y: 700,
        width: 33.85,
        fontSize: 10.5,
        cellH: 62.1,
      },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { cxrq: "2026-07-26" } });
    const doc = await PDFDocument.load(out);
    expect(allStreamTextSegments(doc)).toEqual(["2026-", "07-26"]);
    const ops = streamTextOps(doc);
    expect(ops.map((o) => o.size)).toEqual([10.5, 10.5]);
  });

  it("短 CJK 值统一字号：DA 字号两行排满不缩字（自然养护 → 两行 @10.5——2026-11-30 用户反馈：统一书签标题字号优先于少行数）", async () => {
    // 真模板 105 的 p*_yhtj 即此几何（34.6 宽 × 62.1 高 CellM 格，maxLines 4）；
    // 4 字 @10.5 = 42pt：avail 32.6 贴 DA 逐字断行 → 3 字 + 1 字两行；
    // 真字体路径（CJK 值）；CID 编码不解码，只断段数与字号
    const pdfBytes = await fieldedTemplatePdf([
      {
        tag: "yhtj",
        x: 72,
        y: 700,
        width: 34.6,
        fontSize: 10.5,
        cellH: 62.1,
      },
    ]);
    const out = await renderPdfReport({
      pdfBytes,
      flat: { yhtj: "自然养护" },
      fontBytes: readFileSync(CJK_TTF),
    });
    const ops = streamTextOps(await PDFDocument.load(out));
    expect(ops).toHaveLength(2);
    for (const op of ops) {
      expect(op.size).toBe(10.5);
    }
  });

  it("超 maxLines 的值：末行截断加「…」，总行数不超域容量", async () => {
    // 100 个 ASCII @10pt = 500pt ≫ 100pt → 远超 2 行容量 → 截断
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "bz", x: 72, y: 700, width: 100, fontSize: 10 },
    ]);
    const out = await renderPdfReport({
      pdfBytes,
      flat: { bz: "a".repeat(100) },
    });
    const segments = allStreamTextSegments(await PDFDocument.load(out));
    expect(segments.length).toBeLessThanOrEqual(2);
    // 「…」经 Helvetica WinAnsi 编码 = 单字节 0x85，latin1 解出 \u0085（非 U+2026 字面）
    expect(segments[segments.length - 1]!.endsWith("\u0085")).toBe(true);
    expect(segments.join("").startsWith("a".repeat(20))).toBe(true);
  });

  it("缺 DA 字号的域 → fail-fast throw（禁兜底：字号是建库契约）", async () => {
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "noda", x: 72, y: 700, width: 100, fontSize: 10, setDA: false },
    ]);
    await expect(renderPdfReport({ pdfBytes, flat: { noda: "X" } })).rejects.toThrow(
      /noda/,
    );
  });

  it("模板无 AcroForm 域 → fail-fast throw（未跑建域脚本的单件模板不许出厂）", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595.28, 841.89]);
    await expect(
      renderPdfReport({ pdfBytes: await doc.save(), flat: {} }),
    ).rejects.toThrow(/域/);
  });
});

// —— CellM 格内居中（任务 12 标定：Word 单元格对齐语义）——
// 根因（T12 探针定量在案）：coords.y 取自占位符文本落点，占位符比典型值宽、
// 在窄格里自己换行 → 基线被顶到格顶（骑格线）；Word 真实语义是水平+垂直居中。
// 建库期对表内域打 widget /CellM + Rect=整格；内核据此居中绘制。

/** 居中几何（内核同款常量）：ink 高 = (ASCENT+DESCENT)·fs + (n−1)·LH·fs。 */
const ASCENT = 0.88;
const CENTER_TOL = 0.15;

/** 提取拍平后全部自绘文本算子：[{x, y, size, text}]——AP 盒内坐标系（Tm 原值）。 */
function streamTextOps(doc: PDFDocument): Array<{
  x: number;
  y: number;
  size: number;
  text: string;
}> {
  const ops: Array<{ x: number; y: number; size: number; text: string }> = [];
  const re =
    /BT 0 0 0 rg \/F1 ([\d.]+) Tf 1 0 0 1 ([\d.]+) ([\d.]+) Tm <([0-9A-Fa-f]+)> Tj ET/g;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const raw = new TextDecoder("latin1").decode(decodePDFRawStream(obj).decode());
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const hex = m[4]!;
      ops.push({
        size: parseFloat(m[1]!),
        x: parseFloat(m[2]!),
        y: parseFloat(m[3]!),
        text: Array.from({ length: hex.length / 2 }, (_, k) =>
          String.fromCharCode(parseInt(hex.slice(k * 2, k * 2 + 2), 16)),
        ).join(""),
      });
    }
  }
  return ops;
}

/** CellM/表外域统一公式（内核同式，2026-12-01 用户反馈撤回底部对齐）：
 *  值块实墨（首行顶 ASCENT·fs → 末行底 INK_DESCENT·fs）在框高内居中；
 *  内核对非表格域统一用同式（h=Rect 高，语义同格），对齐精度由 build 侧
 *  Rect 钉标签行保证（域即 SSOT，内核零猜测）。 */
const INK_DESCENT = 0.12;
function cellCenterFirstBaselineInBox(cellH: number, fs: number, lines: number): number {
  const inkH = (ASCENT + INK_DESCENT) * fs + (lines - 1) * LINE_HEIGHT * fs;
  return (cellH + inkH) / 2 - ASCENT * fs;
}

describe("renderPdfReport — CellM 格内水平居中+垂直居中（2026-12-01 用户反馈）", () => {
  it("单行值：水平居中（x = (格宽−值宽)/2）+ 垂直居中（实墨在格高内居中，骑格线回归红线不探出格顶/格底）", async () => {
    // 105 骨架实测格几何：kyqd0 格 [438.9, 488.06] 45.1×20.7，值 "33.2"
    const cellX = 438.9;
    const cellBottom = 488.06;
    const cellW = 45.1;
    const cellH = 20.7;
    const fs = 10.5;
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "kyqd0", x: cellX, y: cellBottom, width: cellW, fontSize: fs, cellH },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { kyqd0: "33.2" } });
    const ops = streamTextOps(await PDFDocument.load(out));
    expect(ops).toHaveLength(1);
    const helv = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const textW = helv.widthOfTextAtSize("33.2", fs);
    // Tm 是 AP 盒内坐标：x = (格宽−值宽)/2，y = 公式 in-box baseline
    const expectedX = (cellW - textW) / 2;
    expect(Math.abs(ops[0]!.x - expectedX)).toBeLessThan(CENTER_TOL);
    const expectedY = cellCenterFirstBaselineInBox(cellH, fs, 1);
    expect(Math.abs(ops[0]!.y - expectedY)).toBeLessThan(CENTER_TOL);
    // 骑格线回归红线：字形顶（baseline + ascent）不探出格顶、实墨底不探出格底
    expect(ops[0]!.y + ASCENT * fs).toBeLessThanOrEqual(cellH + 0.01);
    expect(ops[0]!.y - INK_DESCENT * fs).toBeGreaterThanOrEqual(-0.01);
  });

  it("多行值块：实墨整体格内居中 + 逐行水平居中", async () => {
    // 3 行高格（62.1）里塞长值：块居中后首末行对称。最少行适配下行数与字号
    // 由内核定（L 取最小可行）——居中公式断言读内核实际 fs（ops[0].size），
    // 规则无关。
    const cellX = 138.4;
    const cellBottom = 467.36;
    const cellW = 92.3;
    const cellH = 62.1;
    const fs = 10.5;
    const value = "abcdefghijklmno pqrstuvwxyz klmnopqrst";
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "gcbw", x: cellX, y: cellBottom, width: cellW, fontSize: fs, cellH },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { gcbw: value } });
    const ops = streamTextOps(await PDFDocument.load(out));
    expect(ops.length).toBeGreaterThan(1);
    expect(ops.map((o) => o.text).join("")).toBe(value);
    const first = ops[0]!;
    const last = ops[ops.length - 1]!;
    const actualFs = first.size;
    // Tm 已是盒内坐标，直接用
    const firstInBox = first.y;
    const lastInBox = last.y;
    // 垂直居中：首行 in-box baseline = 公式值；行间 = LH·fs；实墨不出格
    const expectedFirst = cellCenterFirstBaselineInBox(cellH, actualFs, ops.length);
    expect(Math.abs(firstInBox - expectedFirst)).toBeLessThan(CENTER_TOL);
    expect(
      Math.abs((firstInBox - lastInBox) / (ops.length - 1) - LINE_HEIGHT * actualFs),
    ).toBeLessThan(CENTER_TOL);
    expect(first.y + ASCENT * actualFs).toBeLessThanOrEqual(cellH + 0.01);
    expect(lastInBox - INK_DESCENT * actualFs).toBeGreaterThanOrEqual(-0.01);
  });

  it("左对齐+顶对齐格（备注/结论类）：/CA /CV=False → x 钉 PAD、首行钉格顶（ASCENT 下移）", async () => {
    // 结论/备注格在 Word 里是左上对齐（金标准 calib-105 在案）：值不居中。
    // 值取两个长 run：L=1 需 < 下限不可行 → 最少行适配给 ≥2 行，左上断言成立
    const cellX = 60;
    const cellBottom = 300;
    const cellW = 100; // 窄格：值换 2 行
    const cellH = 41.4; // 2 行容量
    const fs = 10.5;
    const run = "abcdefghijklmnopqrstuvwxyz";
    const value = `${run} ${run}`;
    const pdfBytes = await fieldedTemplatePdf([
      {
        tag: "bz",
        x: cellX,
        y: cellBottom,
        width: cellW,
        fontSize: fs,
        cellH,
        cellAlign: "lt",
      },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { bz: value } });
    const ops = streamTextOps(await PDFDocument.load(out));
    expect(ops.length).toBe(2);
    const actualFs = ops[0]!.size;
    // 左对齐：x = PAD（不居中）
    for (const op of ops) {
      expect(Math.abs(op.x - PAD)).toBeLessThan(0.01);
    }
    // 顶对齐：首行 baseline = h − ASCENT·fs（格顶下移一个 ascent），逐行 −LH·fs
    expect(Math.abs(ops[0]!.y - (cellH - ASCENT * actualFs))).toBeLessThan(CENTER_TOL);
    expect(
      Math.abs(ops[1]!.y - (cellH - ASCENT * actualFs - LINE_HEIGHT * actualFs)),
    ).toBeLessThan(CENTER_TOL);
  });
});

// —— 表外域标签行对齐（2026-12-01 用户反馈二连：页1 值偏高/页2 值偏低）——
// 根因：marker y（coords 来源）与背景标签 baseline 的偏差逐页漂移（105 实测
// p1 标签在 marker 下 3.9pt、p2 在 marker 上 1.8pt）——内核拿矩形盲猜标签行，
// 钉锚/居中任何单一内核规则都不可能同时对两页成立。治本=build 侧建域时实测
// 背景标签 baseline，Rect 钉标签行（rectY = L − h/2 + 0.38·fs），内核统一实墨居中。

describe("renderPdfReport — 表外域标签行对齐（build 钉标签行 + 内核居中）", () => {
  it("新 build 契约 Rect（rectY = L − h/2 + 0.38fs）→ 实墨居中落点 = 标签 baseline（页1 表头 fs9 / 页2 基本信息 fs10.5 统一）", async () => {
    for (const { tag, fs, labelY } of [
      { tag: "wtdw", fs: 9, labelY: 500 },
      { tag: "zcdz", fs: 10.5, labelY: 700 },
    ]) {
      const pdfBytes = await fieldedTemplatePdf([
        { tag, x: 72, y: 0, width: 200, fontSize: fs, labelY },
      ]);
      const out = await renderPdfReport({ pdfBytes, flat: { [tag]: "abc" } });
      const ops = streamTextOps(await PDFDocument.load(out));
      expect(ops).toHaveLength(1);
      const rectY = labelY - ((DESCENT + LINE_HEIGHT * 2) * fs) / 2 + 0.38 * fs;
      const pageBaseline = rectY + ops[0]!.y;
      expect(Math.abs(pageBaseline - labelY)).toBeLessThan(CENTER_TOL);
    }
  });

  it("回归红线：旧 marker 矩形（y=marker 语义）下内核不钉锚——居中落点偏离 marker（钉锚会把值顶到标签上方 3.9pt=2026-12-01 页1 事故）", async () => {
    const fs = 9;
    const markerY = 500;
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "wtdw", x: 72, y: markerY, width: 200, fontSize: fs },
    ]);
    const out = await renderPdfReport({ pdfBytes, flat: { wtdw: "abc" } });
    const ops = streamTextOps(await PDFDocument.load(out));
    expect(ops).toHaveLength(1);
    const rectY = markerY - (DESCENT + LINE_HEIGHT) * fs;
    // 钉锚落点 = rectY + (DESCENT+LH)·fs = markerY；居中落点必须偏离它 >1pt
    const pinnedPageBaseline = rectY + ops[0]!.y;
    expect(Math.abs(pinnedPageBaseline - markerY)).toBeGreaterThan(1);
  });
});

// —— 标题域页面居中（2026-11-30 用户反馈：检测公司名称/报告名称应在页面居中）——
// jgmc/bgmc 建库 Rect 横向定位遗留超页宽（jgmc [301.2,751.2]——起点 301.2 已在
// 页面中心右侧），PAD 起画整体左偏、直接盒内负 x 会被 BBox 裁剪——内核把这两个
// 标题域的 Rect 归一化为整页宽带后按「行宽在页宽内居中」落画。

describe("renderPdfReport — 标题域页面居中（jgmc/bgmc）", () => {
  it("标题域行中心 = 页面中心：Rect 归一化整页宽带（起点 0），x 盒内偏移 = (页宽−行宽)/2", async () => {
    const jgmcRectX = 301.2;
    const bgmcRectX = 299.15;
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "jgmc", x: jgmcRectX, y: 780, width: 450, fontSize: 12 },
      { tag: "bgmc", x: bgmcRectX, y: 740, width: 450, fontSize: 16 },
    ]);
    const jgmc = "Test Construction Co.";
    const bgmc = "Concrete Compressive Test Report";
    const out = await renderPdfReport({ pdfBytes, flat: { jgmc, bgmc } });
    const doc = await PDFDocument.load(out);
    const ops = streamTextOps(doc);
    expect(ops).toHaveLength(2);
    const helv = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const pageW = 595.28;
    // 表头域走 wrapFit 二分（fs 回 DA−ε 非 DA 原值）——字号用容差取行
    const jgmcOp = ops.find((o) => Math.abs(o.size - 12) < 0.01);
    const bgmcOp = ops.find((o) => Math.abs(o.size - 16) < 0.01);
    expect(jgmcOp).toBeDefined();
    expect(bgmcOp).toBeDefined();
    const jgmcExpectedX = (pageW - helv.widthOfTextAtSize(jgmc, 12)) / 2;
    expect(Math.abs(jgmcOp!.x - jgmcExpectedX)).toBeLessThan(0.15);
    const bgmcExpectedX = (pageW - helv.widthOfTextAtSize(bgmc, 16)) / 2;
    expect(Math.abs(bgmcOp!.x - bgmcExpectedX)).toBeLessThan(0.15);
  });
});

// —— fontBytes 通路（embedCjkFont：预子集字体 + subset:false 全量嵌入）——
// 嵌入路线是实证裁决：pdf-lib subset:true 对 CJK 大字体有 GID 重映射缺陷（渲染空
// 字形），**禁翻回 subset:true**。本段用 katex 依赖自带的 ASCII TTF 验证通路存在；
// katex 缺装时 skip（禁假红），本通路测试与功能 ID 解耦。

const KATEX_TTF = resolve(
  __dirname,
  "../../../node_modules/katex/dist/fonts/KaTeX_Main-Regular.ttf",
);
const hasFontFixture = existsSync(KATEX_TTF);

describe.skipIf(!hasFontFixture)("renderPdfReport — fontBytes 嵌入通路", () => {
  it("传 fontBytes → 嵌入字体（FontDescriptor 带 FontFile2），拍平照常完成", async () => {
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "dbz", x: 100, y: 500, width: 60, fontSize: 9 },
    ]);
    const fontBytes = readFileSync(KATEX_TTF);
    const out = await renderPdfReport({ pdfBytes, flat: { dbz: "42.5" }, fontBytes });
    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getForm().getFields().length).toBe(0);
    // 嵌入字体挂在 AP 外观流的 Resources（flatten 后 AP XObject 进页面），
    // 不在页 Resources——全间接对象扫 FontFile2
    expect(docHasEmbeddedFont(reloaded)).toBe(true);
  });

  it("传 fontBytes 但值含 charset 外生僻字（𠮷）→ 覆盖守卫 throw（禁兜底）", async () => {
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "gzmc", x: 100, y: 500, width: 120, fontSize: 9 },
    ]);
    await expect(
      renderPdfReport({
        pdfBytes,
        flat: { gzmc: "吉𠮷 C30" },
        fontBytes: readFileSync(KATEX_TTF),
      }),
    ).rejects.toThrow(/𠮷/);
  });
});

/** 全间接对象扫嵌入字体：任一 FontDescriptor 挂 FontFile2 = fontkit 嵌入通路。
 *  （v2 内核的字体在 AP 外观流 Resources——flatten 后不进页 Resources，页级扫不到。） */
function docHasEmbeddedFont(doc: PDFDocument): boolean {
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    const descriptor = obj.lookupMaybe(PDFName.of("FontDescriptor"), PDFDict);
    if (descriptor?.lookup(PDFName.of("FontFile2"))) return true;
  }
  return false;
}

/** 页资源里是否存在嵌入字体（FontDescriptor → FontFile2 = fontkit 嵌入通路）。
 *  pdf-lib 对自定义 TTF 走 Type0 复合字体：FontDescriptor 挂在 DescendantFonts[0] 下。 */
function pageHasEmbeddedFont(doc: PDFDocument, pageIndex: number): boolean {
  const page = doc.getPage(pageIndex);
  const res = page.node.Resources();
  if (!res) return false;
  const fonts = res.lookupMaybe(PDFName.of("Font"), PDFDict);
  if (!fonts) return false;
  let embedded = false;
  const hasFile2 = (dict: PDFDict): boolean =>
    dict
      .lookupMaybe(PDFName.of("FontDescriptor"), PDFDict)
      ?.lookup(PDFName.of("FontFile2")) != undefined;
  fonts.entries().forEach(([, value]) => {
    const font = fonts.context.lookupMaybe(value, PDFDict);
    if (!font) return;
    if (hasFile2(font)) {
      embedded = true;
      return;
    }
    const descendants = font.lookupMaybe(PDFName.of("DescendantFonts"), PDFArray);
    if (!descendants) return;
    for (let i = 0; i < descendants.size(); i++) {
      const child = descendants.lookupMaybe(i, PDFDict);
      if (child && hasFile2(child)) embedded = true;
    }
  });
  return embedded;
}

// —— 真中文字体嵌入（OFL Noto Serif SC，建库期预子集 + subset:false 全量嵌入 + 覆盖守卫）——
// 字体真源：src/assets/fonts/NotoSerifSC-Regular.ttf（fontTools 预子集产物，
// 由 scripts/subset-report-font.py 产出，OFL-1.1 许可允许再分发，见同目录 README）。
// 嵌入路线实证（105 探针）：pdf-lib subset:true 的 FontFile2 只有子集字形但内容流
// CID 引用越界 GID → 大面积空字形（文本层仍对，结构断言测不出）→ 禁翻回。

const CJK_TTF = resolve(__dirname, "../../../src/assets/fonts/NotoSerifSC-Regular.ttf");

describe("embedCjkFont — 真中文字体嵌入（覆盖守卫）", () => {
  const fontBytes = () => readFileSync(CJK_TTF);

  it("registerFontkit + subset:false 嵌入，返回可用 PDFFont；texts 含缺字 → throw", async () => {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([595.28, 841.89]);
    const font = await embedCjkFont(pdfDoc, fontBytes(), ["混凝土 C30"]);
    expect(font.name).toBeTruthy();
    pdfDoc.getPages()[0]?.drawText("混凝土 C30", { x: 72, y: 700, size: 10, font });
    const out = await pdfDoc.save();
    const reloaded = await PDFDocument.load(out);
    expect(pageHasEmbeddedFont(reloaded, 0)).toBe(true);
    const doc2 = await PDFDocument.create();
    doc2.addPage([595.28, 841.89]);
    await expect(embedCjkFont(doc2, fontBytes(), ["𠮷野家"])).rejects.toThrow(/𠮷/);
  });

  it("覆盖守卫不误伤：全角/单位/省略/破折/罗马数字全在 charset 内 → 正常产出", async () => {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([595.28, 841.89]);
    const font = await embedCjkFont(pdfDoc, fontBytes(), [
      "常温 23℃，强度 33.2MPa，面积 150×150㎡，省略…破折—Ⅰ Ⅱ",
    ]);
    expect(font.name).toBeTruthy();
  });

  it("v2 内核 + 真字体：中文值跨行成段（CID 十六进制段数 > 1），拍平后域归零", async () => {
    const value = "混凝土抗压强度检测报告超长工程名称跨行探针用例值";
    const pdfBytes = await fieldedTemplatePdf([
      { tag: "gcmc", x: 72, y: 700, width: 100, fontSize: 10 },
    ]);
    const out = await renderPdfReport({
      pdfBytes,
      flat: { gcmc: value },
      fontBytes: fontBytes(),
    });
    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getForm().getFields().length).toBe(0);
    // Type0 字体的 Tj 操作数是 CID hex——latin1 不可读，但多行 = 多个独立 Tj 段；
    // 段数 > 1 即跨行成立（段内容解码属 ToUnicode 面，v1 探针已目检真字形）
    expect(allStreamTextSegments(reloaded).length).toBeGreaterThan(1);
    // 成品 ≈ 字体资产体积（subset:false 全量嵌入预子集；+500KB 容差防膨胀回归）
    expect(out.byteLength).toBeLessThan(fontBytes().byteLength + 500 * 1024);
  });
});
