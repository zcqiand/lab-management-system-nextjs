// GB/T 11945-2019（蒸压灰砂实心砖和实心砌块）tech-req 导入批护栏（2026-11-20 批R8）。
// 净导入面 5 行：表3 强度等级平均值行×5——IP-0055 抗压强度，grade 键=MU 值
// （GB 175-2023/R5/R6 MU 先例），min=30/25/20/15/10；表3 块 clause_id=表3/pg=5。
// 同表行单个最小值（25.5/21.2/17.0/12.8/8.5）不属本批：单码双维撞 8 键 PK，
// 立码候选（同 65①/66① 形——挂账 69①）。
// 先红后绿：shared 种子 append 前天然真红（种子零 11945 行）——守卫先行落红，
// gate --only L4 取红证据正门消费。锚纪律：禁 clause_id 直取，11945 表3 det 框
// 管道行无数据行（仅表头），数据行全在 OCR 文本框行——行锚=文本框行全串剥空白
// （MU30≥30.0≥25.5 形），块标题锚+表头「平均值/单个最小值」双证（11945 用词
// 「单个」异于 21144「单块」），candidates 由
// _work/import-r8-techreq.py 产出（锚自审计全绿，5 HIGH）。语料 standard_no 与
// 在册码 GB/T 11945-2019 同形（无历史编号映射）。
// 定性不导面（挂账另批，账 69）：①单个最小值立码候选 ②碳化系数 ≥0.85（字典无码，
// IP-0478 语义不同）③软化系数 ≥0.85（IP-0578 在册未绑）④吸水率 ≤12%（IP-0059
// junction 在未绑）⑤线性干燥收缩率 ≤0.050%（字典无码）⑥表4 抗冻性（D15/D50 值面
// OCR 空+码不在链+D 分档）⑦表1/表2/表5-6 非检验参数面定性关闭 ⑧放射性 IP-0062 未绑。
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

const STD = "GB/T 11945-2019";
const OBJ = "OBJ-SP01-P4";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB/T 11945-2019 tech-req 批护栏", () => {
  it("恰 5 行（净导入面钉死：表3 五级平均值行；单个最小值双维/OCR 阻塞/无码面不导）", () => {
    expect(rows.length).toBe(5);
  });

  it("grade 面=[MU10..MU30]（R5/R6 强度等级键先例）+ min_value 面钉死", () => {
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

  it("MU30 平均值 ≥30 MPa（表3 pg5，文本框行串锚；单个最小值 ≥25.5 留挂账 69①）", () => {
    const r = rows.find((x) => x.grade === "MU30");
    expect(r, "MU30 row missing").toBeDefined();
    expect(r!.inspection_parameter_code).toBe("IP-0055");
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBe(30);
    expect(r!.max_value).toBeNull();
    expect(r!.expression).toBe("≥30");
    expect(r!.unit).toBe("MPa");
    expect(r!.comparison).toBe("≥");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("表3");
    expect(r!.source_page).toBe(5);
    expect(typeof r!.source_hash).toBe("string");
    expect(r!.remark).toContain("挂账 69①");
    for (const k of ["brand", "model", "spec", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("MU25-MU10 逐级形状钉（expression/unit/comparison/clause/page）", () => {
    for (const [grade, min, expr] of [
      ["MU25", 25, "≥25"],
      ["MU20", 20, "≥20"],
      ["MU25", 25, "≥25"],
      ["MU20", 20, "≥20"],
      ["MU15", 15, "≥15"],
      ["MU10", 10, "≥10"],
    ] as const) {
      const r = rows.find((x) => x.grade === grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.inspection_parameter_code).toBe("IP-0055");
      expect(r!.min_value).toBe(min);
      expect(r!.expression).toBe(expr);
      expect(r!.unit).toBe("MPa");
      expect(r!.comparison).toBe("≥");
      expect(r!.clause).toBe("表3");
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

  it("五行同源（同 source_hash——同表3 语料块文本框行串锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
