// GB 25779-2010（承重混凝土多孔砖）tech-req 导入批护栏（2026-11-20 批R9）。
// 净导入面 3 行：表4 抗压强度平均值行×3——IP-0055 抗压强度，grade 键=MU 值
// （175/R5/R6/R8 MU 先例），min=25/20/15；表4 块 clause_id=表4/pg=6。
// 同表行单块最小值（20.0/16.0/12.0）不属本批：单码双维撞 8 键 PK，
// 立码候选（同 65①/66①/69① 形——挂账 71①）。
// 先红后绿：shared 种子 append 前天然真红（种子零 25779 行）——守卫先行落红，
// gate --only L4 取红证据正门消费。锚纪律：禁 clause_id 直取，25779 表4 与
// 11945 表3 反形——det 框管道行带数据行（|MU15|15.0|12.0|），文本框行双证同值；
// 行锚=文本框行全串剥空白（MU2525.020.0 形），块标题锚「表4抗压强度」+表头
// 「平均值不小于/单块最小值不小于」双证（25779 用词「单块」同 21144、异于
// 11945「单个」），candidates 由 _work/import-r9-techreq.py 产出（锚自审计全绿，
// 3 HIGH）。**历史编号映射**：语料 standard_no=「GB 25779-2010」（封面 GB 形）
// 映射在册码「GB/T 25779 - 2010」（带空格，消费面绑定/object_standards 同形）——
// tech-req 行 judgment_standard_code 用在册码，名称全等+active 双证。
// 定性不导面（挂账另批，账 71）：①单块最小值立码候选 ②碳化系数 ≥0.85（字典无码）
// ③软化系数 ≥0.85（IP-0578 在册未绑）④最大吸水率 ≤12%（IP-0059 在册未绑）
// ⑤孔洞率 25%~35%+外壁/肋厚（字典无码）⑥在册码 GB/T 异形（数据治理候选）
// ⑦表5 相对含水率/干燥收缩率（值面 OCR 乱+双参数无码）⑧表6 抗冻性（D15-D50
// 值面 OCR 空+码不在链+D 分档）⑨表2/表3/表7 非检验参数面定性关闭
// ⑩放射性（IP-0062 未绑）。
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

const STD = "GB/T 25779 - 2010";
const OBJ = "OBJ-SP01-P4";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB 25779-2010 tech-req 批护栏", () => {
  it("恰 3 行（净导入面钉死：表4 三级平均值行；单块最小值双维/OCR 阻塞/无码面不导）", () => {
    expect(rows.length).toBe(3);
  });

  it("grade 面=[MU15..MU25]（R5/R6/R8 强度等级键先例）+ min_value 面钉死", () => {
    expect([...rows].map((x) => x.grade).sort()).toEqual(["MU15", "MU20", "MU25"]);
    expect(
      [...rows].map((x) => x.min_value).sort((a, b) => Number(a) - Number(b)),
    ).toEqual([15, 20, 25]);
  });

  it("MU25 平均值 ≥25 MPa（表4 pg6，文本框行串锚+管道行双证；单块最小值 ≥20 留挂账 71①）", () => {
    const r = rows.find((x) => x.grade === "MU25");
    expect(r, "MU25 row missing").toBeDefined();
    expect(r!.inspection_parameter_code).toBe("IP-0055");
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBe(25);
    expect(r!.max_value).toBeNull();
    expect(r!.expression).toBe("≥25");
    expect(r!.unit).toBe("MPa");
    expect(r!.comparison).toBe("≥");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("表4");
    expect(r!.source_page).toBe(6);
    expect(typeof r!.source_hash).toBe("string");
    expect(r!.remark).toContain("挂账 71①");
    for (const k of ["brand", "model", "spec", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("MU20-MU15 逐级形状钉（expression/unit/comparison/clause/page）", () => {
    for (const [grade, min, expr] of [
      ["MU20", 20, "≥20"],
      ["MU15", 15, "≥15"],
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

  it("三行同源（同 source_hash——同表4 语料块文本框行串锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
