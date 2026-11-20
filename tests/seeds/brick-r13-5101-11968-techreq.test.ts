// 批R13（2026-11-21）双标同批 tech-req 首入库护栏：GB/T 5101-2017（烧结普通砖）
// + GB/T 11968-2020（蒸压加气混凝土砌块），brick 域（R5 13544 先例同域）。
// 净导入面 21 行：
//   5101 表3 强度等级×5（IP-0055 grade=MU30~MU10 平均值列 ≥30/25/20/15/10 MPa；
//     fk 标准值列 22/18/14/10/6.5 单码双维挂账 13544 R5 先例同族）；
//   11968 表4 A 级×5（IP-0055 grade=A1.5~A5.0 平均值列 ≥1.5/2.0/2.5/3.5/5.0；
//     最小值列 1.2/1.7/2.1/3.0/4.2 挂账同族）；表4 B 级×5（IP-0189 grade=B03~B07
//     干密度 ≤350/450/550/650/750 kg/m³）；表6 导热系数×5（IP-0327 B03~B07
//     ≤0.10~0.18 W/(m·K)，junction P4×IP-0327 本批人批补绑定）；§6.4 干燥收缩
//     ×1（IP-0639 本批人批立码+绑定，≤0.50 mm/m）。
// 置信面 HIGH×5（表6 pipe 直锚）+MED×16（符号归一/副列挂账/符号损形/text 层锚，
// 2026-11-20 人批三答：双标同批/6.4 立码/补绑定）。
// 先红后绿：本测试先于 --write 落盘，tech-req 21 行未进种子时天然红（红证据在案）。
// 锚纪律：块标题锚+pipe 层串锚+行串锚（块内唯一+全语料唯一双查；反斜杠锚 \350
// 走 chr(92) 落盘——bash 吞字符指纹 2026-11-18 批R3 在册）；candidates 由
// _work/import-r13-techreq.py 产出（锚自审计全绿，机械门 dry-run 21/0/0）。
// 定性不导面（挂账另批）：fk/最小值副列（单码双维族）、5101 表4 抗风化 4 维交错、
// 表1 ± 区间、11968 表5 抗冻损形/表3 外观错位/表2 ± 区间/表A.1 缺值、
// GB 8076-2008 全标（表1 宽变体矩阵 OCR 列错位=账 74① 同族，净面≈0）。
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

const stdParams = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_standard_parameters.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const S5101 = "GB/T 5101-2017";
const S11968 = "GB/T 11968-2020";
const OBJ = "OBJ-SP01-P4";
const rows5101 = techReqs.filter((r) => r.judgment_standard_code === S5101);
const rows11968 = techReqs.filter((r) => r.judgment_standard_code === S11968);
const by11968 = (param: string, grade: string) =>
  rows11968.find((r) => r.inspection_parameter_code === param && r.grade === grade);

