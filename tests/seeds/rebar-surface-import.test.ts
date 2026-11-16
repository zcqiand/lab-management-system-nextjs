// 钢筋组导面批护栏（2026-11-16）——Task 1：字典 23 新码。
// 封 IP-0598~IP-0620 的形状与唯一性，外加字典总数 619 钉死（596 + 23）。
// 先红后绿：shared 字典 append 之前本文件必红。
// 行形状逐键对齐 IP-0596/0597 既有 11 键形状（无 domain 键，域过滤在 CLI --domain 层）；
// sort_order 接现行字典尾实测 max+10 起步进 10（597 → 607/617/…/827）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

type Row = Record<string, unknown>;

const params = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_parameters.json"),
    "utf8",
  ),
) as Row[];

// 23 新码钉值（code/name/unit）——钢筋组导面批预排，Task 2/3 管线消费。
const NEW_CODES: Array<[string, string, string | null]> = [
  ["IP-0598", "碳含量", "%"],
  ["IP-0599", "硅含量", "%"],
  ["IP-0600", "锰含量", "%"],
  ["IP-0601", "磷含量", "%"],
  ["IP-0602", "硫含量", "%"],
  ["IP-0603", "碳当量", "%"],
  ["IP-0604", "氮含量", "%"],
  ["IP-0605", "相对肋面积", null],
  ["IP-0606", "晶粒度", "级"],
  ["IP-0607", "金相组织", null],
  ["IP-0608", "截面维氏硬度差", "HV"],
  ["IP-0609", "每米弯曲度", "mm"],
  ["IP-0610", "总弯曲度", "%"],
  ["IP-0611", "非金属夹杂物合格级别", "级"],
  ["IP-0612", "直径允许偏差", "mm"],
  ["IP-0613", "不圆度", "mm"],
  ["IP-0614", "内径允许偏差", "mm"],
  ["IP-0615", "横肋高允许偏差", "mm"],
  ["IP-0616", "横肋间距允许偏差", "mm"],
  ["IP-0617", "横肋末端间隙", "mm"],
  ["IP-0618", "横肋公称间距", null],
  ["IP-0619", "横肋与轴线夹角", "°"],
  ["IP-0620", "横肋侧面角", "°"],
];

describe("rebar surface import T1: new dictionary codes", () => {
  it("dictionary total pinned at 619 (596 + 23 rebar codes)", () => {
    expect(params.length).toBe(619);
  });

  it("each of the 23 new codes present with pinned name/unit", () => {
    expect(NEW_CODES.length).toBe(23);
    for (const [code, name, unit] of NEW_CODES) {
      const row = params.find((r) => r.code === code);
      expect(row, `${code} missing from dictionary`).toBeDefined();
      expect(row!.name, `${code} name`).toBe(name);
      expect(row!.unit, `${code} unit`).toBe(unit);
    }
  });

  it("new codes appear exactly once; all codes unique across dictionary", () => {
    for (const [code] of NEW_CODES) {
      const hits = params.filter((r) => r.code === code);
      expect(hits.length, `${code} must appear exactly once`).toBe(1);
    }
    const allCodes = params.map((r) => r.code as string);
    expect(new Set(allCodes).size).toBe(allCodes.length);
  });

  it("new rows key-aligned to existing 11-key row shape (IP-0597 anchor, no domain key)", () => {
    const anchorKeys = Object.keys(params.find((r) => r.code === "IP-0597")!).sort();
    expect(anchorKeys).toEqual(
      [
        "aliases",
        "canonical_name",
        "code",
        "created_at",
        "method_text",
        "name",
        "raw_name",
        "sort_order",
        "source_type",
        "unit",
        "updated_at",
      ].sort(),
    );
    for (const [code] of NEW_CODES) {
      const row = params.find((r) => r.code === code);
      expect(row, `${code} row missing`).toBeDefined();
      expect(Object.keys(row!).sort(), `${code} key shape`).toEqual(anchorKeys);
    }
  });

  it("new rows sort_order = tail max+10 stepping +10 (607..827), numeric, strictly increasing", () => {
    const tailMaxBefore = 597; // 实测 append 前字典 sort_order max（IP-0597）
    for (const allRows of [params]) {
      const others = allRows.filter((r) => !NEW_CODES.some(([c]) => c === r.code));
      const existingMax = Math.max(...others.map((r) => r.sort_order as number));
      expect(existingMax, "pre-existing sort_order tail").toBe(tailMaxBefore);
    }
    let expected = tailMaxBefore + 10;
    for (const [code] of NEW_CODES) {
      const row = params.find((r) => r.code === code)!;
      expect(row.sort_order, `${code} sort_order`).toBe(expected);
      expect(typeof row.sort_order, `${code} sort_order numeric`).toBe("number");
      expected += 10;
    }
    expect(expected).toBe(837); // 607 + 23*10 终值哨兵
  });
});
