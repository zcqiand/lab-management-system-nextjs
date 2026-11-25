// 水泥组三部标准导面批护栏（2026-11-16）。
// T1：封两新字典码的形状与唯一性——IP-0596 水溶性铬（Ⅵ）/ IP-0597 白度，
//     外加字典总数 636 钉死（594 + 2 cement + 23 rebar + 16 ce5 + 1 ce6）。先红后绿：shared 字典 append 之前必红。
// T3：终态护栏——①76 新行逐值关键面（真源 _work/surface/cement-terminal-values.md
//     基准 + Task 2 candidates，fixture 钉死）②175 在库搭车面终态（人看闸裁决
//     2026-11-16：氯离子 model 改空+品种注记；5 行 clause/page 补挂；D5 裁值
//     42.5 3d 抗折 minValue 补实 4.0）③8 键唯一（批内唯一+与全库零撞）
//     ④绑定面零触碰+其余在库行抽锚深等零漂移。落库前本文件对旧形状必红。
// 行形状逐键对齐批 200 行（IP-0590~0595）：code/name/raw_name/canonical_name/
// method_text/aliases/unit/source_type/sort_order/created_at/updated_at。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { SeedCounts } from "@/lib/standard-gen/seed-counts";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

// 批 P1-A：全局盘点钉改读快照（种子变了不重生成快照即红，自洽测试在
// seed-counts-snapshot.test.ts）。
const snapshot = JSON.parse(
  readFileSync(resolve(HERE, "seed-counts.snapshot.json"), "utf8"),
) as SeedCounts;

type Row = Record<string, unknown>;

