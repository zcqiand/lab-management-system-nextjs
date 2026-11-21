// 批R14（2026-11-21）GB/T 18242-2025（弹性体/塑性体改性沥青防水卷材）tech-req
// 全面导护栏——wp 域产品标首例。净导入面 38 行：
//   表1 厚度×2（IP-0396 spec=3mm/4mm ≥3/≥4 mm；最小单值 2.7/3.7 同 PK 统计面
//     变体挂账 remark，R13 13544 A 级先例同族）+ 可溶物×2（IP-0009 ≥2100/2900
//     g/m²）；
//   表2/表3 拉力×4（IP-0010 SBS/APP × Ⅰ/Ⅱ ≥500/800 N/50mm）+ 延伸率×4
//     （IP-0044 ≥30/40/25/40 %）；
//   表2续/表3续 吸水率×1（IP-0059 ≤2 %，23℃,7d）+ 渗油性×1（IP-0643 ≤2 张，
//     本批立码）+ 矿物粒料粘附性×1（IP-0644 ≤2 g，本批立码）+ 保持率×1（IP-0641
//     ≥90 %，本批立码）+ 质量损失×1（IP-0642 ≤1 %，本批立码）+ 尺寸变化率×1
//     （IP-0640 ≤0.7 %，本批立码）；
//   表4 剥离强度×1（IP-0019 无处理 ≥1.5 N/mm；热处理/浸水 ≥1.2 变体挂账
//     remark）+ 涂盖层厚度×1（IP-0646 ≥1 mm，本批立码）+ 闪点×1（IP-0421
//     ≥230 ℃）+ 燃烧性能×1（IP-0297 eq「不低于 GB 8624 中规定的 B2 级」）+
//     搭接缝不透水×1（IP-0647 本批立码，三处理条件并 1 行——conditions 非 PK
//     键维，禁条件注记进 spec 维度，龄期裁定同族）；
//   6.4 总铅×1（IP-0645 ≤90 mg/kg，本批立码）。
//   文字判定面（eq 文本行 16 行，2026-11-21 人批）：不透水×2（IP-0014 spec
//     0.2/0.3 MPa、120min）+ 耐热性×4（IP-0021 90/105/110/130℃ 无流淌无滴落）+
//     低温柔性×4（IP-0022 -20/-25/-7/-15℃ 无裂缝，APP 7℃→-7℃ OCR 负温号
//     损形归一 remark）+ 热老化后低柔×4（IP-0013 -18/-23/-5/-13℃）+ 燃烧×1 +
//     搭接缝×1。
// 同批手写面：IP-0640~0647 立码×8（inspection_parameters，sort_order 640~647）
// + P10 junction +15（8 立码 + IP-0021/0022/0044/0396/0059/0421/0297 补绑 7）+
// std-bind 2025 +12（IP-0013/0059/0421/0297 + 8 立码）+ **GB18242-2008 退役**
// （status→superseded 软退役，2026-11-21 人裁「只导 2025，2008 退役」；名下
// tech-req 0 行=翻转面空，retireSuperseded 机制在库；9 条 std-bind 历史面不动
// 保 FK）。语义字典 wp terms 不动（forward 前瞻词禁倒挂——wp 零卡模板，R13
// brick 先例同形）。
// 先红后绿：本测试先于 --write 落盘，38 行未进种子时天然红（红证据在案）。
// 定性不导面（挂账另批）：滑移 ≤2mm（语料缺值）、面积偏差 ±0.10（± 区间族
// 挂账②）、人工气候加速老化现象面+≥80% 歧义碎片、剥离强度热处理/浸水变体、
// UI standards status 过滤面（API listStandardsParams 已支持 status）。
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

const standards = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_standards.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const S25 = "GB/T 18242-2025";
const S08 = "GB18242-2008";
const OBJ = "OBJ-SP01-P10-防水卷材";
const rows = techReqs.filter((r) => r.judgment_standard_code === S25);
const num = rows.filter((r) => r.value_type === "numeric");
const str = rows.filter((r) => r.value_type === "string");
const by = (param: string, pick: Partial<Record<string, unknown>>) =>
  rows.find(
    (r) =>
      r.inspection_parameter_code === param &&
      Object.entries(pick).every(([k, v]) => r[k] === v),
  );

