// JC/T 600-2010 龄期进参数名迁移护栏（人批 2026-11-15）。
// 迁移语义：强度面 16 行由「泛龄期码（IP-0055 抗压 / IP-0056 抗折）+spec=3d|28d」
// 原地改写为龄期码（IP-0556 3d抗压 / IP-0558 28d抗压 / IP-0555 3d抗折 / IP-0557 28d抗折），
// spec 清空，绑定面 (JC/T 600-2010, IP-0055/0056) 删、(…, IP-0555~0558) 增。
// 本测试封三件事：
// 1) JC/T 600 语境 16 行终态钉死（残留零 / 行数 4×4 / spec 清空 / sort_order 原地 / 16 值逐值 / remark 迁移注记）；
// 2) 泛码零误伤——其他标准（含 GB/T 50081-2019）的 IP-0055/0056 行数迁移前后不变；
// 3) 绑定面 2→4 与 8 键批内唯一。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

type Row = Record<string, unknown>;

const techReq = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_technical_requirements.json"),
    "utf8",
  ),
) as Row[];
const stdParams = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_standard_parameters.json"),
    "utf8",
  ),
) as Row[];

const JCT = "JC/T 600-2010";
const AGE_CODES = ["IP-0555", "IP-0556", "IP-0557", "IP-0558"];
const GENERIC_CODES = ["IP-0055", "IP-0056"];

const jctRows = techReq.filter((r) => r.judgment_standard_code === JCT);
const jctStrength = jctRows.filter((r) =>
  [...GENERIC_CODES, ...AGE_CODES].includes(r.inspection_parameter_code as string),
);

// 逐值基准（brief 断言 4 唯一真源）：brand → { 3d抗压, 28d抗压, 3d抗折, 28d抗折 }
const VALUE_BASELINE: Record<string, Record<string, number>> = {
  "32.5": { "IP-0556": 11, "IP-0558": 32.5, "IP-0555": 2.5, "IP-0557": 5.5 },
  "32.5R": { "IP-0556": 16, "IP-0558": 32.5, "IP-0555": 3.5, "IP-0557": 5.5 },
  "42.5": { "IP-0556": 16, "IP-0558": 42.5, "IP-0555": 3.5, "IP-0557": 6.5 },
  "42.5R": { "IP-0556": 21, "IP-0558": 42.5, "IP-0555": 4.0, "IP-0557": 6.5 },
};

describe("JC/T 600-2010 age-in-parameter-name migration", () => {
  it("1. no residual generic age codes (IP-0055/IP-0056) in JC/T 600-2010 tech-req rows", () => {
    const residual = jctRows.filter((r) =>
      GENERIC_CODES.includes(r.inspection_parameter_code as string),
    );
    expect(residual).toEqual([]);
  });

  it("2. JC/T 600-2010 x age-code rows: IP-0555/0556/0557/0558 = 4 each", () => {
    for (const code of AGE_CODES) {
      const rows = jctRows.filter((r) => r.inspection_parameter_code === code);
      expect(rows.length, `${code} should have 4 rows`).toBe(4);
    }
    expect(jctStrength.length).toBe(16);
  });

  it("3. all 16 rows spec='' and sort_order set unchanged (374..524 step 10, in-place rewrite)", () => {
    for (const r of jctStrength) expect(r.spec).toBe("");
    const sorts = jctStrength.map((r) => r.sort_order as number).sort((a, b) => a - b);
    expect(sorts).toEqual([
      374, 384, 394, 404, 414, 424, 434, 444, 454, 464, 474, 484, 494, 504, 514, 524,
    ]);
  });

  it("4. all 16 min_values pinned to the JC/T 600-2010 Table-1 baseline per brand", () => {
    for (const [brand, byCode] of Object.entries(VALUE_BASELINE)) {
      for (const [code, min] of Object.entries(byCode)) {
        const row = jctStrength.find(
          (r) => r.brand === brand && r.inspection_parameter_code === code,
        );
        expect(row, `${brand} x ${code} row missing`).toBeDefined();
        expect(row!.min_value, `${brand} x ${code} min_value`).toBe(min);
      }
    }
  });

  it("5. all 16 rows carry the migration remark marker", () => {
    for (const r of jctStrength) {
      expect(String(r.remark)).toContain("龄期进参数名迁移批 2026-11-15");
    }
  });

  it("6. generic codes elsewhere pinned: other-standard IP-0055/0056 = 50081×1 + 批R5 13544×5 + 批R6 21144×8 + 批R8 11945×5 + 批R9 25779×3 + 批R12 25181×7 + 批R16 13545×4+26538×5（批R19 废止退役 −2）", () => {
    const otherTechReq = techReq.filter(
      (r) =>
        GENERIC_CODES.includes(r.inspection_parameter_code as string) &&
        r.judgment_standard_code !== JCT,
    );
    expect(otherTechReq.length).toBe(48); // baseline 1（GB/T 50081-2019）+ 批R5 13544×5 + 批R6 21144×8 + 批R8 11945×5（表3 五级平均值行，grade=MU 键）+ 批R9 25779×3（表4 三级平均值行，grade=MU 键）+ 批R12 25181×7（表6 抗压强度行，grade=M 键，28d 龄期记 remark）+ 批R13 5101×5（表3 MU 级平均值行）+11968×5（表4 A 级平均值行）+ 批R16 13545×4（表3 四级，grade=MU 键）+26538×5（表3 五级，grade=MU 键）
    const gb50081 = otherTechReq.filter(
      (r) => r.judgment_standard_code === "GB/T 50081-2019",
    );
    expect(gb50081.length).toBe(1);
    expect(gb50081[0]!.spec).toBe("");

    const otherBind = stdParams.filter(
      (r) =>
        GENERIC_CODES.includes(r.inspection_parameter_code as string) &&
        r.inspection_standard_code !== JCT,
    );
    expect(otherBind.length).toBe(36); // pre-migration 38 − 批R19 废止退役 2（Q/ZTG/T/ZBTA generic 码 junction 行）
  });

  it("7. binding surface: (JC/T 600-2010, IP-0055/0056) gone; (JC/T 600-2010, IP-0555~0558) present", () => {
    for (const code of GENERIC_CODES) {
      expect(
        stdParams.some(
          (r) =>
            r.inspection_standard_code === JCT && r.inspection_parameter_code === code,
        ),
        `binding (${JCT}, ${code}) should be removed`,
      ).toBe(false);
    }
    for (const code of AGE_CODES) {
      expect(
        stdParams.some(
          (r) =>
            r.inspection_standard_code === JCT && r.inspection_parameter_code === code,
        ),
        `binding (${JCT}, ${code}) should exist`,
      ).toBe(true);
    }
  });

  it("8. 8-key composite unique across full JC/T 600-2010 tech-req row set", () => {
    const keys = jctRows.map((r) =>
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
    expect(new Set(keys).size).toBe(keys.length);
  });
});
