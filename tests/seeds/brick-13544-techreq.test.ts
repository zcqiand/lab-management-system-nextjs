// GB/T 13544-2011（烧结多孔砖域）tech-req 导入批护栏（2026-11-19）。
// 净导入面 5 行：表4 强度等级平均值行×5——IP-0055 抗压强度，grade 键=MU 值
// （GB 175-2023 grade=42.5 强度等级先例），min=10.0/15.0/20.0/25.0/30.0。
// 同表行标准值 fk（22.0/18.0/14.0/10.0/6.5）不属本批：单码双维撞 8 键 PK，
// 立码「抗压强度标准值」人批候选（175 龄期进参数名先例——挂账另批）。
// 先红后绿：shared 种子 append  shared 种子 stash 后跑 gate L4 取红证据，
// 正门消费——批R3/批R4 stash 取证流程。锚纪律：禁 clause_id 直取，表4 始标题锚
// + 行全串文本双证 + 表头取列方向锚，candidates 由 _work/import-r5-techreq.py
// 产出（锚自审计全绿，5 HIGH）。语料编号 GB 13544-2011→在册码 GB/T 13544-2011
// 映射在审计钉死。
// 定性不导面（挂账另批，账 65）：fk 立码候选、calc 式(1) OCR 碎/式(2) 依赖立码、
// 放射性 IP-0062 junction 缺、表6 抗风化 OCR 损（IP-0059 在链）、表3 密度 OCR 损
// +区间值（IP-0189 在链）、表1 尺寸偏差码不在链、表5 孔洞率码不在链、
// 泛霜/石灰爆裂/冻融 prose 定性面。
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

const STD = "GB/T 13544-2011";
const OBJ = "OBJ-SP01-P4";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB/T 13544-2011 tech-req 批护栏", () => {
  it("恰 5 行（净导入面钉死：表4 强度等级平均值行×5；fk 双维/OCR 阻塞/无码面不导）", () => {
    expect(rows.length).toBe(5);
  });

  it("grade 面=[MU10, MU15, MU20, MU25, MU30]（175 强度等级键先例）+ min_value 面钉死", () => {
    expect([...rows].map((x) => x.grade).sort()).toEqual([
      "MU10",
      "MU15",
      "MU20",
      "MU25",
      "MU30",
    ]);
    expect(
      [...rows].map((x) => x.min_value).sort((a, b) => Number(a) - Number(b)),
    ).toEqual([10, 15, 20, 25, 30]);
  });

  it("MU30 平均值 ≥30.0 MPa（表4 pg5，OCR「30. 0」空格归一；fk=22.0 留挂账）", () => {
    const r = rows.find((x) => x.grade === "MU30");
    expect(r, "MU30 row missing").toBeDefined();
    expect(r!.inspection_parameter_code).toBe("IP-0055");
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBe(30);
    expect(r!.max_value).toBeNull();
    expect(r!.expression).toBe("≥30.0");
    expect(r!.unit).toBe("MPa");
    expect(r!.comparison).toBe("≥");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("表4");
    expect(r!.source_page).toBe(5);
    expect(typeof r!.source_hash).toBe("string");
    expect(r!.remark).toContain("fk");
    for (const k of ["brand", "model", "spec", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("MU25/MU20/MU15/MU10 逐级形状钉（expression/unit/comparison/clause/page）", () => {
    for (const [grade, min, expr] of [
      ["MU25", 25, "≥25.0"],
      ["MU20", 20, "≥20.0"],
      ["MU15", 15, "≥15.0"],
      ["MU10", 10, "≥10.0"],
    ] as const) {
      const r = rows.find((x) => x.grade === grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.inspection_parameter_code).toBe("IP-0055");
      expect(r!.min_value).toBe(min);
      expect(r!.expression).toBe(expr);
      expect(r!.unit).toBe("MPa");
      expect(r!.comparison).toBe("≥");
      expect(r!.clause).toBe("表4");
      expect(r!.source_page).toBe(5);
    }
  });

  it("8 键唯一：批内 (obj,param,std,grade) 无撞 + 与全库零撞", () => {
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
    const batchKeys = rows.map(key);
    expect(new Set(batchKeys).size).toBe(batchKeys.length);
    const allKeys = new Set(techReqs.map(key));
    expect(allKeys.size).toBe(techReqs.length);
  });

  it("五行同源（同 source_hash——同一表4 语料块全串锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
