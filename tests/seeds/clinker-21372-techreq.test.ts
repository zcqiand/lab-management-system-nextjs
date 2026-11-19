// GB/T 21372-2024（硅酸盐水泥熟料）tech-req 导入批护栏（2026-11-19）。
// 净导入面 3 行：5.2.1.1 凝结时间（IP-0550 ≥45 / IP-0551 ≤390，全品种单行）
// + 5.2.1.2 沸煮安定性（IP-0002 eq/string 目标值「合格」，照 JC/T 600-2010 行形）。
// 先红后绿：shared 种子 append 之前必红（shared 种子 stash 后跑 gate L4 取红证据，
// 正门消费——批R3 stash 取证流程）。锚纪律：禁 clause_id 直取，文本双证
// （prose 全句锚 + 数值形状唯一命中 / 标题+正文双证），candidates 由
// _work/import-21372-techreq.py 产出（锚自审计全绿，3 HIGH）。
// 定性不导面（挂账另批）：表1/2/3 OCR 错位、矿物组成四码、水化热、7d 抗压、
// 线膨胀率、放射性、方法标立册；5.4/5.5 选择性指标、6.2.2 制样细度。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

const techReqs = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_technical_requirements.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const STD = "GB/T 21372-2024";
const OBJ = "OBJ-SP01-P1";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB/T 21372-2024 tech-req 批护栏", () => {
  it("恰 3 行（净导入面钉死：凝结×2 + 安定性×1；OCR 阻塞面不导）", () => {
    expect(rows.length).toBe(3);
  });

  it("IP-0550 初凝 ≥45 min（numeric，5.2.1.1 pg6，全品种单行哨兵空）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0550");
    expect(r, "IP-0550 row missing").toBeDefined();
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBe(45);
    expect(r!.max_value).toBeNull();
    expect(r!.expression).toBe("≥45");
    expect(r!.unit).toBe("min");
    expect(r!.comparison).toBe("≥");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("5.2.1.1");
    expect(r!.source_page).toBe(6);
    expect(typeof r!.source_hash).toBe("string");
    expect((r!.source_hash as string).length).toBe(16);
    for (const k of ["brand", "model", "grade", "spec", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("IP-0551 终凝 ≤390 min（numeric，5.2.1.1 pg6；21372 全品种统一无品种维度）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0551");
    expect(r, "IP-0551 row missing").toBeDefined();
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBeNull();
    expect(r!.max_value).toBe(390);
    expect(r!.expression).toBe("≤390");
    expect(r!.unit).toBe("min");
    expect(r!.comparison).toBe("≤");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.clause).toBe("5.2.1.1");
    expect(r!.source_page).toBe(6);
    expect(r!.model).toBe("");
  });

  it("IP-0002 沸煮安定性 eq/string 目标值「合格」（5.2.1.2 pg6，照 JC/T 600-2010 行形）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0002");
    expect(r, "IP-0002 row missing").toBeDefined();
    expect(r!.value_type).toBe("string");
    expect(r!.target_value).toBe("合格");
    expect(r!.expression).toBe("");
    expect(r!.unit).toBe("");
    expect(r!.comparison).toBe("eq");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.clause).toBe("5.2.1.2");
    expect(r!.source_page).toBe(6);
  });

  it("8 键唯一：批内 (obj,param,std) 无撞 + 与全库零撞", () => {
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

  it("5.2.1.1 两行同源（同 source_hash——同一语料块双证锚）", () => {
    const init = rows.find((x) => x.inspection_parameter_code === "IP-0550");
    const final = rows.find((x) => x.inspection_parameter_code === "IP-0551");
    expect(init!.source_hash).toBe(final!.source_hash);
  });
});
