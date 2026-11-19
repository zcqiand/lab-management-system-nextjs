// REQ-2026-039 T1：判定挂链快照护栏（先红后绿，2026-11-16）。
// 真源：shared/docs/requirements/REQ-2026-039-standard-kind.md
//   §4 清洗清单（17 条假 JUDGMENT 链：16 删 1 翻转）+ §5 补链清单（+2 JUDGMENT）
//   + §8 二轮洗链（T1.5：TESTING 面镜像错挂，30 删 2 翻转）。
// 五断言：
//  ① 不变量：每条判定行 (object, judgmentStandardCode) ∈ JUDGMENT 链集合
//    ∪ 例外集（批AG 起为空——§5 两版本错位例外已升格真链入锚）。
//  ② JUDGMENT 链全集合 == 快照锚 EXPECTED_JUDGMENT_STANDARDS（108 对，写死在测试内；
//    T1 后 104 + §8.2 翻转 2 + 批AG 归一 2）。
//  ③ 五个代表方法标准零 JUDGMENT 链（GB/T 1346-2024 / GB/T 17671-2021 /
//    JTG 3420-2020 / GB/T 228.1-2021 / GBJ 82-85，跨全量 object 扫）。
//  ④ GBJ 82-85 在 OBJ-SP01-P5 恰 1 条链且 role=TESTING（翻转非增删）；
//    全量挂链总行数 == 195（194 + 批R3 P2×GB 13788-2024 TESTING 补链 1：
//    13788 calc 一行（IP-0153 7.5 式(3)）落库随批挂链；192 + 批AG 归一 2
//    （JUDGMENT）+ 批R3 TESTING 1）。
//  ⑤ §8.6 不变量：TESTING 链上零 verdict 标准——每条 TESTING 链 standard ∈
//    method 集合（40 条，草案机械生成内联钉锚）∪ 白名单（5 条，§8.3 + 批R2
//    JGJ 107-2016 + 批R3 GB 13788-2024 双链）∪ 版本错位例外（GB/T 50082-2009，
//    §5 同源挂账）。
//    §8.2 两翻转行恰 1 条链且 role=JUDGMENT（原位 UPDATE 非增删）。
// EXPECTED_JUDGMENT_STANDARDS 导出供 T4 探针消费同源集合。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

type Row = Record<string, unknown>;

