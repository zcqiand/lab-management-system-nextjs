// GB/T 18046-2017（粒化高炉矿渣粉）tech-req 导入批护栏（2026-11-19）。
// 净导入面 5 行：表1 全级别单值行——流动度比 ≥95（IP-0222）/ 含水量 ≤1.0
// （IP-0565，表值「\1.0」≤ OCR 破损归一）/ 三氧化硫 ≤4.0（IP-0008）/
// 烧失量 ≤1.0（IP-0218，前言双证 3.0→1.0）/ 放射性 IRa·Iγ ≤1.0（IP-0062，
// string/expression，照 GB 175-2023 合一单行族形）。
// 先红后绿：shared 种子 append 之前必红（shared 种子 stash 后跑 gate L4 取红证据，
// 正门消费——批R3/批21372 stash 取证流程）。锚纪律：禁 clause_id 直取，表行全串
// 文本双证，candidates 由 _work/import-r4-techreq.py 产出（锚自审计全绿，5 HIGH）。
// 定性不导面（挂账另批，账 64）：比表面积/活性指数 per-grade 表行错位、密度/初凝
// 时间比/玻璃体/不溶物码不在 P7 链、氯离子 OCR 值反转不可靠、calc 候选面
// 附录A 式A.1-A.4 + 附录B 式B.1 + 6.6 烧失量校正式(1)(2)。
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

const STD = "GB/T 18046-2017";
const OBJ = "OBJ-SP01-P7";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("GB/T 18046-2017 tech-req 批护栏", () => {
  it("恰 5 行（净导入面钉死：表1 全级别单值行×5；OCR 阻塞/无码面不导）", () => {
    expect(rows.length).toBe(5);
  });

  it("IP-0222 流动度比 ≥95 %（numeric，表1 pg4，全级别单行哨兵空）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0222");
    expect(r, "IP-0222 row missing").toBeDefined();
    expect(r!.inspection_object_code).toBe(OBJ);
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBe(95);
    expect(r!.max_value).toBeNull();
    expect(r!.expression).toBe("≥95");
    expect(r!.unit).toBe("%");
    expect(r!.comparison).toBe("≥");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.verification_status).toBe("verified");
    expect(r!.clause).toBe("表1");
    expect(r!.source_page).toBe(4);
    expect(typeof r!.source_hash).toBe("string");
    expect((r!.source_hash as string).length).toBe(16);
    for (const k of ["brand", "model", "grade", "spec", "sieve"]) {
      expect(r![k], `${k} sentinel`).toBe("");
    }
  });

  it("IP-0565 含水量 ≤1.0 %（numeric，表1 pg4；表值「\\1.0」≤ OCR 破损归一）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0565");
    expect(r, "IP-0565 row missing").toBeDefined();
    expect(r!.value_type).toBe("numeric");
    expect(r!.min_value).toBeNull();
    expect(r!.max_value).toBe(1.0);
    expect(r!.expression).toBe("≤1.0");
    expect(r!.unit).toBe("%");
    expect(r!.comparison).toBe("≤");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.clause).toBe("表1");
    expect(r!.source_page).toBe(4);
  });

  it("IP-0008 三氧化硫 ≤4.0 %（numeric，表1 pg4；1596 同码族行形互证）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0008");
    expect(r, "IP-0008 row missing").toBeDefined();
    expect(r!.value_type).toBe("numeric");
    expect(r!.max_value).toBe(4.0);
    expect(r!.expression).toBe("≤4.0");
    expect(r!.unit).toBe("%");
    expect(r!.comparison).toBe("≤");
    expect(r!.clause).toBe("表1");
    expect(r!.source_page).toBe(4);
  });

  it("IP-0218 烧失量 ≤1.0 %（numeric，表1 pg4；前言双证 3.0→1.0）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0218");
    expect(r, "IP-0218 row missing").toBeDefined();
    expect(r!.value_type).toBe("numeric");
    expect(r!.max_value).toBe(1.0);
    expect(r!.expression).toBe("≤1.0");
    expect(r!.unit).toBe("%");
    expect(r!.comparison).toBe("≤");
    expect(r!.clause).toBe("表1");
    expect(r!.source_page).toBe(4);
  });

  it("IP-0062 放射性 string/expression ≤1.0（表1 pg4；IRa·Iγ 合一单行族形，语料 I→Iγ 归一）", () => {
    const r = rows.find((x) => x.inspection_parameter_code === "IP-0062");
    expect(r, "IP-0062 row missing").toBeDefined();
    expect(r!.value_type).toBe("string");
    expect(r!.target_value).toBe("");
    expect(r!.expression).toBe("≤1.0");
    expect(r!.unit).toBe("");
    expect(r!.comparison).toBe("≤");
    expect(r!.judgment_mode).toBe("automatic");
    expect(r!.clause).toBe("表1");
    expect(r!.source_page).toBe(4);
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

  it("五行同源（同 source_hash——同一表1 语料块全串锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
