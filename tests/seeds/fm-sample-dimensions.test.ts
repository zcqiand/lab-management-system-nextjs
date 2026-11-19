// 批60③ FM 样品维度修正（挂账 60③，2026-11-19 人批队列）：7 个粉煤灰试样
// （SAMPLE-FM-0141~0147，委托 RN-107-2 判定依据 GB/T 1596-2017）model/grade/
// specification 三维原为空/「标准试样」→ EntryModal 技术要求维度过滤
// （DataEntryPage.tsx:555-565：r.grade/spec/model 非空即须与样品一致）reqOptions
// 空——1596 tech-req 29 行挂不上，录入即验收层3 端到端不可达。
// 修正：三维对齐字典四码表（批57 已供货 P7 三维）+ 1596 tech-req 实际组合面
// （表1 拌制用 spec × F/C × Ⅰ/Ⅱ/Ⅲ级 + 表2 混合材用 spec grade 空通配）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

type Row = Record<string, unknown>;

const readSeed = (name: string) =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${name}`), "utf8"),
  ) as Row[];

const samples = readSeed("samples.json");
const techReqs = readSeed("inspection_technical_requirements.json");

// 7 样品三维钉（表1 全矩阵 6 样品 + 表2 混合材用 1 样品；表2 grade 空=通配）
const EXPECTED: Record<string, [string, string, string]> = {
  // [model, grade, specification]
  "SAMPLE-FM-0141": ["F类", "Ⅰ级", "拌制砂浆和混凝土用"],
  "SAMPLE-FM-0142": ["F类", "Ⅱ级", "拌制砂浆和混凝土用"],
  "SAMPLE-FM-0143": ["F类", "Ⅲ级", "拌制砂浆和混凝土用"],
  "SAMPLE-FM-0144": ["C类", "Ⅰ级", "拌制砂浆和混凝土用"],
  "SAMPLE-FM-0145": ["C类", "Ⅱ级", "拌制砂浆和混凝土用"],
  "SAMPLE-FM-0146": ["C类", "Ⅲ级", "拌制砂浆和混凝土用"],
  "SAMPLE-FM-0147": ["F类", "", "水泥活性混合材料用"],
};

describe("FM 粉煤灰样品三维（批60③，EntryModal 维度过滤可达）", () => {
  it("7 样品三维非「标准试样」且逐样品钉值", () => {
    const byId = new Map(samples.map((s) => [s.id as string, s]));
    for (const [id, [model, grade, spec]] of Object.entries(EXPECTED)) {
      const s = byId.get(id);
      expect(s, `${id} 缺失`).toBeDefined();
      expect(s!.model, `${id} model`).toBe(model);
      expect(s!.grade, `${id} grade`).toBe(grade);
      expect(s!.specification, `${id} spec`).toBe(spec);
      expect(s!.specification, `${id} 不再是「标准试样」`).not.toBe("标准试样");
    }
  });

  it("逐样品可挂上 ≥1 条 1596 tech-req（EntryModal 过滤口径复算）", () => {
    for (const [id, [model, grade, spec]] of Object.entries(EXPECTED)) {
      // DataEntryPage.tsx:555-565 同款口径：行维度非空即须与样品一致（空=通配）
      // （种子 snake_case：judgment_standard_code；spec 键在种子面即 spec）
      const hits = techReqs.filter(
        (r) =>
          r.judgment_standard_code === "GB/T 1596-2017" &&
          (!r.model || r.model === model) &&
          (!r.grade || r.grade === grade) &&
          (!r.spec || r.spec === spec),
      );
      expect(
        hits.length,
        `${id}（${model}/${grade}/${spec}）1596 可挂技术要求数`,
      ).toBeGreaterThan(0);
    }
  });
});
