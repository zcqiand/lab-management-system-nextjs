// 批R25（2026-11-27）JG/T 494-2016 建筑及市政工程用净化海砂 tech-req 导面批
// 护栏——挂账 89 收口。五项人裁：①域归属=骨料族·域键 concrete（复用
// OBJ-SP01-P3-细骨料链）②表1 级配区间行随批展开 18 行（3 区×6 筛孔，
// 语料区间记法 max～min 倒序→入库 min~max）③表5 纳入本批（表观密度/
// 松散堆积密度/空隙率 3 行，表无类别列 grade=""）④泥块含量只导 Ⅰ类 <0.5
// 一行（Ⅱ类列 OCR 缺失，禁按记忆补）⑤云母含量立码 IP-0680（params 行+
// junction 行随批另写）。
// 净导入面 34 行：
//   表1 级配 18 区间行（IP-0577，grade 1区/2区/3区 × sieve 4.75mm~150μm）
//   5.1 prose Ⅱ类 4.75mm=0 行（grade=Ⅱ类 sieve=4.75mm ≤0，人裁②随批展开）
//   表2 含泥量 Ⅰ/Ⅱ（IP-0171 ≤1.0/≤2.0）+ 泥块 Ⅰ（IP-0172 ≤0.5，Ⅱ OCR 缺失
//     只导一行——2026-11-27 人裁④，单值行纪律首例）
//   表3 有机物 eq「合格」（IP-0184 string，GB 175 IP-0552 先例）+ 云母 Ⅰ/Ⅱ
//     （IP-0680 新码 ≤1.0/≤2.0）+ 轻物质（IP-0183 ≤1.0）+ 硫化物及硫酸盐
//     （IP-0182 ≤0.5）+ 氯化物 Ⅰ/Ⅱ（IP-0004 ≤0.003/≤0.005）+ 贝壳
//     （IP-0185 ≤5.0）
//   表4 质量损失（IP-0175 ≤8.0）
//   5.5 内嵌表5 表观密度（IP-0177 ≥2500）/松散堆积密度（IP-0178 ≥1400）/
//     空隙率（IP-0179 ≤44），grade=""
// 锚纪律：禁 clause_id 直取，34 行均块标题锚+行串剥空白唯一+全语料唯一三证；
// 表值归一纪律：/<0.5、缺符归一 ≤；千位空格归一；kg/m² 上标错读按字典 kg/m³。
// 先红后绿：本测试先于 --write 落盘，34 行未进种子时天然红（红证据在案）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (at: string) => resolve(HERE, "../..", at);

const techReqs = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_technical_requirements.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const params = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_parameters.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const objParams = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_object_parameters.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const standards = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_standards.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const S494 = "JG/T 494-2016";
const OBJ = "OBJ-SP01-P3-细骨料";
const rows = techReqs.filter((r) => r.judgment_standard_code === S494);

