import {
  readFileSync,
  writeFileSync,
  existsSync,
  unlinkSync,
  readdirSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect } from "vitest";
import { fnTest } from "../../fn";
// 任务 11（v2 AcroForm 翻案批）产物：gen-template-index.mjs 的单件模板索引导出。
import { PDF_TEMPLATES } from "@/data/templates/manifests";

/**
 * M03.F09.I03 任务 11：模板产物静态服务链路（v2 AcroForm 单件模板）。
 *
 * PDF 渲染路径（105 试点）浏览器运行时只取一件资产：
 *   fetch('/templates/<basename>.pdf') —— 单件模板（版式 + AcroForm 域一体）
 * coords.json 已退出分发面（建库期中间件，真源仍留 src/data/templates 供
 * build-template-fields.mjs 建域）。真源 src/data/templates/，由
 * scripts/gen-template-index.mjs 同步拷贝到 public/templates/（单向拷贝 +
 * 陈旧副本清理），并索引进 manifests.ts 的 PDF_TEMPLATES。
 */

const BASENAME = "105_混凝土抗压强度检测报告";
const SRC_DIR = path.resolve(process.cwd(), "src/data/templates");
const PUBLIC_DIR = path.resolve(process.cwd(), "public/templates");
const GENERATOR = path.resolve(process.cwd(), "scripts", "gen-template-index.mjs");

describe("模板产物静态服务链路（105 PDF 试点，v2 单件模板）", () => {
  fnTest(["M03.F09.I03"], "105 的单件模板 pdf 已同步到 public/templates 且非空", () => {
    const publicPath = path.join(PUBLIC_DIR, `${BASENAME}.pdf`);
    expect(existsSync(publicPath), "public/templates/<105>.pdf 应存在").toBe(true);
    const buf = readFileSync(publicPath);
    expect(buf.length, "pdf 应非空").toBeGreaterThan(0);
    expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  fnTest(
    ["M03.F09.I03"],
    "coords.json 已退出分发面：public/templates 不再持有 coords 副本",
    () => {
      const staleCoords = readdirSync(PUBLIC_DIR).filter((f) =>
        f.endsWith(".coords.json"),
      );
      expect(
        staleCoords,
        "coords.json 不再分发（建库期中间件，运行时域即 SSOT）",
      ).toEqual([]);
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "public 副本与 src/data/templates 真源字节一致（同步未漂移）",
    () => {
      const fname = `${BASENAME}.pdf`;
      const src = readFileSync(path.join(SRC_DIR, fname));
      const pub = readFileSync(path.join(PUBLIC_DIR, fname));
      expect(pub.equals(src), "pdf public 副本应与真源字节一致").toBe(true);
    },
  );

  fnTest(["M03.F09.I03"], "PDF_TEMPLATES 索引含 105 basename", () => {
    expect(PDF_TEMPLATES).toBeDefined();
    expect(PDF_TEMPLATES).toContain(BASENAME);
  });

  fnTest(
    ["M03.F09.I03"],
    "生成器清理 public/templates 下已无 src 真源的陈旧 pdf 副本",
    () => {
      // 构造「src 缺、public 有」的陈旧场景（探针名带 __stale 前缀，不撞真实产物）
      const stale = path.join(PUBLIC_DIR, "__stale_reachability_probe.pdf");
      if (existsSync(stale)) unlinkSync(stale); // 前次红跑残留先清，保证场景成立
      writeFileSync(stale, "%PDF-stale");
      expect(existsSync(stale)).toBe(true);
      // 真跑生成器（同 `node scripts/gen-template-index.mjs`），断言陈旧副本被清
      try {
        execFileSync("node", [GENERATOR], { stdio: "pipe" });
        expect(existsSync(stale), "陈旧 pdf 应被生成器清理").toBe(false);
      } finally {
        // 兜底：断言失败/实现未到位时自清探针，不污染 public/templates
        if (existsSync(stale)) unlinkSync(stale);
      }
    },
  );
});
