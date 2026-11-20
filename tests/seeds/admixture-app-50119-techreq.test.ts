// GB 50119-2013（混凝土外加剂应用技术规范）tech-req 导入批护栏（2026-11-20 批R7）。
// 立域批人裁（2026-11-20 用户批）：concrete 域键（label 混凝土，terms 空数组照
// soil/brick 先例零倒挂）随本批立域——挂账 39（55008 氯离子面）随之解锁。
// 净导入面 4 行：表7.3.1 掺引气剂或引气减水剂混凝土含气量限值——IP-0200 含气量，
// 正文 7.3.1「不宜超过表7.3.1」→ 上限 ≤ 形（max_value 面），grade 键=粗骨料最大
// 公称粒径分档（10/15/20/25mm→≤7.0/6.0/5.5/5.0%）。
// 选部三分法（三候选并盘）：55008-2021 表面=结构配筋域（仅表3.1.8 氯离子净且配对
// OCR 损——挂账 39 面）；8076-2008 表1 受检混凝土性能（真限值面）OCR 全损不可复原
// （语料重扫候选挂账）。50119 净面最大胜出。
// 定性不导面（挂账另批，账 67）：表7.3.1 粒径 40mm 行（OCR 值「1.5」不可靠——原 PDF
// 复核后可导）、表13.3.1 限制膨胀率（IP-0199 双龄期维单码双维撞 8 键 PK 立码候选）、
// 表8.4.2 硫酸钠掺量（IP-0215 含量语义漂移+环境/种类双条件维）、表13.3.6 灌浆用膨胀
// 砂浆（扩展度/竖向膨胀率无在链码+OCR 列损）、表10.3.1/10.3.3 选择指南（区间值非
// 判定限值+OCR 损）、表13.5.3/表6.4.9（非检验参数）。
// 先红后绿：守卫断言 50119 行，种子 append 前天然真红（gate --only L4 落红证据，
// phase.py 正门出红区——R6 遗留 red 区同批清偿）。锚纪律：禁 clause_id 直取，表7.3.1
// det 框管道行带数据行（| 10 | 7.0 | 形）——行锚=管道行剥空白唯一命中，块标题锚
// 「掺引气剂或引气减水剂混凝土含气量限值」+表头「粗骨料最大公称粒径/含气量限值」
// 双证，candidates 由 _work/import-r7-techreq.py 产出（锚自审计全绿，4 HIGH）。
// 对象裁定：行挂 OBJ-SP01-P5（检验对象=混凝土拌合物；P6×50119 junction 亦在，
// 双 junction 在种子核证）。语料 standard_no 与在册码 GB 50119-2013 同形。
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

const STD = "GB 50119-2013";
const OBJ = "OBJ-SP01-P5";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB 50119-2013 tech-req 批护栏", () => {
  it("恰 4 行（净导入面钉死：表7.3.1 含气量限值四档；40mm OCR 存疑/双维/无码/非检验参数面不导）", () => {
    expect(rows.length).toBe(4);
  });

  it("grade 面=[10mm, 15mm, 20mm, 25mm]（粗骨料最大公称粒径分档键）+ max_value 面钉死", () => {
    expect([...rows].map((x) => x.grade).sort()).toEqual([
      "10mm",
      "15mm",
      "20mm",
      "25mm",
    ]);
    expect(
      [...rows].map((x) => x.max_value).sort((a, b) => Number(a) - Number(b)),
    ).toEqual([5, 5.5, 6, 7]);
  });

  it("10mm 档 ≤7.0%（表7.3.1 pg27，管道行锚；正文「不宜超过」上限形——挂账 67① 40mm 行不导）", () => {
    const r = rows.find((x) => x.grade === "10mm");
    expect(r, "10mm row missing").toBeDefined();
    expect(r!.inspection_parameter_code).toBe("IP-0200");
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.max_value).toBe(7);
    expect(r!.min_value).toBeNull();
    expect(r!.expression).toBe("≤7");
    expect(r!.unit).toBe("%");
    expect(r!.comparison).toBe("≤");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("表7.3.1");
    expect(r!.source_page).toBe(27);
    expect(typeof r!.source_hash).toBe("string");
    expect(r!.remark).toContain("挂账 67①");
    for (const k of ["brand", "model", "spec", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("15mm/20mm/25mm 逐档形状钉（max_value/expression/unit/comparison/clause/page）", () => {
    for (const [grade, max, expr] of [
      ["15mm", 6, "≤6"],
      ["20mm", 5.5, "≤5.5"],
      ["25mm", 5, "≤5"],
    ] as const) {
      const r = rows.find((x) => x.grade === grade);
      expect(r, `${grade} row missing`).toBeDefined();
      expect(r!.inspection_parameter_code).toBe("IP-0200");
      expect(r!.max_value).toBe(max);
      expect(r!.expression).toBe(expr);
      expect(r!.unit).toBe("%");
      expect(r!.comparison).toBe("≤");
      expect(r!.clause).toBe("表7.3.1");
      expect(r!.source_page).toBe(27);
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

  it("四行同源（同 source_hash——同表7.3.1 语料块管道行锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