describe("批R25 JG/T 494-2016 tech-req 34 行面护栏", () => {
  it("total=34 全 OBJ-SP01-P3-细骨料", () => {
    expect(rows.length).toBe(34);
    for (const r of rows) {
      expect(r.inspection_object_code).toBe(OBJ);
    }
  });

  it("standards 在册：JG/T 494-2016 一行", () => {
    const hits = standards.filter((s) => s.code === S494);
    expect(hits.length).toBe(1);
  });

  it("IP-0577 级配区间行 18：grade×sieve 全组合 cmp=range", () => {
    const g = rows.filter((r) => r.inspection_parameter_code === "IP-0577");
    expect(g.length).toBe(19);
    const range = g.filter((r) => r.comparison === "range");
    expect(range.length).toBe(18);
    const grades = ["1区", "2区", "3区"];
    const sieves = ["4.75mm", "2.36mm", "1.18mm", "600μm", "300μm", "150μm"];
    let combos = 0;
    for (const grade of grades) {
      for (const sieve of sieves) {
        const hit = range.filter((r) => r.grade === grade && r.sieve === sieve);
        expect(hit.length, `${grade}×${sieve}`).toBe(1);
        expect(typeof hit[0]!.min_value).toBe("number");
        expect(typeof hit[0]!.max_value).toBe("number");
        expect(hit[0]!.max_value as number).toBeGreaterThanOrEqual(
          hit[0]!.min_value as number,
        );
        expect(hit[0]!.unit).toBe("%");
        combos++;
      }
    }
    expect(combos).toBe(18);
    // prose Ⅱ类 4.75mm=0 行（人裁②随批展开）
    const prose = g.filter((r) => r.comparison === "≤");
    expect(prose.length).toBe(1);
    expect(prose[0]!.grade).toBe("Ⅱ类");
    expect(prose[0]!.sieve).toBe("4.75mm");
    expect(prose[0]!.max_value).toBe(0);
  });

  it("表2/3/4/5 行面逐行钉死", () => {
    const pick = (param: string, grade: string, clause: string) =>
      rows.filter(
        (r) =>
          r.inspection_parameter_code === param &&
          r.grade === grade &&
          r.clause === clause,
      );
    // 表2：含泥量 Ⅰ/Ⅱ + 泥块 Ⅰ（Ⅱ OCR 缺失只导一行，2026-11-27 人裁④）
    expect(pick("IP-0171", "Ⅰ类", "表2").length).toBe(1);
    expect(pick("IP-0171", "Ⅱ类", "表2").length).toBe(1);
    expect(pick("IP-0172", "Ⅰ类", "表2").length).toBe(1);
    expect(pick("IP-0172", "Ⅱ类", "表2").length).toBe(0);
    const clay1 = pick("IP-0171", "Ⅰ类", "表2")[0]!;
    expect(clay1.comparison).toBe("≤");
    expect(clay1.max_value).toBe(1.0);
    const clay2 = pick("IP-0171", "Ⅱ类", "表2")[0]!;
    expect(clay2.comparison).toBe("≤");
    expect(clay2.max_value).toBe(2.0);
    const lump = pick("IP-0172", "Ⅰ类", "表2")[0]!;
    expect(lump.comparison).toBe("≤");
    expect(lump.max_value).toBe(0.5);
    // 表3：有机物 eq string + 云母×2 + 轻物质 + 硫化物 + 氯化物×2 + 贝壳
    expect(pick("IP-0184", "Ⅰ类", "表3").length).toBe(1);
    const organic = pick("IP-0184", "Ⅰ类", "表3")[0]!;
    expect(organic.value_type).toBe("string");
    expect(organic.comparison).toBe("eq");
    expect(organic.target_value).toBe("合格");
    expect(pick("IP-0680", "Ⅰ类", "表3").length).toBe(1);
    expect(pick("IP-0680", "Ⅱ类", "表3").length).toBe(1);
    const mica1 = pick("IP-0680", "Ⅰ类", "表3")[0]!;
    expect(mica1.comparison).toBe("≤");
    expect(mica1.max_value).toBe(1.0);
    const mica2 = pick("IP-0680", "Ⅱ类", "表3")[0]!;
    expect(mica2.comparison).toBe("≤");
    expect(mica2.max_value).toBe(2.0);
    const light = pick("IP-0183", "Ⅰ类", "表3")[0]!;
    expect(light.comparison).toBe("≤");
    expect(light.max_value).toBe(1.0);
    const sulfate = pick("IP-0182", "Ⅰ类", "表3")[0]!;
    expect(sulfate.comparison).toBe("≤");
    expect(sulfate.max_value).toBe(0.5);
    const chl1 = pick("IP-0004", "Ⅰ类", "表3")[0]!;
    expect(chl1.comparison).toBe("≤");
    expect(chl1.max_value).toBe(0.003);
    const chl2 = pick("IP-0004", "Ⅱ类", "表3")[0]!;
    expect(chl2.comparison).toBe("≤");
    expect(chl2.max_value).toBe(0.005);
    const shell = pick("IP-0185", "Ⅰ类", "表3")[0]!;
    expect(shell.comparison).toBe("≤");
    expect(shell.max_value).toBe(5.0);
    const mass = pick("IP-0175", "Ⅰ类", "表4")[0]!;
    expect(mass.comparison).toBe("≤");
    expect(mass.max_value).toBe(8.0);
    // 表5（5.5 内嵌，无类别列 grade=""）
    const t5 = rows.filter((r) => r.clause === "5.5(表5)");
    expect(t5.length).toBe(3);
    const dens = t5.filter((r) => r.inspection_parameter_code === "IP-0177")[0]!;
    expect(dens.comparison).toBe("≥");
    expect(dens.min_value).toBe(2500);
    expect(dens.unit).toBe("kg/m³");
    const loose = t5.filter((r) => r.inspection_parameter_code === "IP-0178")[0]!;
    expect(loose.comparison).toBe("≥");
    expect(loose.min_value).toBe(1400);
    expect(loose.unit).toBe("kg/m³");
    const voidRatio = t5.filter((r) => r.inspection_parameter_code === "IP-0179")[0]!;
    expect(voidRatio.comparison).toBe("≤");
    expect(voidRatio.max_value).toBe(44);
    expect(voidRatio.unit).toBe("%");
    for (const r of t5) {
      expect(r.grade).toBe("");
    }
  });

  it("IP-0680 云母含量新码在册（params 行 + P3-细骨料 junction 行，人裁⑤）", () => {
    const hits = params.filter((p) => p.code === "IP-0680");
    expect(hits.length).toBe(1);
    const p = hits[0]!;
    expect(p.name).toBe("云母含量");
    expect(p.unit).toBe("%");
    expect(p.sort_order).toBe(680);
    const jp = objParams.filter(
      (o) =>
        o.inspection_parameter_code === "IP-0680" && o.inspection_object_code === OBJ,
    );
    expect(jp.length).toBe(1);
  });

  it("IP-0178/0179 junction 缺位=挂账候选不本批补（IP-0177 junction 批AG 已在不在缺席面）", () => {
    // IP-0177 junction 批AG（14685-2022 表观密度）已挂 P3-细骨料，故缺席面只 0178/0179
    expect(
      objParams.filter(
        (o) =>
          o.inspection_parameter_code === "IP-0177" && o.inspection_object_code === OBJ,
      ).length,
      "IP-0177 junction 批AG 已在",
    ).toBe(1);
    for (const code of ["IP-0178", "IP-0179"]) {
      const jp = objParams.filter(
        (o) => o.inspection_parameter_code === code && o.inspection_object_code === OBJ,
      );
      expect(jp.length, `${code} junction 不本批补（挂账）`).toBe(0);
    }
  });
});
