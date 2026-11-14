// IP-0554 并入 IP-0006 guard（批H 人裁②：氧化镁双码归一，2026-11-14）。
// 合并语义：IP-0554 与 IP-0006 同名同参（氧化镁，unit %）——凡 IP-0554 行改指
// IP-0006，撞复合 PK 则 IP-0006 留、IP-0554 行删除（OBJ-SP01-P1 的
// qualification_level 由 QUALIFIED 归 RESTRICTED，人裁已定「合为 IP-0006」）。
// 本测试封两件事：1) 全产品面（种子 5 + vendor 4 + generated 4 + 模板 3）
// 禁再出现 IP-0554 字面量；2) 正向锚（主档归一 / GB175 绑定迁移 / 撞键删除）。
// 镜像真源方向（B1 Phase1 改）：shared/seeds 唯一源（管线直写）；src/seeds 与
// vendor/generated 旧镜像面随 B1 Phase4 退役后从本测试面摘除。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

const snapshotParams = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_parameters.json"),
    "utf8",
  ),
) as Row[];
const snapshotObjectParams = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_object_parameters.json"),
    "utf8",
  ),
) as Row[];

const GUARDED_FILES = [
  "../lab-management-system-shared/seeds/inspection_parameters.json",
  "../lab-management-system-shared/seeds/inspection_standard_parameters.json",
  "../lab-management-system-shared/seeds/inspection_object_parameters.json",
  "../lab-management-system-shared/seeds/inspection_report_name_parameters.json",
  "../lab-management-system-shared/seeds/sample_receipts.json",
  "vendor/msw/src/seeds/inspection-parameter.json",
  "vendor/msw/src/seeds/inspection-object-parameter.json",
  "vendor/msw/src/seeds/inspection-standard-parameter.json",
  "vendor/msw/src/seeds/inspection-report-name-parameter.json",
  "src/data/generated/inspection-parameter.json",
  "src/data/generated/inspection-object-parameter.json",
  "src/data/generated/inspection-standard-parameter.json",
  "src/data/generated/inspection-report-name-parameter.json",
  "src/data/templates/101_水泥检测报告.inject.json",
  "vendor/msw/src/templates/101_水泥检测报告.inject.json",
  "src/data/templates/manifests.ts",
];

type Row = Record<string, unknown>;

describe("IP-0554 merge into IP-0006", () => {
  it("no IP-0554 literal anywhere in guarded files", () => {
    const offenders: string[] = [];
    for (const rel of GUARDED_FILES) {
      const text = readFileSync(here(rel), "utf8");
      if (text.includes("IP-0554")) offenders.push(rel);
      if (text.includes("ip-0554")) offenders.push(`${rel} (lowercase)`);
    }
    expect(offenders).toEqual([]);
  });

  it("master archive normalized: IP-0006 exists, IP-0554 row gone", () => {
    const rows = snapshotParams as Row[];
    expect(rows.some((r) => r.code === "IP-0006")).toBe(true);
    expect(rows.some((r) => r.code === "IP-0554")).toBe(false);
  });

  it("GB175 binding migrated: standard_parameters has (GB 175-2023, IP-0006)", () => {
    const parsed = JSON.parse(
      readFileSync(
        here("../lab-management-system-shared/seeds/inspection_standard_parameters.json"),
        "utf8",
      ),
    ) as Row[];
    expect(
      parsed.some(
        (r) =>
          r.inspection_standard_code === "GB 175-2023" &&
          r.inspection_parameter_code === "IP-0006",
      ),
    ).toBe(true);
  });

  it("collision deleted: object_parameters keeps (OBJ-SP01-P1, IP-0006), IP-0554 row gone", () => {
    const rows = snapshotObjectParams as Row[];
    expect(
      rows.some(
        (r) =>
          r.inspection_object_code === "OBJ-SP01-P1" &&
          r.inspection_parameter_code === "IP-0006",
      ),
    ).toBe(true);
    expect(rows.some((r) => r.inspection_parameter_code === "IP-0554")).toBe(false);
  });

  // 批H ②：JC/T 600-2010 氧化镁补绑 IP-0006（三镜像：shared 唯一源 + vendor + generated）
  it("JCT600 MgO binding added: (JC/T 600-2010, IP-0006) present in all three mirrors", () => {
    const mirrors: Array<[string, "snake" | "camel"]> = [
      [
        "../lab-management-system-shared/seeds/inspection_standard_parameters.json",
        "snake",
      ],
      ["vendor/msw/src/seeds/inspection-standard-parameter.json", "camel"],
      ["src/data/generated/inspection-standard-parameter.json", "camel"],
    ];
    for (const [rel, shape] of mirrors) {
      const parsed = JSON.parse(readFileSync(here(rel), "utf8")) as Row[];
      const stdKey =
        shape === "snake" ? "inspection_standard_code" : "inspectionStandardCode";
      const paramKey =
        shape === "snake" ? "inspection_parameter_code" : "inspectionParameterCode";
      expect(
        parsed.some((r) => r[stdKey] === "JC/T 600-2010" && r[paramKey] === "IP-0006"),
        `missing (JC/T 600-2010, IP-0006) in ${rel}`,
      ).toBe(true);
    }
  });
});
