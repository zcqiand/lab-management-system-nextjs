import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument, PDFDict, PDFName } from "pdf-lib";

/**
 * M03.F09.I03 支撑件（v2 AcroForm 翻案批，任务 9）：
 * 105 单件模板 PDF 的 AcroForm 建域校验。
 *
 * 产物由 `node scripts/build-template-fields.mjs <basename>` 生成：
 *   src/data/templates/<basename>.pdf 单件（版式 + 域一体，coords.json 是建库期中间件）
 *
 * 断言面（设计 v2 探针纪律）：
 *   - 域数 = coords 数（89），域 name = tag
 *   - widget 无 MK /BG /BC（默认白底黑框会盖背景表格线，探针实测事故）
 */

const basename = "105_混凝土抗压强度检测报告";
const templatesDir = path.resolve(process.cwd(), "src/data/templates");
const coordsPath = path.join(templatesDir, `${basename}.coords.json`);
const pdfPath = path.join(templatesDir, `${basename}.pdf`);

describe("105 单件模板 AcroForm 建域产物", () => {
  it("单件模板存在且可被 pdf-lib 解析出域", async () => {
    expect(existsSync(pdfPath)).toBe(true);
    const doc = await PDFDocument.load(readFileSync(pdfPath));
    const fields = doc.getForm().getFields();
    expect(fields.length).toBeGreaterThan(0);
  });

  it("域数 = coords 数（89），域 name 与 tag 全等", async () => {
    const coords = JSON.parse(readFileSync(coordsPath, "utf-8")) as Record<
      string,
      unknown
    >;
    const tags = Object.keys(coords).filter((k) => k !== "_meta");

    const doc = await PDFDocument.load(readFileSync(pdfPath));
    const fields = doc.getForm().getFields();
    expect(fields.length).toBe(tags.length);

    const fieldNames = new Set(fields.map((f) => f.getName()));
    for (const tag of tags) {
      expect(fieldNames.has(tag), `域缺失：${tag}`).toBe(true);
    }
  });

  it("widget 无 MK /BG /BC（默认白底黑框禁带）", async () => {
    const doc = await PDFDocument.load(readFileSync(pdfPath));
    const form = doc.getForm();
    for (const field of form.getFields()) {
      const acro = field.acroField;
      const kids = acro.Kids();
      const kidCount = kids?.size() ?? 0;
      const widgets =
        kidCount > 0 && kids
          ? Array.from({ length: kidCount }, (_, i) =>
              doc.context.lookupMaybe(kids.get(i), PDFDict),
            )
          : [acro.dict];
      for (const widget of widgets) {
        if (!widget) continue;
        const mk = widget.lookupMaybe(PDFName.of("MK"), PDFDict);
        if (mk) {
          expect(
            mk.get(PDFName.of("BG")),
            `${field.getName()} MK.BG 应删除`,
          ).toBeUndefined();
          expect(
            mk.get(PDFName.of("BC")),
            `${field.getName()} MK.BC 应删除`,
          ).toBeUndefined();
        }
      }
    }
  });
});
