// 水泥组三部标准导面批 T1 护栏（2026-11-16）。
// 封两新字典码的形状与唯一性：IP-0596 水溶性铬（Ⅵ）/ IP-0597 白度，
// 外加字典总数 596 钉死。先红后绿：shared 字典 append 之前本测试必红。
// 行形状逐键对齐批 200 行（IP-0590~0595）：code/name/raw_name/canonical_name/
// method_text/aliases/unit/source_type/sort_order/created_at/updated_at。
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

  it("dictionary total pinned at 596 (594 + IP-0596 + IP-0597)", () => {
    expect(params.length).toBe(596);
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
