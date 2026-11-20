// GB 18243-2008（塑性体改性沥青防水卷材）tech-req 导入批护栏（2026-11-20 批R10）。
// 净导入面 3 行：表2 可溶物含量行×3——IP-0009 可溶物含量，spec 键=厚度 3mm/4mm/5mm
// （尺寸面，Φ 直径先例形），model 键=PY 胎基（水泥 P·O 品种先例形；PYG 列语料全
// 「—」禁硬凑），min=2100/2900/3500 g/m²；表2 块 clause_id=表2/pg=5。
// 先红后绿：shared 种子 append 前天然真红（种子零 18243 行）——守卫先行落红，
// gate --only L4 取红证据正门消费。锚纪律：禁 clause_id 直取，18243 表2 与 25779
// 表4 反形——pipe 层=结构化重渲染带数据行（|3mm|2100|—|），text 层部分行缺
// （5mm 无 text 行）——行锚=pipe 行全串剥空白，text 层双证 3mm/4mm（HIGH），
// 5mm pipe 单层+18242-2008 跨标同值=单层单证 MED 旗标进报告（Step 5 人看闸）。
// **历史编号映射（R9 形状反转）**：语料 standard_no=「GB 18243-2008」（空格形）
// 映射在册码「GB18243-2008」（无空格，消费面绑定/object_standards 同形）——
// tech-req 行 judgment_standard_code 用在册码，名称全等+active 双证。
// 定性不导面（挂账另批，账 72）：①表2 基本性能 I/II 分档面（拉力 800/900、延伸率
// 40/15、低温柔性 -7/-15、不透水性 0.2/0.3 MPa、热老化低温柔性 -12/-10——列身份
// 矛盾指纹：pipe 层与 text 层同表互斥，I/II 型×PYG 三列身份语料不可证，解锁=原版
// PDF，13788 表2 挂账 33 同族）②表1 单位面积质量 8 值单行交缠（IP-0030 绑定在，
// 同①解锁面）③接缝剥离强度 1.0 N/mm（IP-0019 绑定在，单位分叉账 46②）
// ④钉杆撕裂/矿物粒料粘附/浸水后质量增加/拉力保持率/延伸率保持率/质量损失/尺寸
// 变化率/涂盖层厚度（字典无码，立码候选 69② 同形）⑤18242-2025 表4 搭接缝不透水
// 性 0.2 MPa 30min×3 条件净面（IP-0020 全库零绑定，绑定面变更人批——本批最大惜失
// 面）⑥18242-2025 表4 余行（闪点 ≥230 IP 在册未绑/燃烧性能 B2/涂盖层/人工气候
// 老化）⑦18967-2009 表2 全表面交缠（语料重扫候选，24492 账 70 同族）。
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

const STD = "GB18243-2008";
const OBJ = "OBJ-SP01-P10-防水卷材";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB 18243-2008 tech-req 批护栏", () => {
  it("恰 3 行（净导入面钉死：表2 可溶物厚度行族；I/II 分档阻塞面/单位分叉/无码面/IP-0020 惜失面不导）", () => {
    expect(rows.length).toBe(3);
    expect(
      rows.every((r) => r.inspection_parameter_code === "IP-0009"),
      "全 IP-0009（单码三厚度行族）",
    ).toBe(true);
  });

  it("spec 面=[3mm..5mm]（尺寸面键）+ model 面=PY×3（胎基品种键；PYG 禁硬凑）+ min_value 面钉死", () => {
    expect([...rows].map((x) => x.spec).sort()).toEqual(["3mm", "4mm", "5mm"]);
    expect(rows.every((x) => x.model === "PY")).toBe(true);
    expect(
      [...rows].map((x) => x.min_value).sort((a, b) => Number(a) - Number(b)),
    ).toEqual([2100, 2900, 3500]);
  });

  it("3mm ≥2100 g/m²（表2 pg5，pipe 行串锚+text 层双证 HIGH）", () => {
    const r = rows.find((x) => x.spec === "3mm");
    expect(r, "3mm row missing").toBeDefined();
    expect(r!.inspection_parameter_code).toBe("IP-0009");
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBe(2100);
    expect(r!.max_value).toBeNull();
    expect(r!.expression).toBe("≥2100");
    expect(r!.unit).toBe("g/m²");
    expect(r!.comparison).toBe("≥");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("表2");
    expect(r!.source_page).toBe(5);
    expect(typeof r!.source_hash).toBe("string");
    expect(r!.remark).toContain("映射在册码");
    for (const k of ["brand", "grade", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("4mm-5mm 逐行形状钉（expression/unit/comparison/clause/page；5mm MED 旗标过门不改变 verified 状态）", () => {
    for (const [spec, min, expr] of [
      ["4mm", 2900, "≥2900"],
      ["5mm", 3500, "≥3500"],
    ] as const) {
      const r = rows.find((x) => x.spec === spec);
      expect(r, `${spec} row missing`).toBeDefined();
      expect(r!.inspection_parameter_code).toBe("IP-0009");
      expect(r!.min_value).toBe(min);
      expect(r!.expression).toBe(expr);
      expect(r!.unit).toBe("g/m²");
      expect(r!.comparison).toBe("≥");
      expect(r!.clause).toBe("表2");
      expect(r!.source_page).toBe(5);
      expect(r!.verification_status).toBe("verified");
    }
  });

  it("8 键唯一：批内 (obj,param,std,spec,model) 无撞 + 与全库零撞", () => {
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

  it("三行同源（同 source_hash——同表2 语料块 pipe 行串锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
