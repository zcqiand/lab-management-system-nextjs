import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * M03.F09.I03 支撑件：105 混凝土抗压强度检测报告 Word 导出管线的坐标清单产物校验。
 *
 * 产物由 `node scripts/export-template-pdf.mjs <basename>` 生成：
 *   - src/data/templates/<basename>.pdf         （删占位符后的空白背景 PDF）
 *   - src/data/templates/<basename>.coords.json （占位符坐标清单，PDF origin 左下惯例）
 *
 * 真实 tag 名已先解压 docx 核实（document.xml 全文提取，89 个 `{tag}`，无 loop 标记），
 * 表头字段 `wtdw`（委托单位）/ `bgbh`（报告编号）写死于此断言。
 */

const basename = "105_混凝土抗压强度检测报告";
const templatesDir = path.resolve(process.cwd(), "src/data/templates");
const coordsPath = path.join(templatesDir, `${basename}.coords.json`);
const pdfPath = path.join(templatesDir, `${basename}.pdf`);

interface CoordsEntry {
  page: number;
  x: number;
  y: number;
  width: number;
  fontSize: number;
}

interface CoordsFile {
  _meta: Record<string, unknown>;
  [tag: string]: CoordsEntry | Record<string, unknown>;
}

const NUMERIC_FIELDS = ["page", "x", "y", "width", "fontSize"] as const;

describe("105 模板导出产物（coords.json + pdf）", () => {
  it("coords.json 存在且可解析", () => {
    expect(existsSync(coordsPath)).toBe(true);
    expect(() => readFileSync(coordsPath, "utf-8")).not.toThrow();
  });

  it("pdf 存在且非空", () => {
    expect(existsSync(pdfPath)).toBe(true);
    const buf = readFileSync(pdfPath);
    expect(buf.length).toBeGreaterThan(0);
    // PDF 魔数
    expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  it("含 _meta 首键说明单位与 origin", () => {
    const doc = JSON.parse(readFileSync(coordsPath, "utf-8")) as CoordsFile;
    expect(doc._meta).toBeDefined();
    expect(typeof doc._meta).toBe("object");
    expect(JSON.stringify(doc._meta)).toContain("pt");
    expect(JSON.stringify(doc._meta)).toContain("bottom-left");
  });

  it("每个 entry 含 page/x/y/width/fontSize 数值字段", () => {
    const doc = JSON.parse(readFileSync(coordsPath, "utf-8")) as CoordsFile;
    const entries = Object.entries(doc).filter(([key]) => key !== "_meta");
    expect(entries.length).toBeGreaterThan(0);

    for (const [tag, entry] of entries) {
      for (const field of NUMERIC_FIELDS) {
        const value = (entry as CoordsEntry)[field];
        expect(
          typeof value === "number" && Number.isFinite(value),
          `${tag}.${field} 应为有限数值，实际 ${String(value)}`,
        ).toBe(true);
      }
      expect(entry.page, `${tag}.page 应 >= 1`).toBeGreaterThanOrEqual(1);
    }
  });

  it("已知表头占位符在列（wtdw / bgbh）", () => {
    const doc = JSON.parse(readFileSync(coordsPath, "utf-8")) as CoordsFile;
    expect(doc.wtdw).toBeDefined();
    expect(doc.bgbh).toBeDefined();
  });
});
