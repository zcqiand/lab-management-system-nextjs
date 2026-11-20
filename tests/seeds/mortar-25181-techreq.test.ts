// GB/T 25181-2019（预拌砂浆）tech-req 导入批护栏（2026-11-20 批R12）。
// 净导入面 10 行：表6 抗压强度 ×7——IP-0055 grade=M5~M30（grade 字典 P8 七档
// 原形，≥5.0/7.5/10.0/15.0/20.0/25.0/30.0 MPa）+ 表7 抗渗压力 ×3——IP-0569
// grade=P6/P8/P10（≥0.6/0.8/1.0 MPa，P 级 grade 键照 GB/T 50082-2009 IP-0190
// grade=P6 先例）。
// **人批补绑定（本批核心）**：IP-0569 junction（OBJ-SP01-P8）+ std-bind
// （GB/T 25181-2019）原双缺——绑定变更人批过闸（2026-11-20），两行绑定种子同批
// 落库，表7 3 行 tech-req 同批导入。挂账面清偿非新增。
// 先红后绿：shared 种子 append 前天然真红（种子零 25181 行）——守卫先行落红，
// gate --only L4 取红证据正门消费（phase lock 正解顺序：先 --to red 再 gate 取证；
// 种子已先落库的批次走 R10 stash 先例复现真红）。
// 锚纪律：禁 clause_id 直取——表6/表7 pipe 层头行+值行剥空白串锚（块内命中+
// 全语料唯一双查）→ HIGH 全面（R11 MED 表头缺位反形，列身份=头行原形直读）。
// 历史编号映射：本批无映射——语料 standard_no=「GB/T 25181-2019」=在册码原形
// （R9/R10 异形映射反形，逐标实测再证）。
// 定性不导面（挂账另批，账 74）：①表5/表9/表10/表11/表12 OCR 损形（值交错/
// 错位/粘连——表9「≥12≥6」列值粘连、表5 保水率×5 列乱序+抗冻条件悬空、表10
// 多产品列串行、表11/12 处理条件值错位——待原版 PDF 重摄解锁）；②表8/13/14/15
// ± 区间面（comparison 枚举无区间形，2011 版表8 定性先例）；③表1-4 分类代号/
// 档位声明表（非判定限值面）；④表16/17 出厂检验项目清单（检验流程面）；
// ⑤GB/T 15762-2020 显式排除（结构板承载面——承载力检验系数/破坏标志，IP 链
// 无对应参数，结构性能检验面=配对损挂账 70 同族）。
// 龄期纪律：28d 固定龄期记 remark（IP 码=通用码无龄期改名面——进参数名=立码
// 候选不属本批；禁龄期进 spec 维度 JC/T 600 迁移批收口）。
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

const objectParams = JSON.parse(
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

const STD = "GB/T 25181-2019";
const OBJ = "OBJ-SP01-P8";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB/T 25181-2019 tech-req 批护栏", () => {
  it("恰 10 行（净导入面钉死：表6×7 + 表7×3；表5/9/10/11/12 损形、± 区间面、分类表、检验项目清单不导）", () => {
    expect(rows.length).toBe(10);
    expect(
      [...new Set(rows.map((r) => r.inspection_parameter_code))].sort(),
      "参数面=两码（抗压强度/抗渗压力）",
    ).toEqual(["IP-0055", "IP-0569"]);
  });

  it("grade 面钉死（M5~M30 七档 + P6/P8/P10 三档）+ min_value 面（5.0..30.0 / 0.6~1.0）", () => {
    const face: Array<[string, string, number]> = [
      ["IP-0055", "M5", 5.0],
      ["IP-0055", "M7.5", 7.5],
      ["IP-0055", "M10", 10.0],
      ["IP-0055", "M15", 15.0],
      ["IP-0055", "M20", 20.0],
      ["IP-0055", "M25", 25.0],
      ["IP-0055", "M30", 30.0],
      ["IP-0569", "P6", 0.6],
      ["IP-0569", "P8", 0.8],
      ["IP-0569", "P10", 1.0],
    ];
    expect(face.length).toBe(10);
    for (const [param, grade, min] of face) {
      const r = rows.find(
        (x) => x.inspection_parameter_code === param && x.grade === grade,
      );
      expect(r, `${param}×${grade} row missing`).toBeDefined();
      expect(r!.min_value).toBe(min);
    }
  });

  it("逐行形状钉（expression/unit/comparison/clause/source_page=10/automatic/verified；grade 哨兵面）", () => {
    for (const r of rows) {
      expect(r.inspection_object_code).toBe(OBJ);
      expect(r.value_type).toBe("numeric");
      expect(r.comparison).toBe("≥");
      expect(r.expression).toBe(`≥${Number(r.min_value)}`);
      expect(r.unit).toBe("MPa");
      expect(r.judgment_mode).toBe("automatic");
      expect(r.verification_status).toBe("verified");
      expect(["表6", "表7"]).toContain(r.clause);
      expect(r.source_page).toBe(10);
      expect(typeof r.source_hash).toBe("string");
      expect(r.remark).toContain("pipe 层头行+值行直锚 HIGH");
      for (const k of ["brand", "model", "spec", "sieve"]) {
        expect(r[k], `${k} sentinel`).toBe("");
      }
    }
  });

  it("人批补绑定核证：IP-0569 junction（P8）+ std-bind（25181-2019）两行在；IP-0055 原在", () => {
    expect(
      objectParams.some(
        (r) =>
          r.inspection_object_code === OBJ && r.inspection_parameter_code === "IP-0569",
      ),
      "junction P8×IP-0569 missing（本批人批补绑定行）",
    ).toBe(true);
    expect(
      stdParams.some(
        (r) =>
          r.inspection_standard_code === STD && r.inspection_parameter_code === "IP-0569",
      ),
      "std-bind 25181×IP-0569 missing（本批人批补绑定行）",
    ).toBe(true);
    expect(
      objectParams.some(
        (r) =>
          r.inspection_object_code === OBJ && r.inspection_parameter_code === "IP-0055",
      ),
    ).toBe(true);
    expect(
      stdParams.some(
        (r) =>
          r.inspection_standard_code === STD && r.inspection_parameter_code === "IP-0055",
      ),
    ).toBe(true);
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

  it("source_hash 恰两组（表6/表7 各同源 pg10 语料块 pipe 层直锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(2);
  });
});