describe("批R13 双标 tech-req 批护栏（GB/T 5101-2017 + GB/T 11968-2020）", () => {
  it("恰 21 行：5101×5 + 11968×16（净导入面钉死）", () => {
    expect(rows5101.length).toBe(5);
    expect(rows11968.length).toBe(16);
  });

  it("5101 表3：grade=MU30~MU10 + min_value=[30,25,20,15,10]（IP-0055 平均值列；fk 列挂账）", () => {
    expect(
      [...rows5101]
        .map((x) => x.grade)
        .sort()
        .reverse(),
    ).toEqual(["MU30", "MU25", "MU20", "MU15", "MU10"]);
    for (const [grade, min] of [
      ["MU30", 30],
      ["MU25", 25],
      ["MU20", 20],
      ["MU15", 15],
      ["MU10", 10],
    ] as const) {
      const r = rows5101.find((x) => x.grade === grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.inspection_parameter_code).toBe("IP-0055");
      expect(r!.inspection_object_code).toBe(OBJ);
      expect(r!.value_type).toBe("numeric");
      expect(r!.min_value).toBe(min);
      expect(r!.max_value).toBeNull();
      expect(r!.expression).toBe(`≥${min}`);
      expect(r!.unit).toBe("MPa");
      expect(r!.comparison).toBe("≥");
      expect(r!.judgment_mode).toBe("automatic");
      expect(r!.verification_status).toBe("verified");
      expect(r!.clause).toBe("表3");
      expect(r!.source_page).toBe(6);
      expect(typeof r!.source_hash).toBe("string");
      expect(r!.remark).toContain("fk");
      for (const k of ["brand", "model", "spec", "sieve"]) {
        expect(r![k], `${k} sentinel`).toBe("");
      }
    }
  });

  it("11968 表4 A 级：grade=A1.5~A5.0 + min_value=[1.5,2.0,2.5,3.5,5.0]（最小值列挂账；OCR > 归一记 remark）", () => {
    for (const [grade, min, page] of [
      ["A1.5", 1.5, 6],
      ["A2.0", 2.0, 6],
      ["A2.5", 2.5, 6],
      ["A3.5", 3.5, 6],
      ["A5.0", 5, 7],
    ] as const) {
      const r = by11968("IP-0055", grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.min_value).toBe(min);
      expect(r!.max_value).toBeNull();
      expect(r!.expression).toBe(`≥${min}`);
      expect(r!.unit).toBe("MPa");
      expect(r!.comparison).toBe("≥");
      expect(r!.clause).toBe("表4");
      expect(r!.source_page).toBe(page);
      expect(r!.remark).toContain("最小值");
    }
  });

  it("11968 表4 B 级干密度：grade=B03~B07 + max_value=[350,450,550,650,750]（IP-0189 ≤ kg/m³）", () => {
    for (const [grade, max, page] of [
      ["B03", 350, 6],
      ["B04", 450, 6],
      ["B05", 550, 6],
      ["B06", 650, 6],
      ["B07", 750, 7],
    ] as const) {
      const r = by11968("IP-0189", grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.min_value).toBeNull();
      expect(r!.max_value).toBe(max);
      expect(r!.expression).toBe(`≤${max}`);
      expect(r!.unit).toBe("kg/m³");
      expect(r!.comparison).toBe("≤");
      expect(r!.clause).toBe("表4");
      expect(r!.source_page).toBe(page);
    }
  });

  it("11968 表6 导热系数：grade=B03~B07 + max_value=[0.1,0.12,0.14,0.16,0.18]（IP-0327 ≤ W/(m·K)，HIGH pipe 直锚面）", () => {
    for (const [grade, max] of [
      ["B03", 0.1],
      ["B04", 0.12],
      ["B05", 0.14],
      ["B06", 0.16],
      ["B07", 0.18],
    ] as const) {
      const r = by11968("IP-0327", grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.min_value).toBeNull();
      expect(r!.max_value).toBe(max);
      expect(r!.expression).toBe(`≤${max}`);
      expect(r!.unit).toBe("W/(m·K)");
      expect(r!.comparison).toBe("≤");
      expect(r!.clause).toBe("表6");
      expect(r!.source_page).toBe(7);
    }
  });

  it("11968 §6.4 干燥收缩：IP-0639（本批人批立码）grade='' + max 0.5 mm/m ≤（text 层行串锚）", () => {
    const r = rows11968.find((x) => x.inspection_parameter_code === "IP-0639");
    expect(r, "6.4 row missing").toBeDefined();
    expect(r!.grade).toBe("");
    expect(r!.min_value).toBeNull();
    expect(r!.max_value).toBe(0.5);
    expect(r!.expression).toBe("≤0.5");
    expect(r!.unit).toBe("mm/m");
    expect(r!.comparison).toBe("≤");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("6.4");
    expect(r!.source_page).toBe(7);
    expect(r!.remark).toContain("IP-0639");
  });

  it("IP-0639 立码核证（字典）+ P4 junction×2（IP-0327 人批补/IP-0639 立码补）+ std-bind 核证", () => {
    const ip = params.find((x) => x.code === "IP-0639");
    expect(ip, "IP-0639 missing").toBeDefined();
    expect(ip!.name).toBe("干燥收缩值");
    expect(ip!.unit).toBe("mm/m");
    const junc = (code: string) =>
      objParams.some(
        (x) => x.inspection_object_code === OBJ && x.inspection_parameter_code === code,
      );
    expect(junc("IP-0327")).toBe(true);
    expect(junc("IP-0639")).toBe(true);
    expect(
      stdParams.some(
        (x) =>
          x.inspection_standard_code === S11968 &&
          x.inspection_parameter_code === "IP-0639",
      ),
    ).toBe(true);
  });

  it("8 键唯一：批内无撞 + 与全库零撞", () => {
    const key = (r: Record<string, unknown>) =>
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
    const batchKeys = [...rows5101, ...rows11968].map(key);
    expect(batchKeys.length).toBe(21);
    expect(new Set(batchKeys).size).toBe(21);
    const allKeys = new Set(techReqs.map(key));
    expect(allKeys.size).toBe(techReqs.length);
  });

  it("source_hash 恰五组（5101 表3 / 11968 表4 pg6 / 表4(续) pg7 / 表6 / 6.4）", () => {
    const h5101 = new Set(rows5101.map((x) => x.source_hash));
    expect(h5101.size).toBe(1);
    const all = new Set([...rows5101, ...rows11968].map((x) => x.source_hash));
    expect(all.size).toBe(5);
    // 表4 pg6：A1.5~A3.5 + B03~B06 同块；表4(续) pg7：A5.0 + B07 同块
    const pg6 = by11968("IP-0055", "A1.5")!.source_hash;
    expect(by11968("IP-0189", "B06")!.source_hash).toBe(pg6);
    const pg7 = by11968("IP-0055", "A5.0")!.source_hash;
    expect(by11968("IP-0189", "B07")!.source_hash).toBe(pg7);
    expect(pg6).not.toBe(pg7);
  });
});