const sharedSeeds = (file: string) =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${file}`), "utf8"),
  ) as Row[];

const params = sharedSeeds("inspection_parameters.json");
const techReqs = sharedSeeds("inspection_technical_requirements.json") as Array<
  Record<string, unknown>
>;
const bindings = sharedSeeds("inspection_standard_parameters.json") as Array<
  Record<string, unknown>
>;
const objParams = sharedSeeds("inspection_object_parameters.json") as Array<
  Record<string, unknown>
>;

describe("cement surface import T1: new dictionary codes", () => {
  it("IP-0596 水溶性铬（Ⅵ） present with unit mg/kg", () => {
    const row = params.find((r) => r.code === "IP-0596");
    expect(row, "IP-0596 missing from dictionary").toBeDefined();
    expect(row!.name).toBe("水溶性铬（Ⅵ）");
    expect(row!.unit).toBe("mg/kg");
  });

  it("IP-0597 白度 present with unit null (dimensionless, existing null-unit shape)", () => {
    const row = params.find((r) => r.code === "IP-0597");
    expect(row, "IP-0597 missing from dictionary").toBeDefined();
    expect(row!.name).toBe("白度");
    expect(row!.unit).toBeNull();
  });

  it("dictionary total pinned at 647 (594 + 2 cement + 23 rebar + 16 ce5 + 1 ce6 + 1 batch54 surface-import codes + 1 批R13 + 8 批R14 wp 立码 − 29 批F3 撤码 + 1 批R15)", () => {
    // 2026-11-20 批R13：IP-0639 干燥收缩值 mm/m（GB/T 11968-2020 6.4，人批立码）→ 637→638
    // 2026-11-21 批R14：IP-0640~0647 wp 域 8 参（GB/T 18242-2025，人批立码）→ 638→646
    // 2026-11-21 批F2：+29（646→675）；批F3 同日翻案撤码 → 675→646（中间量改卡字段键，非检测参数）
    // 2026-11-25 批R15：IP-0677 反复弯曲次数 次（GB 13788-2024 表2，人批立码；初立 IP-0648 撞批F3 退役段改号）→ 646→647
    // 2026-11-25 MgO 三参数三卡批：IP-0678/0679 三法立码 + IP-0006 改名带方法名（人批）→ 647→649
    expect(params.length).toBe(snapshot.parameters.total);
  });

  it("IP-0596/IP-0597 codes appear exactly once; all codes unique", () => {
    for (const code of ["IP-0596", "IP-0597"]) {
      const hits = params.filter((r) => r.code === code);
      expect(hits.length, `${code} must appear exactly once`).toBe(1);
    }
    const allCodes = params.map((r) => r.code as string);
    expect(new Set(allCodes).size).toBe(allCodes.length);
  });

  it("new rows key-aligned to batch-200 row shape (IP-0595 key set)", () => {
    const anchor = params.find((r) => r.code === "IP-0595")!;
    const anchorKeys = Object.keys(anchor).sort();
    for (const code of ["IP-0596", "IP-0597"]) {
      const row = params.find((r) => r.code === code);
      expect(row, `${code} row missing`).toBeDefined();
      expect(Object.keys(row!).sort(), `${code} key shape`).toEqual(anchorKeys);
    }
  });
});

// ---- T3 终态 ----

// 76 新行 fixture（[std, param, model, grade, sieve, comparison, min, max,
// target, expression, unit, value_type, clause, page]）——由 Task 2 patched
// candidates 逐行生成后钉死，对照 cement-terminal-values.md 基准表。
type NewRowTuple = [
  string, // std
  string, // param
  string, // model
  string, // grade
  string, // sieve
  string, // comparison
  number | null, // min
  number | null, // max
  string, // target_value
  string, // expression
  string, // unit
  string, // value_type
  string, // clause
  number, // source_page
];
const EXPECTED_NEW_ROWS: NewRowTuple[] = [
  [
    "GB 175-2023",
    "IP-0385",
    "P·I",
    "",
    "",
    "≤",
    null,
    0.75,
    "",
    "≤0.75",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0385",
    "P·II",
    "",
    "",
    "≤",
    null,
    1.5,
    "",
    "≤1.50",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0218",
    "P·I",
    "",
    "",
    "≤",
    null,
    3,
    "",
    "≤3.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0218",
    "P·II",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0218",
    "P·O",
    "",
    "",
    "≤",
    null,
    5,
    "",
    "≤5.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·I",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·II",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·O",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·F",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·P",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·C",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·S·A",
    "",
    "",
    "≤",
    null,
    4,
    "",
    "≤4.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0008",
    "P·S·B",
    "",
    "",
    "≤",
    null,
    4,
    "",
    "≤4.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·I",
    "",
    "",
    "≤",
    null,
    5,
    "",
    "≤5.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·II",
    "",
    "",
    "≤",
    null,
    5,
    "",
    "≤5.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·O",
    "",
    "",
    "≤",
    null,
    5,
    "",
    "≤5.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·S·A",
    "",
    "",
    "≤",
    null,
    6,
    "",
    "≤6.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·S·B",
    "",
    "",
    "≤",
    null,
    6,
    "",
    "≤6.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·F",
    "",
    "",
    "≤",
    null,
    6,
    "",
    "≤6.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·P",
    "",
    "",
    "≤",
    null,
    6,
    "",
    "≤6.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0006",
    "P·C",
    "",
    "",
    "≤",
    null,
    6,
    "",
    "≤6.0",
    "%",
    "numeric",
    "表4",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0550",
    "",
    "",
    "",
    "≥",
    45,
    null,
    "",
    "≥45",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·I",
    "",
    "",
    "≤",
    null,
    390,
    "",
    "≤390",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·II",
    "",
    "",
    "≤",
    null,
    390,
    "",
    "≤390",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·O",
    "",
    "",
    "≤",
    null,
    600,
    "",
    "≤600",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·S·A",
    "",
    "",
    "≤",
    null,
    600,
    "",
    "≤600",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·S·B",
    "",
    "",
    "≤",
    null,
    600,
    "",
    "≤600",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·F",
    "",
    "",
    "≤",
    null,
    600,
    "",
    "≤600",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·P",
    "",
    "",
    "≤",
    null,
    600,
    "",
    "≤600",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0551",
    "P·C",
    "",
    "",
    "≤",
    null,
    600,
    "",
    "≤600",
    "min",
    "numeric",
    "7.4.1",
    6,
  ],
  [
    "GB 175-2023",
    "IP-0552",
    "",
    "",
    "",
    "eq",
    null,
    null,
    "合格",
    "",
    "",
    "string",
    "7.4.2.1",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0553",
    "",
    "",
    "",
    "eq",
    null,
    null,
    "合格",
    "",
    "",
    "string",
    "7.4.2.2",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0220",
    "P·I",
    "",
    "",
    "range",
    300,
    400,
    "",
    "300~400",
    "m²/kg",
    "numeric",
    "7.4.4",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0220",
    "P·II",
    "",
    "",
    "range",
    300,
    400,
    "",
    "300~400",
    "m²/kg",
    "numeric",
    "7.4.4",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0062",
    "",
    "",
    "",
    "≤",
    null,
    1,
    "",
    "≤1.0",
    "",
    "string",
    "7.5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0556",
    "",
    "32.5",
    "",
    "≥",
    12,
    null,
    "",
    "≥12.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0555",
    "",
    "32.5",
    "",
    "≥",
    3,
    null,
    "",
    "≥3.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0558",
    "",
    "32.5",
    "",
    "≥",
    32.5,
    null,
    "",
    "≥32.5",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0557",
    "",
    "32.5",
    "",
    "≥",
    5.5,
    null,
    "",
    "≥5.5",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0556",
    "",
    "32.5R",
    "",
    "≥",
    17,
    null,
    "",
    "≥17.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0555",
    "",
    "32.5R",
    "",
    "≥",
    4,
    null,
    "",
    "≥4.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0556",
    "",
    "42.5R",
    "",
    "≥",
    22,
    null,
    "",
    "≥22.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0555",
    "",
    "42.5R",
    "",
    "≥",
    4.5,
    null,
    "",
    "≥4.5",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0556",
    "",
    "52.5",
    "",
    "≥",
    22,
    null,
    "",
    "≥22.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0555",
    "",
    "52.5",
    "",
    "≥",
    4.5,
    null,
    "",
    "≥4.5",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0558",
    "",
    "52.5",
    "",
    "≥",
    52.5,
    null,
    "",
    "≥52.5",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0557",
    "",
    "52.5",
    "",
    "≥",
    7,
    null,
    "",
    "≥7.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0556",
    "",
    "52.5R",
    "",
    "≥",
    27,
    null,
    "",
    "≥27.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0555",
    "",
    "52.5R",
    "",
    "≥",
    5,
    null,
    "",
    "≥5.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0556",
    "",
    "62.5",
    "",
    "≥",
    27,
    null,
    "",
    "≥27.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0555",
    "",
    "62.5",
    "",
    "≥",
    5,
    null,
    "",
    "≥5.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0556",
    "",
    "62.5R",
    "",
    "≥",
    32,
    null,
    "",
    "≥32.0",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB 175-2023",
    "IP-0555",
    "",
    "62.5R",
    "",
    "≥",
    5.5,
    null,
    "",
    "≥5.5",
    "MPa",
    "numeric",
    "表5",
    7,
  ],
  [
    "GB/T 3183-2025",
    "IP-0008",
    "",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "6.1.1",
    5,
  ],
  [
    "GB/T 3183-2025",
    "IP-0004",
    "",
    "",
    "",
    "≤",
    null,
    0.1,
    "",
    "≤0.10",
    "%",
    "numeric",
    "6.1.2",
    5,
  ],
  [
    "GB/T 3183-2025",
    "IP-0217",
    "",
    "",
    "80μm方孔筛",
    "≤",
    null,
    10,
    "",
    "≤10.0",
    "%",
    "numeric",
    "6.2.1",
    5,
  ],
  [
    "GB/T 3183-2025",
    "IP-0550",
    "",
    "",
    "",
    "≥",
    60,
    null,
    "",
    "≥60",
    "min",
    "numeric",
    "6.2.2",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0551",
    "",
    "",
    "",
    "≤",
    null,
    720,
    "",
    "≤720",
    "min",
    "numeric",
    "6.2.2",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0552",
    "",
    "",
    "",
    "eq",
    null,
    null,
    "合格",
    "",
    "",
    "string",
    "6.2.3",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0005",
    "",
    "",
    "",
    "≥",
    80,
    null,
    "",
    "≥80",
    "%",
    "numeric",
    "6.2.4",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0588",
    "",
    "12.5",
    "",
    "≥",
    1.5,
    null,
    "",
    "≥1.5",
    "MPa",
    "numeric",
    "表1",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0589",
    "",
    "12.5",
    "",
    "≥",
    7,
    null,
    "",
    "≥7.0",
    "MPa",
    "numeric",
    "表1",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0588",
    "",
    "22.5",
    "",
    "≥",
    2,
    null,
    "",
    "≥2.0",
    "MPa",
    "numeric",
    "表1",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0589",
    "",
    "22.5",
    "",
    "≥",
    10,
    null,
    "",
    "≥10.0",
    "MPa",
    "numeric",
    "表1",
    6,
  ],
  [
    "GB/T 3183-2025",
    "IP-0062",
    "",
    "",
    "",
    "≤",
    null,
    1,
    "",
    "≤1.0",
    "",
    "string",
    "6.2.6",
    6,
  ],
  [
    "GB/T 2015-2017",
    "IP-0008",
    "",
    "",
    "",
    "≤",
    null,
    3.5,
    "",
    "≤3.5",
    "%",
    "numeric",
    "6.1.1",
    4,
  ],
  [
    "GB/T 2015-2017",
    "IP-0596",
    "",
    "",
    "",
    "≤",
    null,
    10,
    "",
    "≤10",
    "mg/kg",
    "numeric",
    "6.1.2",
    4,
  ],
  [
    "GB/T 2015-2017",
    "IP-0004",
    "",
    "",
    "",
    "≤",
    null,
    0.06,
    "",
    "≤0.06",
    "%",
    "numeric",
    "6.1.3",
    4,
  ],
  [
    "GB/T 2015-2017",
    "IP-0007",
    "",
    "",
    "",
    "≤",
    null,
    0.6,
    "",
    "≤0.60",
    "%",
    "numeric",
    "6.1.4",
    4,
  ],
  [
    "GB/T 2015-2017",
    "IP-0549",
    "",
    "",
    "",
    "≤",
    null,
    30,
    "",
    "≤30.0",
    "%",
    "numeric",
    "6.2.1",
    5,
  ],
  [
    "GB/T 2015-2017",
    "IP-0552",
    "",
    "",
    "",
    "eq",
    null,
    null,
    "合格",
    "",
    "",
    "string",
    "6.2.2",
    5,
  ],
  [
    "GB/T 2015-2017",
    "IP-0550",
    "",
    "",
    "",
    "≥",
    45,
    null,
    "",
    "≥45",
    "min",
    "numeric",
    "6.2.3",
    5,
  ],
  [
    "GB/T 2015-2017",
    "IP-0551",
    "",
    "",
    "",
    "≤",
    null,
    600,
    "",
    "≤600",
    "min",
    "numeric",
    "6.2.3",
    5,
  ],
  [
    "GB/T 2015-2017",
    "IP-0597",
    "P·W-1",
    "",
    "",
    "≥",
    89,
    null,
    "",
    "≥89",
    "",
    "string",
    "6.2.4",
    5,
  ],
  [
    "GB/T 2015-2017",
    "IP-0597",
    "P·W-2",
    "",
    "",
    "≥",
    87,
    null,
    "",
    "≥87",
    "",
    "string",
    "6.2.4",
    5,
  ],
  [
    "GB/T 2015-2017",
    "IP-0062",
    "",
    "",
    "",
    "≤",
    null,
    1,
    "",
    "≤1.0",
    "",
    "string",
    "6.2.6",
    5,
  ],
];

// 疑 OCR 错位旗标 3 行（人看闸 2026-11-16 照导+解锁后缀）。
const OCR_FLAG_ROWS: Array<{ param: string; grade: string }> = [
  { param: "IP-0555", grade: "32.5" },
  { param: "IP-0556", grade: "62.5" },
  { param: "IP-0555", grade: "62.5" },
];
const OCR_UNLOCK_SUFFIX = "疑 OCR 错位，原版核对解锁（人看闸 2026-11-16）";

// 8 键：(obj, param, std, brand, model, spec, grade, sieve)。
const key8 = (r: Record<string, unknown>) =>
  [
    r.inspection_object_code,
    r.inspection_parameter_code,
    r.judgment_standard_code,
    r.brand,
    r.model,
    r.spec,
    r.grade,
    r.sieve,
  ].join("|");

describe("cement surface import T3: 76 new rows terminal facets", () => {
  it("each of the 76 new rows matches the pinned key facets exactly once", () => {
    expect(EXPECTED_NEW_ROWS.length).toBe(76);
    for (const t of EXPECTED_NEW_ROWS) {
      const [
        std,
        param,
        model,
        grade,
        sieve,
        comp,
        min,
        max,
        target,
        expr,
        unit,
        vt,
        clause,
        page,
      ] = t;
      const hits = techReqs.filter(
        (r) =>
          r.judgment_standard_code === std &&
          r.inspection_parameter_code === param &&
          r.model === model &&
          r.grade === grade &&
          r.sieve === sieve,
      );
      const label = `${std}/${param}/model=${model}/grade=${grade}/sieve=${sieve}`;
      expect(hits.length, `${label} must appear exactly once`).toBe(1);
      const row = hits[0]!;
      expect(row.comparison, `${label} comparison`).toBe(comp);
      expect(row.min_value, `${label} min_value`).toBe(min);
      expect(row.max_value, `${label} max_value`).toBe(max);
      expect(row.target_value, `${label} target_value`).toBe(target);
      expect(row.expression, `${label} expression`).toBe(expr);
      expect(row.unit, `${label} unit`).toBe(unit);
      expect(row.value_type, `${label} value_type`).toBe(vt);
      expect(row.clause, `${label} clause`).toBe(clause);
      expect(row.source_page, `${label} source_page`).toBe(page);
      expect(
        String(row.remark ?? "").length,
        `${label} remark non-empty`,
      ).toBeGreaterThan(0);
    }
  });

  it("3 OCR-flagged rows carry the human-gate unlock suffix", () => {
    for (const f of OCR_FLAG_ROWS) {
      const row = techReqs.find(
        (r) =>
          r.judgment_standard_code === "GB 175-2023" &&
          r.inspection_parameter_code === f.param &&
          r.grade === f.grade,
      );
      expect(row, `${f.param}/${f.grade} missing`).toBeDefined();
      expect(String(row!.remark), `${f.param}/${f.grade} remark suffix`).toContain(
        OCR_UNLOCK_SUFFIX,
      );
    }
  });
});

describe("cement surface import T3: ride-along fixes on 175 in-library rows", () => {
  const r175 = (param: string) =>
    techReqs.find(
      (r) =>
        r.judgment_standard_code === "GB 175-2023" &&
        r.inspection_parameter_code === param &&
        // 搭车面目标行=旧 42.5 档/氯离子行（grade 空=氯离子）；
        // 新导入行均带 grade 3 档（32.5~62.5R）或 model 品种维度，不与此混淆。
        (r.grade === "" || r.grade === "42.5"),
    );

  it("chloride row: model emptied (all-variety) + variety note + clause 7.1 表4/page 6", () => {
    const row = r175("IP-0004");
    expect(row, "chloride row missing").toBeDefined();
    expect(row!.model, "model must be empty (variety-agnostic)").toBe("");
    expect(row!.clause, "clause").toBe("7.1 表4");
    expect(row!.source_page, "source_page").toBe(6);
    expect(String(row!.remark), "variety note in remark").toContain("全品种适用");
    expect(row!.max_value, "max_value backfilled (2026-11-23 人批)").toBe(0.06);
  });

  it("strength 42.5 rows (IP-0556/0557/0558): clause 7.4.3 表5/page 7 attached", () => {
    for (const param of ["IP-0556", "IP-0557", "IP-0558"]) {
      const row = r175(param);
      expect(row, `${param} row missing`).toBeDefined();
      expect(row!.clause, `${param} clause`).toBe("7.4.3 表5");
      expect(row!.source_page, `${param} source_page`).toBe(7);
    }
  });

  it("D5 ruling: 42.5 3d flexural (IP-0555) minValue filled 4.0 + remark corrected + clause/page", () => {
    const row = r175("IP-0555");
    expect(row, "IP-0555 42.5 row missing").toBeDefined();
    expect(row!.min_value, "min_value must be 4.0 per human ruling 2026-11-16").toBe(4);
    expect(row!.remark, "remark replaced by ruling text").toBe(
      "3d 抗折 ≥4.0（GB 175-2023 表5，语料为准；人看闸裁值 2026-11-16）",
    );
    expect(row!.clause, "clause").toBe("7.4.3 表5");
    expect(row!.source_page, "source_page").toBe(7);
  });
});

describe("cement surface import T3: uniqueness + zero-touch surfaces", () => {
  it("8-key uniqueness: 76 new rows unique within batch and collision-free vs library", () => {
    // 以落库行反查 8 键：76 新行按 fixture 命中的行即新行（obj/brand/spec 维度
    // 由 key8 从落库行取真源，fixture 只锚 std/param/model/grade/sieve 五维）。
    const newRows = EXPECTED_NEW_ROWS.map((t) => {
      const [std, param, model, grade, sieve] = t;
      return techReqs.find(
        (r) =>
          r.judgment_standard_code === std &&
          r.inspection_parameter_code === param &&
          r.model === model &&
          r.grade === grade &&
          r.sieve === sieve,
      )!;
    });
    const newKeySet = newRows.map(key8);
    expect(new Set(newKeySet).size, "new-row 8-keys unique within batch").toBe(76);
    const oldRows = techReqs.filter((r) => !newKeySet.includes(key8(r)));
    const oldKeySet = new Set(oldRows.map(key8));
    for (const k of newKeySet) {
      expect(oldKeySet.has(k), `8-key collision with existing row: ${k}`).toBe(false);
    }
  });

  it("binding surface zero-touch: total pinned 537; per-std counts pinned", () => {
    // 2026-11-19 批CE4：挂链 +3（GB/T 176-2025 × IP-0006/0385/0403，挂账 53① 人批）
    // → 511→514（176 档 4→7）
    // 2026-11-19 批CE5：挂链 +16（GB/T 176-2025 × IP-0621~0636，挂账 53③ 人批）
    // → 514→530（176 档 7→23）
    // 2026-11-19 批CE6：挂链 +7（GB/T 1596-2017 × IP-0568/0008/0403/0549/0221/0637，挂账 55 人批）
    // → 530→537（1596 档 8→15）
    // 2026-11-19 批54：挂链 +1（GB/T 1346-2024 × IP-0638，账 54①）→ 537→538
    // 2026-11-20 批R12：挂链 +1（GB/T 25181-2019 × IP-0569，人批补绑定）→ 538→539
    // 2026-11-21 批R13：挂链 +1（GB/T 11968-2020 × IP-0639，本批人批立码绑定）→ 539→540
    // 2026-11-21 批R14：挂链 +12（GB/T 18242-2025 × IP-0013/0059/0421/0297 + IP-0640~0647）→ 540→552
    // 2026-11-21 批F2：+29（552→581，176 档 23→52）；批F3 同日翻案撤码 → 581→552（176 档 52→23 回 F2 前值）
    // 2026-11-25 MgO 三参数三卡批：+6（IP-0678/0679 镜像 IP-0006 绑定三元组 GB175/JCT600/176 各 +2）
    // → 552→558（GB 175 档 22→24 / 176 档 23→25 / JCT 600 档 +2 无独立钉）
    expect(bindings.length).toBe(snapshot.standard_parameters.total);
    const countFor = (std: string) =>
      bindings.filter((b) => b.inspection_standard_code === std).length;
    expect(countFor("GB 175-2023")).toBe(24);
    expect(countFor("GB/T 3183-2025")).toBe(9);
    expect(countFor("GB/T 2015-2017")).toBe(9);
    expect(countFor("GB/T 176-2025")).toBe(25); // MgO 批 +2（F2/F3 撤码史见上）
    expect(countFor("GB/T 1346-2024")).toBe(3);
  });

  it("row counts per standard pinned; tech-req total 632 (612 + MgO 批 IP-0678/0679 ×10 行镜像: 数值 22+文字 16 全面导 + 批R15 13788×31)", () => {
    expect(techReqs.length).toBe(snapshot.technical_requirements.total);
    const countFor = (std: string) =>
      techReqs.filter((r) => r.judgment_standard_code === std).length;
    expect(countFor("GB 175-2023")).toBe(74); // 58 + MgO 批 IP-0678/0679 各 8 行（品种矩阵镜像）
    expect(countFor("GB/T 3183-2025")).toBe(20); // 8 + 12
    expect(countFor("GB/T 2015-2017")).toBe(23); // 12 + 11
    expect(countFor("GB 1499.2-2024")).toBe(180); // 79 + 109 − 8 搭车删（钢筋组导面批 2026-11-16）
    expect(countFor("JC/T 600-2010")).toBe(25); // 23 + MgO 批 IP-0678/0679 各 1
    expect(countFor("GB/T 200-2025")).toBe(37); // 35 + MgO 批 IP-0678/0679 各 1
    expect(countFor("GB/T 1596-2017")).toBe(29); // CE7: 18 表1 + 10 表2 + 1 条款 6.4
    expect(countFor("GB/T 20065-2016")).toBe(29); // 20 + 9（钢筋组导面批）
    expect(countFor("GB 1499.1-2024")).toBe(19); // 8 + 11（钢筋组导面批）
    expect(countFor("GB/T 14684-2022")).toBe(11);
    expect(countFor("GB/T 14685-2022")).toBe(2); // 1 + 批AG IP-0177 表观密度 ≥2600（§6.7）
    expect(countFor("JGJ 52")).toBe(1);
    expect(countFor("GB/T 50081-2019")).toBe(1);
    expect(countFor("GB/T 50082-2009")).toBe(1);
    expect(countFor("JTG 3430-2020")).toBe(3);
    // 账 6 三部批（2026-11-17）：10424 细 10 + 粗 5（冻融吸水率被 limitKey 吞）；3275 细 12 + 粗 8（冻融吸水率/预应力坚固性同吞）
    expect(countFor("TB 10424-2018")).toBe(15);
    expect(countFor("TB∕T 3275-2018")).toBe(20); // 全角 U+2215 码形对齐字典与挂链
    expect(countFor("GB/T 21372-2024")).toBe(3); // 批21372: 5.2.1.1 凝结×2 + 5.2.1.2 安定性×1（新标首入库）
    expect(countFor("GB/T 18046-2017")).toBe(5); // 批R4: 表1 全级别单值行×5（新标首入库）
    expect(countFor("GB/T 13544-2011")).toBe(5); // 批R5: 表4 强度等级平均值行×5（新标首入库）
    expect(countFor("GB/T 21144-2023")).toBe(8); // 批R6: 表4 强度等级平均值行×8（新标首入库）
    expect(countFor("GB 50119-2013")).toBe(4); // 批R7: 表7.3.1 含气量限值行×4（新标首入库）
    expect(countFor("GB/T 11945-2019")).toBe(5); // 批R8: 表3 强度等级平均值行×5（新标首入库）
    expect(countFor("GB/T 25779 - 2010")).toBe(3); // 批R9: 表4 强度等级平均值行×3（新标首入库；在册码带空格——语料 GB 25779-2010 异形映射）
  });

  it("zero-drift anchors: existing rows deep-equal pre-batch snapshots", () => {
    const anchor = (param: string, std: string, grade?: string) =>
      techReqs.find(
        (r) =>
          r.inspection_parameter_code === param &&
          r.judgment_standard_code === std &&
          (grade === undefined || r.grade === grade),
      );
    // ① JC/T 600-2010 IP-0555（龄期迁移批产物）
    expect(anchor("IP-0555", "JC/T 600-2010")).toEqual({
      inspection_object_code: "OBJ-SP01-P1",
      inspection_parameter_code: "IP-0555",
      judgment_standard_code: "JC/T 600-2010",
      conditions: "",
      value_type: "numeric",
      min_value: 2.5,
      max_value: null,
      target_value: "",
      expression: "≥2.5",
      unit: "MPa",
      comparison: "≥",
      judgment_mode: "automatic",
      verification_status: "verified",
      clause: "表1",
      source_page: 4,
      source_hash: "72688401d1907425",
      brand: "32.5",
      model: "",
      grade: "",
      spec: "",
      sieve: "",
      remark:
        "龄期进参数名迁移批 2026-11-15：IP-0056+spec=3d → IP-0555（人批 2026-11-15）",
      sort_order: 394,
      created_at: "2026-11-14T01:36:53.976Z",
      updated_at: "2026-11-14T01:36:53.976Z",
    });
    // ② GB/T 200-2025 IP-0555 中热水泥 42.5（批 200 全参批产物）
    expect(anchor("IP-0555", "GB/T 200-2025", "42.5")).toEqual({
      inspection_object_code: "OBJ-SP01-P1",
      inspection_parameter_code: "IP-0555",
      judgment_standard_code: "GB/T 200-2025",
      conditions: "",
      value_type: "numeric",
      min_value: 3,
      max_value: null,
      target_value: "",
      expression: "≥3.0",
      unit: "MPa",
      comparison: "≥",
      judgment_mode: "automatic",
      verification_status: "verified",
      clause: "表2",
      source_page: 6,
      source_hash: "9904d5cc7afea965",
      brand: "",
      model: "中热水泥",
      grade: "42.5",
      spec: "",
      sieve: "",
      remark: "3 天抗折强度≥3.0 MPa（中热水泥42.5；表2 强度指标）",
      sort_order: 1034,
      created_at: "2026-11-15T08:59:38.684Z",
      updated_at: "2026-11-15T08:59:38.684Z",
    });
    // ③ GB/T 200-2025 IP-0590（批 200 迁移批产物，< 严格小于 remark 指纹）
    expect(anchor("IP-0590", "GB/T 200-2025")).toEqual({
      inspection_object_code: "OBJ-SP01-P1",
      inspection_parameter_code: "IP-0590",
      judgment_standard_code: "GB/T 200-2025",
      conditions: "",
      value_type: "numeric",
      min_value: null,
      max_value: 241,
      target_value: "",
      expression: "≤241",
      unit: "kJ/kg",
      comparison: "≤",
      judgment_mode: "automatic",
      verification_status: "verified",
      clause: "6.4.6/表3",
      source_page: 7,
      source_hash: "0270575185be17fb",
      brand: "",
      model: "中热水泥",
      grade: "42.5",
      spec: "",
      sieve: "",
      remark: "表3 原文为 <（严格小于）",
      sort_order: 1344,
      created_at: "2026-11-15T14:52:40.146Z",
      updated_at: "2026-11-15T14:52:40.146Z",
    });
    // ④ GB 1499.1-2024 IP-0153（钢筋域产物，range 行）
    expect(anchor("IP-0153", "GB 1499.1-2024")).toEqual({
      inspection_object_code: "OBJ-SP01-P2",
      inspection_parameter_code: "IP-0153",
      judgment_standard_code: "GB 1499.1-2024",
      conditions: "",
      value_type: "range",
      min_value: null,
      max_value: null,
      target_value: "",
      expression: "-5.5~+5.5",
      unit: "%",
      comparison: "range",
      judgment_mode: "automatic",
      verification_status: "verified",
      clause: "表4",
      source_page: 6,
      source_hash: "8bf12a6fdc27f81f",
      brand: "",
      model: "",
      grade: "",
      spec: "Φ6~12",
      sieve: "",
      remark: "重量偏差 ±5.5%（表 4钢筋实际重量与理论重量的允许偏差）",
      sort_order: 534,
      created_at: "2026-11-15T01:00:51.197Z",
      updated_at: "2026-11-15T01:00:51.197Z",
    });
    // ⑤ GB/T 2015-2017 IP-0556 32.5（白水泥既有强度行，本批不重复导入）
    expect(anchor("IP-0556", "GB/T 2015-2017", "32.5")).toEqual({
      inspection_object_code: "OBJ-SP01-P1",
      inspection_parameter_code: "IP-0556",
      judgment_standard_code: "GB/T 2015-2017",
      conditions: "",
      value_type: "numeric",
      min_value: 12,
      max_value: null,
      target_value: "",
      expression: "≥12.0",
      unit: "MPa",
      comparison: "≥",
      judgment_mode: "automatic",
      verification_status: "verified",
      clause: "表1",
      source_page: 5,
      source_hash: "03bd0253bfbba983",
      brand: "",
      model: "",
      grade: "32.5",
      spec: "",
      sieve: "",
      remark: "3 天抗压强度≥12.0 MPa（32.5；表1 不同龄期强度要求）",
      sort_order: 834,
      created_at: "2026-11-15T07:37:15.155Z",
      updated_at: "2026-11-15T07:37:15.155Z",
    });
    // ⑥ GB/T 3183-2025 IP-0557 12.5（砌筑水泥既有行）
    expect(anchor("IP-0557", "GB/T 3183-2025", "12.5")).toEqual({
      inspection_object_code: "OBJ-SP01-P1",
      inspection_parameter_code: "IP-0557",
      judgment_standard_code: "GB/T 3183-2025",
      conditions: "",
      value_type: "numeric",
      min_value: 3,
      max_value: null,
      target_value: "",
      expression: "≥3.0",
      unit: "MPa",
      comparison: "≥",
      judgment_mode: "automatic",
      verification_status: "verified",
      clause: "表1",
      source_page: 6,
      source_hash: "2904eb12f17e95e0",
      brand: "",
      model: "",
      grade: "12.5",
      spec: "",
      sieve: "",
      remark: "28 天抗折强度≥3.0 MPa（12.5；表1 不同龄期强度要求）",
      sort_order: 944,
      created_at: "2026-11-15T07:52:40.205Z",
      updated_at: "2026-11-15T07:52:40.205Z",
    });
  });
});

// ---------------------------------------------------------------------------
// 批CE5（2026-11-19，挂账 53②③ 人批）：176 化学分析未立码 16 参数族立码。
// ② IP-0568 定性不导 176（语义错配，真源=GB/T 1596 粉煤灰）——零种子改动，
//   转账 1596 链批（HISTORY 挂账新条）。
// ③ 16 码 = GB/T 176-2025 式(33)-(53) 结果参数族（基准法+代用法合成面），
//   IP-0621~0636 连号，sort_order == code 数字（全字典零例外口径）。
//   calc 公式转录不在本批（挂账 1 长CJK坏写防线，另批）。
//   XRF 熔片族 式(81)-(92) 定性工具面不导（同批CE3 试剂标定逻辑）。
// ---------------------------------------------------------------------------
const CE5_CODES: Array<[string, string, string]> = [
  ["IP-0621", "二氧化硅含量", "%"],
  ["IP-0622", "三氧化二铁含量", "%"],
  ["IP-0623", "三氧化二铝含量", "%"],
  ["IP-0624", "氧化钙含量", "%"],
  ["IP-0625", "二氧化钛含量", "%"],
  ["IP-0626", "氧化钾含量", "%"],
  ["IP-0627", "氧化钠含量", "%"],
  ["IP-0628", "硫化物硫含量", "%"],
  ["IP-0629", "一氧化锰含量", "%"],
  ["IP-0630", "五氧化二磷含量", "%"],
  ["IP-0631", "二氧化碳含量", "%"],
  ["IP-0632", "氧化锌含量", "%"],
  ["IP-0633", "氟离子含量", "%"],
  ["IP-0634", "水溶性氧化钾含量", "%"],
  ["IP-0635", "水溶性氧化钠含量", "%"],
  ["IP-0636", "水溶性碱含量", "%"],
];

describe("cement surface import CE5: 176 chemical analysis 16 new codes", () => {
  it("each of the 16 new codes present with pinned name/unit/method_text", () => {
    expect(CE5_CODES.length).toBe(16);
    for (const [code, name, unit] of CE5_CODES) {
      const row = params.find((r) => r.code === code);
      expect(row, `${code} missing from dictionary`).toBeDefined();
      expect(row!.name, `${code} name`).toBe(name);
      expect(row!.unit, `${code} unit`).toBe(unit);
      expect(row!.method_text, `${code} method_text`).toBe("见对应标准条款");
      expect(row!.source_type, `${code} source_type`).toBe("official");
    }
  });

  it("new codes appear exactly once; all codes unique across dictionary", () => {
    for (const [code] of CE5_CODES) {
      const hits = params.filter((r) => r.code === code);
      expect(hits.length, `${code} must appear exactly once`).toBe(1);
    }
    const allCodes = params.map((r) => r.code as string);
    expect(new Set(allCodes).size).toBe(allCodes.length);
  });

  it("new rows key-aligned to existing 11-key row shape (IP-0597 anchor)", () => {
    const anchorKeys = Object.keys(params.find((r) => r.code === "IP-0597")!).sort();
    for (const [code] of CE5_CODES) {
      const row = params.find((r) => r.code === code);
      expect(row, `${code} row missing`).toBeDefined();
      expect(Object.keys(row!).sort(), `${code} key shape`).toEqual(anchorKeys);
    }
  });

  it("new rows sort_order == code number (621..636), numeric, contiguous", () => {
    let expected = 621;
    for (const [code] of CE5_CODES) {
      const row = params.find((r) => r.code === code)!;
      expect(row.sort_order, `${code} sort_order`).toBe(expected);
      expect(typeof row.sort_order, `${code} sort_order numeric`).toBe("number");
      expected += 1;
    }
    expect(expected).toBe(637); // 621 + 16 终值哨兵
  });

  it("std-param junction: GB/T 176-2025 × each of the 16 codes exactly once", () => {
    for (const [code] of CE5_CODES) {
      const hits = bindings.filter(
        (b) =>
          b.inspection_standard_code === "GB/T 176-2025" &&
          b.inspection_parameter_code === code,
      );
      expect(hits.length, `${code} 176 link`).toBe(1);
    }
  });

  it("obj-param junction: OBJ-SP01-P1 × each of the 16 codes RESTRICTED", () => {
    // GB 175-2023 限值面不涉化学成分族（除已码 MgO/SO3/氯/碱/烧失量）——
    // 全 16 码同 IP-0006/0007/0008/0385 档 RESTRICTED。
    for (const [code] of CE5_CODES) {
      const hits = objParams.filter(
        (r) =>
          r.inspection_object_code === "OBJ-SP01-P1" &&
          r.inspection_parameter_code === code,
      );
      expect(hits.length, `${code} P1 junction`).toBe(1);
      expect(hits[0]!.qualification_level, `${code} level`).toBe("RESTRICTED");
    }
  });
});

// ---------------------------------------------------------------------------
// 批CE6（2026-11-19，挂账 55 人批四裁定全推荐项）：GB/T 1596-2017 粉煤灰链面批。
// IP-0568「总量」真源=表1（续）/表2 限值行（F≥70.0/C≥50.0），试验方法 7.3 指回
// GB/T 176（三组分各自测定后相加——CE5 新码 IP-0621/0622/0623 即三输入，calc 合成
// 行归账 1 另批）。范围：字典 +1（IP-0637 半水亚硫酸钙，方法=GB/T 5484 库外标）；
// 1596 std-param 挂链 +7（档 8→15）；OBJ-SP01-P7 junction +5（全 QUALIFIED——
// 1596 表1/表2/6.4 均有真限值行；IP-0008/IP-0221 已有 junction 不动，append-only）。
// tech-req 表1/表2 限值导面（F/C×I/II/III 矩阵）另批。均匀性（6.5）定性不立码
// （以细度最大偏差表征，非独立试验参数）。
// ---------------------------------------------------------------------------
const CE6_LINK_CODES = [
  "IP-0568",
  "IP-0008",
  "IP-0403",
  "IP-0565",
  "IP-0549",
  "IP-0221",
  "IP-0637",
];

describe("cement surface import CE6: 1596 fly-ash link surface", () => {
  it("IP-0637 半水亚硫酸钙含量 present with pinned shape (method_text 按 GB/T 5484)", () => {
    const row = params.find((r) => r.code === "IP-0637");
    expect(row, "IP-0637 missing from dictionary").toBeDefined();
    expect(row!.name).toBe("半水亚硫酸钙含量");
    expect(row!.unit).toBe("%");
    expect(row!.method_text).toBe("按 GB/T 5484");
    expect(row!.sort_order).toBe(637);
    const anchorKeys = Object.keys(params.find((r) => r.code === "IP-0597")!).sort();
    expect(Object.keys(row!).sort()).toEqual(anchorKeys);
  });

  it("std-param junction: GB/T 1596-2017 × each of the 7 codes exactly once (档 15)", () => {
    const links = bindings.filter((b) => b.inspection_standard_code === "GB/T 1596-2017");
    expect(links.length).toBe(15); // 8 现行 + 7 本批
    for (const code of CE6_LINK_CODES) {
      const hits = links.filter((b) => b.inspection_parameter_code === code);
      expect(hits.length, `${code} 1596 link`).toBe(1);
    }
  });

  it("obj-param junction: OBJ-SP01-P7 × 5 new codes QUALIFIED (append-only)", () => {
    for (const code of ["IP-0568", "IP-0403", "IP-0565", "IP-0549", "IP-0637"]) {
      const hits = objParams.filter(
        (r) =>
          r.inspection_object_code === "OBJ-SP01-P7" &&
          r.inspection_parameter_code === code,
      );
      expect(hits.length, `${code} P7 junction`).toBe(1);
      expect(hits[0]!.qualification_level, `${code} level`).toBe("QUALIFIED");
    }
    // IP-0008/IP-0221 junction 先行存在（append-only 不动）
    for (const code of ["IP-0008", "IP-0221"]) {
      const hits = objParams.filter(
        (r) =>
          r.inspection_object_code === "OBJ-SP01-P7" &&
          r.inspection_parameter_code === code,
      );
      expect(hits.length, `${code} P7 pre-existing`).toBe(1);
    }
  });
});

describe("cement surface import CE7: 1596 tech-req limits (账 56)", () => {
  const t1596 = techReqs.filter((r) => r.judgment_standard_code === "GB/T 1596-2017");
  const find1596 = (ip: string, model = "", grade = "", spec = ""): Row | undefined =>
    t1596.find(
      (r) =>
        r.inspection_parameter_code === ip &&
        r.model === model &&
        r.grade === grade &&
        r.spec === spec,
    );

  it("29 rows total, 18 表1 / 10 表2 / 1 clause 6.4, PK 8-key unique, provenance complete", () => {
    expect(t1596.length).toBe(29);
    expect(t1596.filter((r) => r.spec === "拌制砂浆和混凝土用").length).toBe(18);
    expect(t1596.filter((r) => r.spec === "水泥活性混合材料用").length).toBe(10);
    expect(t1596.filter((r) => r.clause === "6.4").length).toBe(1);
    const keys = t1596.map((r) =>
      [
        r.inspection_object_code,
        r.inspection_parameter_code,
        r.judgment_standard_code,
        r.brand,
        r.model,
        r.spec,
        r.grade,
        r.sieve,
      ].join("|"),
    );
    expect(new Set(keys).size).toBe(29);
    for (const r of t1596) {
      expect(String(r.source_hash).length, `hash ${r.inspection_parameter_code}`).toBe(
        16,
      );
      expect(String(r.remark), `remark ${r.inspection_parameter_code}`).toContain(
        "批CE7",
      );
    }
  });

  it("表1 grade-dimensioned limits pinned (细度/需水量比/烧失量 per-grade, MED 四值)", () => {
    expect(find1596("IP-0549", "", "Ⅰ级", "拌制砂浆和混凝土用")!["max_value"]).toBe(12.0);
    expect(find1596("IP-0549", "", "Ⅱ级", "拌制砂浆和混凝土用")!["max_value"]).toBe(30.0);
    expect(find1596("IP-0549", "", "Ⅲ级", "拌制砂浆和混凝土用")!["max_value"]).toBe(45.0);
    // MED 值钉死：人看闸翻案时随裁定改钉
    expect(find1596("IP-0219", "", "Ⅰ级", "拌制砂浆和混凝土用")!["max_value"]).toBe(95.0);
    expect(find1596("IP-0218", "", "Ⅰ级", "拌制砂浆和混凝土用")!["max_value"]).toBe(5.0);
    expect(find1596("IP-0002", "C类", "", "拌制砂浆和混凝土用")!["max_value"]).toBe(5.0);
    expect(find1596("IP-0074", "C类", "", "拌制砂浆和混凝土用")!["unit"]).toBe("g/cm³");
    expect(find1596("IP-0074", "C类", "", "拌制砂浆和混凝土用")!["max_value"]).toBe(2.6);
  });

  it("表1/表2 collision split by spec dimension (SO3 3.0 vs 3.5 same-key-proof)", () => {
    expect(find1596("IP-0008", "", "", "拌制砂浆和混凝土用")!["max_value"]).toBe(3.0);
    expect(find1596("IP-0008", "", "", "水泥活性混合材料用")!["max_value"]).toBe(3.5);
    expect(find1596("IP-0218", "", "", "水泥活性混合材料用")!["max_value"]).toBe(8.0);
    expect(find1596("IP-0403", "F类", "", "水泥活性混合材料用")!["max_value"]).toBe(1.0);
    expect(find1596("IP-0568", "F类", "", "水泥活性混合材料用")!["min_value"]).toBe(70.0);
    expect(find1596("IP-0637", "", "", "")!["conditions"]).toContain("脱硫");
    expect(find1596("IP-0637", "", "", "")!["max_value"]).toBe(3.0);
  });
});

describe("cement surface import CE8: 176 calc 31 式转录 + IP-0568 合成行 (账 1)", () => {
  const calcSeed = sharedSeeds("inspection_calculation_methods.json");
  // 批CE8 17 行锚：param -> [obj, std, 式号锚, \dfrac 数]
  const CE8_ANCHORS: Record<
    string,
    { obj: string; std: string; fens: string[]; dfrac: number }
  > = {
    "IP-0621": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(33)", "式(34)", "式(35)", "式(54)"],
      dfrac: 3,
    },
    "IP-0622": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(36)", "式(55)", "式(56)"],
      dfrac: 3,
    },
    "IP-0623": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(37)", "式(57)", "式(58)"],
      dfrac: 3,
    },
    "IP-0624": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(38)", "式(59)", "式(60)"],
      dfrac: 3,
    },
    "IP-0625": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(40)"],
      dfrac: 1,
    },
    "IP-0626": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(42)", "式(68)"],
      dfrac: 2,
    },
    "IP-0627": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(43)", "式(69)"],
      dfrac: 2,
    },
    "IP-0628": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(45)"],
      dfrac: 1,
    },
    "IP-0629": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(46)", "式(70)", "式(71)"],
      dfrac: 3,
    },
    "IP-0630": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(47)", "式(72)"],
      dfrac: 2,
    },
    "IP-0631": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(48)", "式(73)"],
      dfrac: 2,
    },
    "IP-0632": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(49)"],
      dfrac: 1,
    },
    "IP-0633": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(50)", "式(74)"],
      dfrac: 2,
    },
    "IP-0634": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(51)"],
      dfrac: 1,
    },
    "IP-0635": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(52)"],
      dfrac: 1,
    },
    "IP-0636": {
      obj: "OBJ-SP01-P1",
      std: "GB/T 176-2025",
      fens: ["式(53)"],
      dfrac: 0,
    },
    "IP-0568": {
      obj: "OBJ-SP01-P7",
      std: "GB/T 1596-2017",
      fens: ["IP-0621", "IP-0622", "IP-0623"],
      dfrac: 0,
    },
  };
  const ce8Rows = calcSeed.filter((r) =>
    Object.prototype.hasOwnProperty.call(
      CE8_ANCHORS,
      String(r.inspection_parameter_code),
    ),
  );

  it("17 rows: 16 个 176 码 + IP-0568 合成行，三键唯一，obj 分流 P1×16 + P7×1", () => {
    expect(ce8Rows.length, "批CE8 行数").toBe(17);
    for (const [param, anchor] of Object.entries(CE8_ANCHORS)) {
      const hits = ce8Rows.filter((r) => r.inspection_parameter_code === param);
      expect(hits.length, `${param} 恰一行`).toBe(1);
      expect(hits[0]!["inspection_object_code"], `${param} obj`).toBe(anchor.obj);
      expect(hits[0]!["testing_standard_code"], `${param} std`).toBe(anchor.std);
    }
  });

  it("16 个 176 码中 12 manual+formula=null（批F2 翻走 4）+ IP-0568 formula 型（挂账 58 接线），conditions/rounding/report_name 全 null（现行 8 行 manual 先例同形）", () => {
    // 2026-11-21 批F2：IP-0623/0624/0628/0636 四行 manual→formula（钉值在
    // cement-176-formula-batch 护栏，此处只断型面翻走不回退）；其余 12 行维持
    // manual（曲线族 + 0631 遗漏挂账，禁顺手翻）。
    const F2_FLIPPED = new Set(["IP-0623", "IP-0624", "IP-0628", "IP-0636"]);
    for (const r of ce8Rows) {
      const code = r.inspection_parameter_code as string;
      if (code === "IP-0568") {
        // 2026-11-19 挂账 58：总量行 manual→formula（ident 键=IP 码）
        expect(r["algorithm_type"], `${code} algorithm_type`).toBe("formula");
        expect(r["formula"], `${code} formula 串`).toBe("IP-0621 + IP-0622 + IP-0623");
      } else if (F2_FLIPPED.has(code)) {
        expect(r["algorithm_type"], `${code} algorithm_type`).toBe("formula");
        expect(r["formula"], `${code} formula 非空`).not.toBeNull();
      } else {
        expect(r["algorithm_type"], `${code} algorithm_type`).toBe("manual");
        expect(r["formula"], `${code} formula`).toBeNull();
      }
      // 2026-11-24 负值守卫批（spec 裁定 2）：formula 行 conditions 带旗标
      // （不变式 tests/seeds/calc-method-non-negative.test.ts 兜全域），
      // manual 行维持 null（旗标只在 formula 行出现）。
      if (r["algorithm_type"] === "formula") {
        expect(r["conditions"], `${code} conditions 旗标`).toBe(
          '{"resultNonNegative":true}',
        );
      } else {
        expect(r["conditions"], `${code} conditions`).toBeNull();
      }
      expect(r["rounding_rule"], `${code} rounding_rule`).toBeNull();
      expect(r["sort_order"], `${code} sort_order (管线 stamp max+10)`).toBe(125);
    }
  });

  it("逐行式号锚 + \\dfrac 计数钉（remark 忠实转录面）", () => {
    for (const r of ce8Rows) {
      const code = r.inspection_parameter_code as string;
      const anchor = CE8_ANCHORS[code]!;
      const remark = String(r.remark);
      for (const fen of anchor.fens) {
        expect(remark, `${code} 缺 ${fen}`).toContain(fen);
      }
      expect(remark.split("\\dfrac").length - 1, `${code} dfrac 数`).toBe(anchor.dfrac);
    }
  });

  it("MED 两旗标注记在案：式(37) 减号归一 + 式(69) 平行同构复原", () => {
    const al = ce8Rows.find((r) => r.inspection_parameter_code === "IP-0623");
    expect(String(al!["remark"]), "IP-0623 归一注记").toContain("归一为减号");
    const na = ce8Rows.find((r) => r.inspection_parameter_code === "IP-0627");
    expect(String(na!["remark"]), "IP-0627 复原注记").toContain("复原");
  });

  it("IP-0568 合成行：三输入 + 硫酸铜返滴定指定 + formula 接线收口注记", () => {
    const row = ce8Rows.find((r) => r.inspection_parameter_code === "IP-0568")!;
    const remark = String(row.remark);
    expect(remark, "7.3 锚").toContain("7.3");
    expect(remark, "三输入").toContain("IP-0621");
    expect(remark, "三输入").toContain("IP-0622");
    expect(remark, "三输入").toContain("IP-0623");
    expect(remark, "1596 铝测法指定").toContain("硫酸铜返滴定");
    expect(remark, "接线收口注记（2026-11-19 挂账 58）").toContain(
      "formula 型运行时求值接线已收口",
    );
  });
});

describe("cement surface import 账 59: IP-0006 式(39) n2 注记修正（2026-11-19）", () => {
  // 语料 6.11.3 式(39) 符号释义原文：「n2 全部试样溶液与所分取试样溶液的体积比，
  // 如分取溶液体积无改变按照 n2=50 计算」（250 mL 定容/分取 5 mL 语境）。
  // 批CE4 转录误作「无分取时 n2=1」——「无改变」误读成「无分取」且数值 50→1，
  // 账 59 人批修正（改现行行 remark 小段，非 append-only 面）。
  const calcRows = sharedSeeds("inspection_calculation_methods.json") as Array<
    Record<string, unknown>
  >;
  const mgo = calcRows.filter(
    (r) =>
      r.inspection_parameter_code === "IP-0006" &&
      r.testing_standard_code === "GB/T 176-2025",
  );

  it("IP-0006 176 行存在且式(39) 锚在（修正面不丢行）", () => {
    expect(mgo.length).toBeGreaterThanOrEqual(1);
    expect(String(mgo[0]!.remark)).toContain("式(39)");
  });

  it("n2 注记按语料原文：体积比 n2=50（分取体积无改变），旧误值 n2=1 归零", () => {
    for (const r of mgo) {
      const remark = String(r.remark);
      expect(remark, "n2=50 语料值").toContain("n2=50");
      expect(remark, "旧误值 n2=1 已清").not.toContain("n2=1");
      expect(remark, "语料条件语").toContain("分取溶液体积无改变");
    }
  });
});

describe("cement surface import 批54: GB/T 1346-2024 标准稠度用水量立码 IP-0638 (账 54①)", () => {
  // 语料面：3.1 定义（净浆拌和用水量占水泥质量百分数）+ 8.3 试杆法（基准法，
  // 距底板 6 mm±1 mm 判稠）+ 9.3.3 调整水量法（试锥下沉 30 mm±1 mm）+
  // 9.3.4 不变水量法式(1) P = 33.4 - 0.185S（S<13 mm 改调整水量法）。
  // P1 链原 18 参无此参——记录值参数，无独立判定限值。
  const paramRows = sharedSeeds("inspection_parameters.json") as Array<
    Record<string, unknown>
  >;
  const stdParams = sharedSeeds("inspection_standard_parameters.json") as Array<
    Record<string, unknown>
  >;
  const objParams = sharedSeeds("inspection_object_parameters.json") as Array<
    Record<string, unknown>
  >;
  const calcRows54 = sharedSeeds("inspection_calculation_methods.json") as Array<
    Record<string, unknown>
  >;
  const p638 = paramRows.filter((r) => r.code === "IP-0638");
  const chain54 = stdParams.filter(
    (r) =>
      r.inspection_standard_code === "GB/T 1346-2024" &&
      r.inspection_parameter_code === "IP-0638",
  );
  const junction54 = objParams.filter(
    (r) =>
      r.inspection_object_code === "OBJ-SP01-P1" &&
      r.inspection_parameter_code === "IP-0638",
  );
  const calc54 = calcRows54.filter(
    (r) =>
      r.inspection_parameter_code === "IP-0638" &&
      r.testing_standard_code === "GB/T 1346-2024",
  );

  it("字典 IP-0638 标准稠度用水量存在（unit %，方法按 GB/T 1346）", () => {
    expect(p638.length).toBe(1);
    expect(p638[0]!.name).toBe("标准稠度用水量");
    expect(p638[0]!.unit).toBe("%");
    expect(String(p638[0]!.method_text)).toContain("GB/T 1346");
  });

  it("1346 挂链 + P1 junction 各一行（junction QUALIFIED）", () => {
    expect(chain54.length).toBe(1);
    expect(junction54.length).toBe(1);
    expect(junction54[0]!.qualification_level).toBe("QUALIFIED");
    expect(String(junction54[0]!.remark)).toContain("账 54");
  });

  it("calc 三行 manual：8.3 试杆 / 9.3.3 调整水量 / 9.3.4 不变水量式(1)，公式面在 remark", () => {
    expect(calc54.length).toBe(3);
    const remarks = calc54.map((r) => String(r.remark));
    expect(calc54.every((r) => r.algorithm_type === "manual")).toBe(true);
    expect(calc54.every((r) => r.formula === null)).toBe(true);
    expect(remarks.some((t) => t.includes("8.3") && t.includes("6"))).toBe(true);
    expect(remarks.some((t) => t.includes("9.3.3") && t.includes("30"))).toBe(true);
    const fixed = remarks.find((t) => t.includes("9.3.4"));
    expect(fixed, "不变水量法行在").toBeTruthy();
    expect(fixed!, "式(1) 系数 33.4").toContain("33.4");
    expect(fixed!, "式(1) 系数 0.185").toContain("0.185");
    expect(fixed!, "改用法阈值 13 mm").toContain("13");
  });
});