describe("批R14 tech-req 批护栏（GB/T 18242-2025 全面导 + GB18242-2008 退役）", () => {
  it("恰 38 行：数值 22 + 文字 16（净导入面钉死）", () => {
    expect(rows.length).toBe(38);
    expect(num.length).toBe(22);
    expect(str.length).toBe(16);
    for (const r of rows) {
      expect(r.inspection_object_code).toBe(OBJ);
      expect(r.verification_status).toBe("verified");
    }
  });

  it("表1：厚度 IP-0396 spec=3mm/4mm ≥3/≥4 mm（最小单值挂账）+ 可溶物 IP-0009 ≥2100/2900 g/m²", () => {
    for (const [spec, min] of [
      ["3mm", 3],
      ["4mm", 4],
    ] as const) {
      const r = by("IP-0396", { spec });
      expect(r, `厚度 ${spec} missing`).toBeDefined();
      expect(r!.min_value).toBe(min);
      expect(r!.max_value).toBeNull();
      expect(r!.expression).toBe(`≥${min}`);
      expect(r!.unit).toBe("mm");
      expect(r!.comparison).toBe("≥");
      expect(r!.judgment_mode).toBe("automatic");
      expect(r!.clause).toBe("表1");
      expect(r!.source_page).toBe(6);
      expect(String(r!.remark)).toContain("最小单值");
    }
    for (const [spec, min] of [
      ["3mm", 2100],
      ["4mm", 2900],
    ] as const) {
      const r = by("IP-0009", { spec });
      expect(r, `可溶物 ${spec} missing`).toBeDefined();
      expect(r!.min_value).toBe(min);
      expect(r!.expression).toBe(`≥${min}`);
      expect(r!.unit).toBe("g/m²");
      expect(r!.clause).toBe("表2");
    }
  });

  it("表2/表3：拉力 IP-0010 model×grade ≥500/800 N/50mm + 延伸率 IP-0044 ≥30/40/25/40 %", () => {
    for (const [model, grade, min] of [
      ["SBS", "Ⅰ型", 500],
      ["SBS", "Ⅱ型", 800],
      ["APP", "Ⅰ型", 500],
      ["APP", "Ⅱ型", 800],
    ] as const) {
      const r = by("IP-0010", { model, grade });
      expect(r, `拉力 ${model}${grade} missing`).toBeDefined();
      expect(r!.min_value).toBe(min);
      expect(r!.expression).toBe(`≥${min}`);
      expect(r!.unit).toBe("N/50mm");
      expect(r!.judgment_mode).toBe("automatic");
    }
    for (const [model, grade, min] of [
      ["SBS", "Ⅰ型", 30],
      ["SBS", "Ⅱ型", 40],
      ["APP", "Ⅰ型", 25],
      ["APP", "Ⅱ型", 40],
    ] as const) {
      const r = by("IP-0044", { model, grade });
      expect(r, `延伸率 ${model}${grade} missing`).toBeDefined();
      expect(r!.min_value).toBe(min);
      expect(r!.unit).toBe("%");
    }
    // APP 低柔 7℃→-7℃ OCR 负温号损形归一（MED 人看闸 remark 记依据）
    const flex = by("IP-0022", { model: "APP", grade: "Ⅰ型" });
    expect(flex).toBeDefined();
    expect(String(flex!.remark)).toContain("-7");
  });

  it("表2续/表3续 热老化面：吸水率 ≤2 + 保持率 ≥90 + 质量损失 ≤1 + 尺寸变化率 ≤0.7 + 渗油性 ≤2 张 + 粒料粘附性 ≤2 g", () => {
    const wat = by("IP-0059", {});
    expect(wat, "吸水率 missing").toBeDefined();
    expect(wat!.max_value).toBe(2);
    expect(wat!.expression).toBe("≤2");
    expect(wat!.unit).toBe("%");
    expect(wat!.conditions).toBe("23℃,7d");
    const keep = by("IP-0641", {});
    expect(keep, "保持率 missing").toBeDefined();
    expect(keep!.min_value).toBe(90);
    expect(keep!.expression).toBe("≥90");
    expect(keep!.unit).toBe("%");
    expect(String(keep!.remark)).toContain("歧义");
    const mass = by("IP-0642", {});
    expect(mass, "质量损失 missing").toBeDefined();
    expect(mass!.max_value).toBe(1);
    expect(mass!.unit).toBe("%");
    const dim = by("IP-0640", {});
    expect(dim, "尺寸变化率 missing").toBeDefined();
    expect(dim!.max_value).toBe(0.7);
    expect(dim!.expression).toBe("≤0.7");
    expect(dim!.conditions).toBe("80℃,10d");
    const oil = by("IP-0643", {});
    expect(oil, "渗油性 missing").toBeDefined();
    expect(oil!.max_value).toBe(2);
    expect(oil!.unit).toBe("张");
    expect(String(oil!.remark)).toContain("IP-0643");
    const grav = by("IP-0644", {});
    expect(grav, "粒料粘附性 missing").toBeDefined();
    expect(grav!.max_value).toBe(2);
    expect(grav!.unit).toBe("g");
  });

  it("表4：剥离 IP-0019 无处理 ≥1.5 N/mm（变体挂账）+ 涂盖层 IP-0646 ≥1 mm + 闪点 IP-0421 ≥230 ℃ + 燃烧 IP-0297 eq B2 + 搭接缝 IP-0647 三条件并 1 行", () => {
    const peel = by("IP-0019", { conditions: "无处理（23℃）" });
    expect(peel, "剥离 missing").toBeDefined();
    expect(peel!.min_value).toBe(1.5);
    expect(peel!.expression).toBe("≥1.5");
    expect(peel!.unit).toBe("N/mm");
    expect(rows.filter((r) => r.inspection_parameter_code === "IP-0019").length).toBe(1);
    expect(String(peel!.remark)).toContain("变体");
    const coat = by("IP-0646", {});
    expect(coat, "涂盖层 missing").toBeDefined();
    expect(coat!.min_value).toBe(1);
    expect(coat!.unit).toBe("mm");
    const flash = by("IP-0421", {});
    expect(flash, "闪点 missing").toBeDefined();
    expect(flash!.min_value).toBe(230);
    expect(flash!.unit).toBe("℃");
    const burn = by("IP-0297", {});
    expect(burn, "燃烧 missing").toBeDefined();
    expect(burn!.target_value).toBe("不低于 GB 8624 中规定的 B2 级");
    expect(burn!.judgment_mode).toBe("manual");
    const lwat = by("IP-0647", {});
    expect(lwat, "搭接缝 missing").toBeDefined();
    expect(lwat!.target_value).toBe("0.2 MPa、30 min 不透水");
    expect(String(lwat!.conditions)).toContain("无处理（23℃）");
    expect(String(lwat!.conditions)).toContain("热处理（70℃,7d）");
    expect(String(lwat!.conditions)).toContain("浸水处理（23℃,7d）");
    expect(String(lwat!.remark)).toContain("并 1 行");
  });

  it("6.4 总铅：IP-0645 ≤90 mg/kg（prose 归一 ≤；本批立码）", () => {
    const pb = by("IP-0645", {});
    expect(pb, "总铅 missing").toBeDefined();
    expect(pb!.max_value).toBe(90);
    expect(pb!.expression).toBe("≤90");
    expect(pb!.unit).toBe("mg/kg");
    expect(pb!.comparison).toBe("≤");
    expect(pb!.judgment_mode).toBe("automatic");
    expect(pb!.clause).toBe("6.4");
    expect(pb!.source_page).toBe(8);
    expect(String(pb!.remark)).toContain("IP-0645");
  });

  it("eq 文字面 16 行全 string+manual：不透水×2 + 耐热×4 + 低柔×4 + 热老化低柔×4 + 燃烧×1 + 搭接缝×1", () => {
    for (const r of str) {
      expect(r.value_type).toBe("string");
      expect(r.comparison).toBe("eq");
      expect(r.judgment_mode).toBe("manual");
      expect(r.expression).toBe("");
      expect(r.unit).toBe("");
      expect(r.min_value).toBeNull();
      expect(r.max_value).toBeNull();
    }
    expect(by("IP-0014", { spec: "3mm" })!.target_value).toBe("0.2 MPa、120 min 不透水");
    expect(by("IP-0014", { spec: "4mm" })!.target_value).toBe("0.3 MPa、120 min 不透水");
    for (const [model, grade, temp] of [
      ["SBS", "Ⅰ型", "90℃"],
      ["SBS", "Ⅱ型", "105℃"],
      ["APP", "Ⅰ型", "110℃"],
      ["APP", "Ⅱ型", "130℃"],
    ] as const) {
      const r = by("IP-0021", { model, grade });
      expect(r, `耐热 ${model}${grade}`).toBeDefined();
      expect(r!.conditions).toBe(`试验温度 ${temp}`);
      expect(r!.target_value).toBe("无流淌、无滴落");
    }
    for (const [param, temps] of [
      ["IP-0022", ["-20℃", "-25℃", "-7℃", "-15℃"]],
      ["IP-0013", ["-18℃", "-23℃", "-5℃", "-13℃"]],
    ] as const) {
      const got = rows
        .filter((r) => r.inspection_parameter_code === param)
        .map((r) => (String(r.conditions).match(/(-\d+℃)/) ?? [""])[0])
        .sort();
      expect(got).toEqual([...temps].sort());
      for (const r of rows.filter((x) => x.inspection_parameter_code === param)) {
        expect(r.target_value).toBe("无裂缝");
        expect(r.model).not.toBe("");
      }
    }
  });

  it("立码核证：IP-0640~0647 字典 8 行 + P10 junction +15（8 立码 + 7 补绑）+ std-bind 2025 +12", () => {
    const NEW = [
      "IP-0640",
      "IP-0641",
      "IP-0642",
      "IP-0643",
      "IP-0644",
      "IP-0645",
      "IP-0646",
      "IP-0647",
    ];
    const NAMES: Record<string, string> = {
      "IP-0640": "尺寸变化率",
      "IP-0641": "最大拉力时延伸率保持率",
      "IP-0642": "质量损失",
      "IP-0643": "渗油性",
      "IP-0644": "矿物粒料粘附性",
      "IP-0645": "总铅含量",
      "IP-0646": "卷材下表面沥青涂盖层厚度",
      "IP-0647": "搭接缝不透水性",
    };
    for (const code of NEW) {
      const ip = params.find((x) => x.code === code);
      expect(ip, `${code} missing`).toBeDefined();
      expect(ip!.name).toBe(NAMES[code]);
      expect(ip!.sort_order).toBe(Number(code.slice(3)));
    }
    const junc = (code: string) =>
      objParams.some(
        (x) => x.inspection_object_code === OBJ && x.inspection_parameter_code === code,
      );
    for (const code of [
      ...NEW,
      "IP-0021",
      "IP-0022",
      "IP-0044",
      "IP-0396",
      "IP-0059",
      "IP-0421",
      "IP-0297",
    ]) {
      expect(junc(code), `junction ${code}`).toBe(true);
    }
    expect(objParams.filter((x) => x.inspection_object_code === OBJ).length).toBe(27);
    const bound = (code: string) =>
      stdParams.some(
        (x) => x.inspection_standard_code === S25 && x.inspection_parameter_code === code,
      );
    for (const code of [...NEW, "IP-0013", "IP-0059", "IP-0421", "IP-0297"]) {
      expect(bound(code), `std-bind ${code}`).toBe(true);
    }
    expect(stdParams.filter((x) => x.inspection_standard_code === S25).length).toBe(20);
  });

  it("GB18242-2008 退役：status=superseded + 名下 tech-req 0 行 + 18242-2025 仍 active", () => {
    const s08 = standards.find((x) => x.code === S08);
    expect(s08, "2008 row missing").toBeDefined();
    expect(s08!.status).toBe("superseded");
    expect(techReqs.filter((r) => r.judgment_standard_code === S08).length).toBe(0);
    const s25 = standards.find((x) => x.code === S25);
    expect(s25!.status).toBe("active");
  });

  it("8 键唯一：批内无撞 + 与全库零撞 + source_hash 恰七组（T1/T2/T2B/T3/T3B/T4/C64）", () => {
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
    expect(batchKeys.length).toBe(38);
    expect(new Set(batchKeys).size).toBe(38);
    const allKeys = new Set(techReqs.map(key));
    expect(allKeys.size).toBe(techReqs.length);
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(7);
  });
});