const sharedSeeds = (file: string) =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${file}`), "utf8"),
  ) as Row[];

const objectStandards = sharedSeeds("inspection_object_standards.json");
const techReqs = sharedSeeds("inspection_technical_requirements.json");

// 快照锚：REQ-2026-039 §4/§5 一轮 + §8 二轮执行后的预期 JUDGMENT 链集合
// （104 对 + §8.2 翻转 2 = 106 对，按 object 再 standard 排序；
// 人批件锚定，改锚须回 REQ 走人批）。
export const EXPECTED_JUDGMENT_STANDARDS: Array<[string, string]> = [
  ["OBJ-SP01-P1", "GB 175-2023"],
  ["OBJ-SP01-P1", "GB/T 200-2025"],
  ["OBJ-SP01-P1", "GB/T 2015-2017"],
  ["OBJ-SP01-P1", "GB/T 21372-2024"],
  ["OBJ-SP01-P1", "GB/T 3183-2025"],
  ["OBJ-SP01-P1", "JC/T 600-2010"],
  ["OBJ-SP01-P1", "TB 10424-2018"],
  ["OBJ-SP01-P1", "TB∕T 3275-2018"],
  ["OBJ-SP01-P10-防水卷材", "GB 18967-2009"],
  ["OBJ-SP01-P10-防水卷材", "GB 50208-2011"],
  ["OBJ-SP01-P10-防水卷材", "GB 55030-2022"],
  ["OBJ-SP01-P10-防水卷材", "GB/T 18242-2025"],
  ["OBJ-SP01-P10-防水卷材", "GB/T 326-2007"],
  ["OBJ-SP01-P10-防水卷材", "GB18242-2008"],
  ["OBJ-SP01-P10-防水卷材", "GB18243-2008"],
  ["OBJ-SP01-P10-防水卷材", "JC/T 690-2008"],
  ["OBJ-SP01-P10-防水密封材料及其他防水材料", "GB 18173.4-2010"],
  ["OBJ-SP01-P10-防水密封材料及其他防水材料", "GB/T 18173.2-2014"],
  ["OBJ-SP01-P10-防水密封材料及其他防水材料", "GB/T 18173.3-2014"],
  ["OBJ-SP01-P10-防水密封材料及其他防水材料", "GB/T 31061-2014"],
  ["OBJ-SP01-P10-防水涂料", "JC/T 2428-2017"],
  ["OBJ-SP01-P10-防水涂料", "JC/T 408-2005"],
  ["OBJ-SP01-P10-防水涂料", "JC/T 864-2023"],
  ["OBJ-SP01-P13", "GB/T 50081-2019"],
  ["OBJ-SP01-P15", "GB/T 50081-2019"],
  ["OBJ-SP01-P2", "GB 13788-2024"],
  ["OBJ-SP01-P2", "GB 1499.1-2024"],
  ["OBJ-SP01-P2", "GB 1499.2-2024"],
  ["OBJ-SP01-P2", "GB 50204-2015"],
  ["OBJ-SP01-P2", "GB 55008-2021"],
  ["OBJ-SP01-P2", "GB/T 20065-2016"],
  ["OBJ-SP01-P2", "JG/T 163-2013"],
  ["OBJ-SP01-P2", "JGJ 107-2016"],
  ["OBJ-SP01-P2", "JGJ 18-2012"],
  ["OBJ-SP01-P2", "Q/ZTG 001-2025"],
  ["OBJ-SP01-P2", "T/ZBTA 02-2024"],
  ["OBJ-SP01-P3-粗骨料", "GB 6566-2010"],
  ["OBJ-SP01-P3-粗骨料", "GB/T 14685-2022"],
  ["OBJ-SP01-P3-粗骨料", "JGJ 52-2006"],
  ["OBJ-SP01-P3-粗骨料", "TB 10424-2018"],
  ["OBJ-SP01-P3-粗骨料", "TB∕T 3275-2018"],
  ["OBJ-SP01-P3-细骨料", "GB 55008-2021"],
  ["OBJ-SP01-P3-细骨料", "GB 6566-2010"],
  ["OBJ-SP01-P3-细骨料", "GB/T 14684-2022"],
  ["OBJ-SP01-P3-细骨料", "JG/T 494-2016"],
  ["OBJ-SP01-P3-细骨料", "JGJ 52"], // 批AG 既有缺链随批归一（同上）
  ["OBJ-SP01-P3-细骨料", "JGJ 52-2006"],
  ["OBJ-SP01-P3-细骨料", "TB 10424-2018"],
  ["OBJ-SP01-P3-细骨料", "TB∕T 3275-2018"],
  ["OBJ-SP01-P4", "GB/T 11945-2019"],
  ["OBJ-SP01-P4", "GB/T 11968-2020"],
  ["OBJ-SP01-P4", "GB/T 13544-2011"],
  ["OBJ-SP01-P4", "GB/T 13545 - 2014"],
  ["OBJ-SP01-P4", "GB/T 15762-2020"],
  ["OBJ-SP01-P4", "GB/T 21144-2023"],
  ["OBJ-SP01-P4", "GB/T 24492-2009"],
  ["OBJ-SP01-P4", "GB/T 25779 - 2010"],
  ["OBJ-SP01-P4", "GB/T 26538-2011"],
  ["OBJ-SP01-P4", "GB/T 5101-2017"],
  ["OBJ-SP01-P4", "JC 943-2004"],
  ["OBJ-SP01-P4", "NY/T 671-2025"],
  ["OBJ-SP01-P5", "GB 50119-2013"],
  ["OBJ-SP01-P5", "GB/T 50081-2019"],
  // 批AG 既有缺链随批归一（管线 JUDGMENT 维护补入；原 §5 例外钉锚升格为真链）
  ["OBJ-SP01-P5", "GB/T 50082-2009"],
  ["OBJ-SP01-P6", "GB 23439-2009"],
  ["OBJ-SP01-P6", "GB 50119-2013"],
  ["OBJ-SP01-P6", "GB 8076-2008"],
  ["OBJ-SP01-P6", "GB/T 50081-2019"],
  ["OBJ-SP01-P7", "GB 6566-2010"],
  ["OBJ-SP01-P7", "GB/T 1596-2017"],
  ["OBJ-SP01-P7", "GB/T 18046-2017"],
  ["OBJ-SP01-P7", "GB/T 50081-2019"],
  ["OBJ-SP01-P7", "GB/T 51003-2014"],
  ["OBJ-SP01-P7", "JTG F40-2004"],
  ["OBJ-SP01-P7", "TB∕T 3275-2018"],
  ["OBJ-SP01-P8", "DB33/T 1095 -2013"],
  ["OBJ-SP01-P8", "GB/T 25181-2019"],
  ["OBJ-SP01-P9", "JTG 3430-2020"],
  ["OBJ-SP02-P1", "GB/T 50081-2019"],
  ["OBJ-SP02-P2", "GB 1499.2-2024"],
  ["OBJ-SP02-P4", "GB/T 50081-2019"],
  ["OBJ-SP02-P6", "GB/T 50081-2019"],
  ["OBJ-SP02-P7", "GB/T 50081-2019"],
  ["OBJ-SP05-P1", "GB/T 50081-2019"],
  ["OBJ-SP05-P10", "GB/T 50081-2019"],
  ["OBJ-SP05-P11-绝热材料", "GB/T 50081-2019"],
  ["OBJ-SP05-P11-采暖散热器", "GB/T 50081-2019"],
  ["OBJ-SP05-P11-风机盘管机组", "GB/T 50081-2019"],
  ["OBJ-SP05-P12-灯具", "GB/T 50081-2019"],
  ["OBJ-SP05-P12-照明光源", "GB/T 50081-2019"],
  ["OBJ-SP05-P12-设备", "GB/T 50081-2019"],
  ["OBJ-SP05-P13-太阳能光伏发电系统", "GB/T 50081-2019"],
  ["OBJ-SP05-P13-太阳能光伏组件", "GB/T 50081-2019"],
  ["OBJ-SP05-P13-太阳能热利用系统的太阳能集热系统", "GB/T 50081-2019"],
  ["OBJ-SP05-P13-太阳能集热器", "GB/T 50081-2019"],
  ["OBJ-SP05-P2", "GB/T 50081-2019"],
  ["OBJ-SP05-P3", "GB/T 50081-2019"],
  ["OBJ-SP05-P4", "GB/T 50081-2019"],
  ["OBJ-SP05-P5", "GB/T 50081-2019"],
  ["OBJ-SP05-P6", "GB/T 50081-2019"],
  ["OBJ-SP05-P7", "GB/T 50081-2019"],
  ["OBJ-SP05-P8", "GB/T 50081-2019"],
  ["OBJ-SP05-P9", "GB/T 50081-2019"],
  ["OBJ-SP07-P11", "GB 1499.2-2024"],
  ["OBJ-SP07-P14", "GB/T 50081-2019"],
  ["OBJ-SP07-P8", "GB/T 50081-2019"],
  ["OBJ-SP07-P9", "GB 175-2023"],
  ["OBJ-SP08-P5", "GB/T 50081-2019"],
];

// §5 版本错位显式例外——批AG 两对已由管线 JUDGMENT 维护升格为真链入锚
//（106→108 对），例外集随之清空；历史语义见上锚注释。
const EXCEPTION_PAIRS: Array<[string, string]> = [];

const judgmentPairs = objectStandards
  .filter((r) => r.role === "JUDGMENT")
  .map(
    (r) =>
      [r.inspection_object_code as string, r.inspection_standard_code as string] as [
        string,
        string,
      ],
  );
const judgmentSet = new Set(judgmentPairs.map(([o, s]) => `${o}|${s}`));
const exceptionSet = new Set(EXCEPTION_PAIRS.map(([o, s]) => `${o}|${s}`));
const expectedSet = new Set(EXPECTED_JUDGMENT_STANDARDS.map(([o, s]) => `${o}|${s}`));

describe("REQ-2026-039 T1: judgment link snapshot guard", () => {
  it("invariant: every judgment row's (object, judgmentStandardCode) has a JUDGMENT link or a pinned exception", () => {
    const violations = techReqs
      .map(
        (r) =>
          [r.inspection_object_code as string, r.judgment_standard_code as string] as [
            string,
            string,
          ],
      )
      .filter(
        ([o, s]) => !judgmentSet.has(`${o}|${s}`) && !exceptionSet.has(`${o}|${s}`),
      );
    expect(
      violations,
      `judgment rows without JUDGMENT link: ${violations.map(([o, s]) => `${o} x ${s}`).join("; ")}`,
    ).toEqual([]);
  });

  it("JUDGMENT link set equals the post-clean snapshot anchor (108 pairs)", () => {
    expect(EXPECTED_JUDGMENT_STANDARDS.length, "anchor size").toBe(108);
    const extra = judgmentPairs.filter(([o, s]) => !expectedSet.has(`${o}|${s}`));
    const missing = EXPECTED_JUDGMENT_STANDARDS.filter(
      ([o, s]) => !judgmentSet.has(`${o}|${s}`),
    );
    expect(
      extra,
      `fake JUDGMENT links still present: ${extra.map(([o, s]) => `${o} x ${s}`).join("; ")}`,
    ).toEqual([]);
    expect(
      missing,
      `required JUDGMENT links missing: ${missing.map(([o, s]) => `${o} x ${s}`).join("; ")}`,
    ).toEqual([]);
    expect(new Set(judgmentPairs.map(([o, s]) => `${o}|${s}`)).size).toBe(
      judgmentPairs.length,
    );
  });

  it("five representative method standards carry zero JUDGMENT links across all objects", () => {
    for (const std of [
      "GB/T 1346-2024",
      "GB/T 17671-2021",
      "JTG 3420-2020",
      "GB/T 228.1-2021",
      "GBJ 82-85",
    ]) {
      const hits = judgmentPairs.filter(([, s]) => s === std);
      expect(hits, `${std} must have zero JUDGMENT links`).toEqual([]);
    }
  });

  it("GBJ 82-85 at OBJ-SP01-P5: exactly 1 link, role flipped to TESTING; total link rows pinned 199", () => {
    // 2026-11-18 批M：linkAdd=4 机械补链（SP07-P13/SP05-P1/P4/P5 × 70-2009
    // TESTING——junction+std 双证齐全，dry-run 报告在案）→ 195→199
    const links = objectStandards.filter(
      (r) =>
        r.inspection_object_code === "OBJ-SP01-P5" &&
        r.inspection_standard_code === "GBJ 82-85",
    );
    expect(links.length, "GBJ 82-85 @ P5 link count").toBe(1);
    expect(links[0]!.role, "GBJ 82-85 @ P5 flipped role").toBe("TESTING");
    // 2026-11-19 批CE8：calc 管线 T3 补链（P7×GB/T 1596-2017 role=TESTING，
    // JUDGMENT 行不动双 role 并存）→ 199→200
    expect(objectStandards.length, "total object-standards rows").toBe(200);
  });

  it("invariant: every TESTING link's standard is a method standard or a whitelist dual-chain standard", () => {
    const allowed = new Set([
      ...METHOD_TESTING_STANDARDS,
      ...WHITELIST_DUAL_CHAIN_STANDARDS,
      // 版本错位挂账例外（§5 同源）：calc 行引用旧版 50082-2009，字典只有
      // 50082-2024——批R2 补链把既有真实关系带入挂链表，版本归一另批（账 21）。
      "GB/T 50082-2009",
    ]);
    const violations = objectStandards
      .filter((r) => r.role === "TESTING")
      .map(
        (r) => [r.inspection_object_code, r.inspection_standard_code] as [string, string],
      )
      .filter(([, s]) => !allowed.has(s));
    expect(
      violations,
      `verdict standards on TESTING links: ${violations.map(([o, s]) => `${o} x ${s}`).join("; ")}`,
    ).toEqual([]);
  });

  it("flipped verdict standards (GB/T 21372-2024 @ P1, GB/T 51003-2014 @ P7): exactly 1 link each, role JUDGMENT (in-place UPDATE)", () => {
    for (const [objectCode, std] of [
      ["OBJ-SP01-P1", "GB/T 21372-2024"],
      ["OBJ-SP01-P7", "GB/T 51003-2014"],
    ] as Array<[string, string]>) {
      const links = objectStandards.filter(
        (r) =>
          r.inspection_object_code === objectCode && r.inspection_standard_code === std,
      );
      expect(links.length, `${std} @ ${objectCode} link count`).toBe(1);
      expect(links[0]!.role, `${std} @ ${objectCode} flipped role`).toBe("JUDGMENT");
    }
  });
});

// §8.6#2 防复发不变量的钉锚集合：
// method 集合（40 条）——机械真源 _work/standard-kind-draft.md（草案 kind=method 行），
// 由 _work/compute-t1_5-deletions.py 机械生成内联。
export const METHOD_TESTING_STANDARDS: ReadonlySet<string> = new Set([
  "GB/T 10294-2008",
  "GB/T 11969-2020",
  "GB/T 1345-2026",
  "GB/T 1346-2024",
  "GB/T 16777-2008",
  "GB/T 176-2025",
  "GB/T 17671-2021",
  "GB/T 208-2014",
  "GB/T 21839-2008",
  "GB/T 228.1-2021",
  "GB/T 232-2024",
  "GB/T 2419-2005",
  "GB/T 2542-2012",
  "GB/T 2651-2023",
  "GB/T 2653-2008",
  "GB/T 28900",
  "GB/T 28900-2022",
  "GB/T 328.10-2007",
  "GB/T 328.11-2007",
  "GB/T 328.14-2007",
  "GB/T 328.18-2007",
  "GB/T 328.20-2007",
  "GB/T 328.26-2007",
  "GB/T 328.4-2007",
  "GB/T 328.8-2007",
  "GB/T 39693.4-2025",
  "GB/T 4111-2013",
  "GB/T 42901-2023",
  "GB/T 50082-2024",
  "GB/T 50123-2019",
  "GB/T 528-2009",
  "GB/T 531.1-2008",
  "GB/T 8074-2008",
  "GBJ 82-85",
  "JGJ/T 27-2014",
  "JGJ/T 70-2009",
  "JTG 3420-2020",
  "JTG 3432-2024",
  "JTG 3441-2024",
  "SL/T 352-2020",
]);

// §8.3 白名单：双链混合型（方法名实锤 + 判定/计算行真实，机械推定误分类）。
// 批R2 增补 JGJ 107-2016：接头验收判定面（表3.0.5/3.0.7，JUDGMENT 链已在锚内）
// 与试验方法面（附录A，批R2 calc 三行 TESTING）真双链——限值矩阵挂账 RA-J1/J2。
// 批R3 增补 GB 13788-2024：冷轧带肋钢筋产品标准——判定链（JUDGMENT 链已在锚内）
// 与试验方法面（表4 重量偏差→7.5 本标准，批R3 calc 一行 TESTING）真双链——
// 表2 力学性能矩阵 OCR 塌缩挂账 RA-13788-1。
export const WHITELIST_DUAL_CHAIN_STANDARDS: ReadonlySet<string> = new Set([
  "GB/T 50081-2019",
  "JTG 3430-2020",
  "JGJ 52-2006",
  "JGJ 107-2016",
  "GB 13788-2024",
  // 2026-11-19 批CE8：判定（CE7 tech-req）+试验（IP-0568 总量合成 calc 行，
  // 7.3 锚「按 GB/T 176 进行」）真双链
  "GB/T 1596-2017",
]);
