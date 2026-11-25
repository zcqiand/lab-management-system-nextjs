// 批 P1-A（产线优化批 1）：护栏计数快照化。两条用例——
// ① 纯函数合成行计数（by_standard 键排序钉死，保证 JSON.stringify 键序确定）；
// ② 提交的快照 == buildSeedCounts(现行 seeds)：种子改了不重生成快照即红——
//    陈旧检测是本设计核心（spec Review Focus 1），不是缺陷。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildSeedCounts } from "@/lib/standard-gen/seed-counts";
import type { SeedCounts } from "@/lib/standard-gen/seed-counts";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);
type Row = Record<string, unknown>;
const readSeed = (name: string): Row[] =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${name}`), "utf8"),
  ) as Row[];

describe("buildSeedCounts", () => {
  it("合成行计数 + by_standard 键排序", () => {
    const out = buildSeedCounts({
      parameters: [{ code: "IP-0001" }, { code: "IP-0002" }],
      objectParameters: [{ a: 1 }],
      standardParameters: [],
      technicalRequirements: [
        { judgment_standard_code: "GB/T 176-2025" },
        { judgment_standard_code: "GB 1499.2-2024" },
        { judgment_standard_code: "GB/T 176-2025" },
      ],
      calculationMethods: [{ testing_standard_code: "GB/T 176-2025" }],
    });
    expect(out).toEqual({
      parameters: { total: 2 },
      object_parameters: { total: 1 },
      standard_parameters: { total: 0 },
      technical_requirements: {
        total: 3,
        by_standard: { "GB 1499.2-2024": 1, "GB/T 176-2025": 2 },
      },
      calculation_methods: {
        total: 1,
        by_standard: { "GB/T 176-2025": 1 },
      },
    });
  });

  it("提交的快照 == buildSeedCounts(现行 seeds)——种子变了不重生成快照即红", () => {
    const snap = JSON.parse(
      readFileSync(resolve(HERE, "seed-counts.snapshot.json"), "utf8"),
    ) as SeedCounts;
    expect(snap).toEqual(
      buildSeedCounts({
        parameters: readSeed("inspection_parameters.json"),
        objectParameters: readSeed("inspection_object_parameters.json"),
        standardParameters: readSeed("inspection_standard_parameters.json"),
        technicalRequirements: readSeed("inspection_technical_requirements.json"),
        calculationMethods: readSeed("inspection_calculation_methods.json"),
      }),
    );
  });
});
