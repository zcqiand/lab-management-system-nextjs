// GB/T 21144-2023（混凝土实心砖域）tech-req 导入批护栏（2026-11-19 scoping / 2026-11-20 入库）。
// 净导入面 8 行：表4 强度等级平均值行×8——IP-0055 抗压强度，grade 键=MU 值
// （GB 175-2023 grade=42.5 / 批R5 13544 MU 先例），min=40/35/30/25/20/15/10/7.5。
// 同表行单块最小值（35/30/26/21/16/12/8/6）不属本批：单码双维撞 8 键 PK，
// 立码候选（同 13544 fk 形——挂账 66①）。
// 先红后绿：shared 种子 append  shared 种子 stash 后跑 gate --only L4 取红证据，
// 正门消费——批R3/R4/R5 stash 取证流程。锚纪律：禁 clause_id 直取，21144 表4 det 框
// 管道行无数据行（仅表头），数据行全在 OCR 文本框行——行锚=文本框行全串剥空白
// （MU40≥40.0≥35.0 形），块标题锚+表头「平均值/单块最小值」双证，candidates 由
// _work/import-r6-techreq.py 产出（锚自审计全绿，8 HIGH）。语料 standard_no 与
// 在册码 GB/T 21144-2023 同形（无 13544 式历史编号映射）。
// 定性不导面（挂账另批，账 66）：单块最小值立码候选、碳化系数 ≥0.85（字典无码）、
// 软化系数 ≥0.85（IP-0578 在册未绑）、放射性 IP-0062 未绑 21144、表3 密度等级
// （IP-0074 不在 P4 对象链+OCR 丢级名）、表5 吸水率（IP-0059 未绑+OCR 反转+< 归一）、
// 表6 干燥收缩 OCR 乱、表7 抗冻性（码不在链+F 分档）。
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

const STD = "GB/T 21144-2023";
const OBJ = "OBJ-SP01-P4";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB/T 21144-2023 tech-req 批护栏", () => {
  it("恰 8 行（净导入面钉死：表4 八级平均值行；单块最小值双维/OCR 阻塞/无码面不导）", () => {
    expect(rows.length).toBe(8);
  });

  it("grade 面=[MU7.5, MU10, MU15, MU20, MU25, MU30, MU35, MU40]（175/13544 强度等级键先例）+ min_value 面钉死", () => {
    expect([...rows].map((x) => x.grade).sort()).toEqual([
      "MU10",
      "MU15",
      "MU20",
      "MU25",
      "MU30",
      "MU35",
      "MU40",
      "MU7.5",
    ]);
    expect(
      [...rows].map((x) => x.min_value).sort((a, b) => Number(a) - Number(b)),
    ).toEqual([7.5, 10, 15, 20, 25, 30, 35, 40]);
  });

  it("MU40 平均值 ≥40 MPa（表4 pg6，文本框行串锚；单块最小值 ≥35 留挂账 66①）", () => {
    const r = rows.find((x) => x.grade === "MU40");
    expect(r, "MU40 row missing").toBeDefined();
    expect(r!.inspection_parameter_code).toBe("IP-0055");
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBe(40);
    expect(r!.max_value).toBeNull();
    expect(r!.expression).toBe("≥40");
    expect(r!.unit).toBe("MPa");
    expect(r!.comparison).toBe("≥");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("表4");
    expect(r!.source_page).toBe(6);
    expect(typeof r!.source_hash).toBe("string");
    expect(r!.remark).toContain("挂账 66①");
    for (const k of ["brand", "model", "spec", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("MU35-MU7.5 逐级形状钉（expression/unit/comparison/clause/page）", () => {
    for (const [grade, min, expr] of [
      ["MU35", 35, "≥35"],
      ["MU30", 30, "≥30"],
      ["MU25", 25, "≥25"],
      ["MU20", 20, "≥20"],
      ["MU15", 15, "≥15"],
      ["MU10", 10, "≥10"],
      ["MU7.5", 7.5, "≥7.5"],
    ] as const) {
      const r = rows.find((x) => x.grade === grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.inspection_parameter_code).toBe("IP-0055");
      expect(r!.min_value).toBe(min);
      expect(r!.expression).toBe(expr);
      expect(r!.unit).toBe("MPa");
      expect(r!.comparison).toBe("≥");
      expect(r!.clause).toBe("表4");
      expect(r!.source_page).toBe(6);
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

  it("八行同源（同 source_hash——同表4 语料块文本框行串锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
