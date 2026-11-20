// 参数界面挂卡护栏（specimen_count 归属迁移 Phase 1，2026-11-17 人裁
// 「按迁移序走：先补 interface count 面」）。
// 背景：calc 表 specimen_count 删列前的消费面审计（_work/audit-specimen-count-home.py
// 修正版）——真缺口 = 14 参数无 interface 挂接（无卡不在录入流）；钢筋族 table+rows
// 早已配齐；27 个已挂卡参数 series count 零缺配。
// 本批复卡 12 参数（IP-0003 胶砂强度 / IP-0056 抗折强度 与 cement-compress/flexural
// 已挂家族 IP-0555~0558 疑似新旧重复，排除待人裁，不入本批）。
// T1 迁移锚：12 参数各 ≥1 挂接（shared 种子 append 前必红）。
// T2 悬挂检查：link 的 interface/param 码都必须在字典/界面里存在。
// T3 count/rows 全覆盖：series 字段必带 count、table 字段必带 rows（迁移 Phase 2
// 「录入端只认 f.count」的前置不变量）。
// T4 裁值锚：多试件参数 interface count 钉死裁值（IP-0002=2、
// IP-0217=2、IP-0151=3、IP-0154=3、IP-0201=3）。Phase 3 删列后 interface
// count 面是试件数唯一源，calc 行对账断言已随列删除摘除（2026-11-17）。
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

const interfaces = sharedSeeds("inspection_param_interfaces.json");
const links = sharedSeeds("inspection_param_interface_links.json");
const params = sharedSeeds("inspection_parameters.json");

const SERIES = new Set(["number_series", "input_series", "select_series"]);

const ifaceByCode = new Map(interfaces.map((i) => [i.code as string, i]));
const paramsWithLink = new Set(links.map((l) => l.inspection_parameter_code as string));

// 本批复卡的 12 参数（多试件参数括注裁值 count）
const BATCH: Array<[string, number | null]> = [
  ["IP-0001", null], // 凝结时间 人工读数（初凝/终凝单值）
  ["IP-0002", 2], // 安定性 雷氏夹 ×2
  ["IP-0004", null], // 氯离子含量 单值
  ["IP-0007", null], // 碱含量 单值
  ["IP-0008", null], // 三氧化硫含量 单值
  ["IP-0151", 3], // 最大力下总延伸率 JGJ 107 3 试件
  ["IP-0154", 3], // 残余变形 JGJ 107 3 试件
  ["IP-0201", 3], // 劈裂抗拉强度 3 试件（manual 面）
  ["IP-0202", null], // 静力受压弹性模量 单值
  ["IP-0217", 2], // 细度 两份平行平均
  ["IP-0218", null], // 烧失量 单值
  ["IP-0227", null], // 最优含水率 单值
];

describe("param interface link coverage（specimen_count 迁移 Phase 1）", () => {
  it("T1: 本批 12 参数各 ≥1 挂接（append 前必红）", () => {
    const missing = BATCH.filter(([code]) => !paramsWithLink.has(code));
    expect(
      missing.map(([c]) => c),
      "无挂接参数（须补卡）",
    ).toEqual([]);
  });

  it("T2: 挂接零悬挂——interface 码与 param 码都存在", () => {
    const paramCodes = new Set(params.map((p) => p.code as string));
    const danglingIface = links.filter(
      (l) => !ifaceByCode.has(l.param_interface_code as string),
    );
    const danglingParam = links.filter(
      (l) => !paramCodes.has(l.inspection_parameter_code as string),
    );
    expect(danglingIface.map((l) => l.param_interface_code)).toEqual([]);
    expect(danglingParam.map((l) => l.inspection_parameter_code)).toEqual([]);
  });

  it("T3: series 字段必带 count、table 字段必带 rows（Phase 2 前置不变量）", () => {
    const bad: string[] = [];
    for (const i of interfaces) {
      const cfg = i.config as { fields?: Row[] } | undefined;
      for (const f of cfg?.fields ?? []) {
        const type = f.type as string;
        if (SERIES.has(type) && typeof f.count !== "number") {
          bad.push(`${i.code}/${f.field}(${type}) 缺 count`);
        }
        if (type === "table" && typeof f.rows !== "number") {
          bad.push(`${i.code}/${f.field}(table) 缺 rows`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("T4: 多试件参数裁值钉在 interface 试件数面（Phase 3 删列后唯一源；2026-11-18 表格化批 5 卡换表格形 → table rows 同锚）", () => {
    const ruled = new Map(BATCH.filter(([, n]) => n !== null));
    for (const [code, count] of ruled) {
      const l = links.find((x) => x.inspection_parameter_code === code);
      expect(l, `${code} 无挂接`).toBeDefined();
      const i = ifaceByCode.get(l!.param_interface_code as string)!;
      const counts = ((i.config as { fields?: Row[] }).fields ?? []).flatMap((f) => {
        if (SERIES.has(f.type as string)) return [f.count as number];
        if (f.type === "table") return [f.rows as number];
        return [];
      });
      expect(counts.length, `${i.code} series/table 字段数`).toBeGreaterThan(0);
      for (const c of counts) expect(c, `${i.code} 裁值`).toBe(count);
    }
  });

  // 2026-11-20 收敛批：复验双倍改解析器 config 深拷贝翻倍约定（double 时 rows/count
  // ×2），-retest 变体行退役（4 张卡删除；conn-tensile-retest 停在 11-18 前旧形状的
  // 漂移随之消失）。本 it 防复辟：-retest 后缀码零残留。
  it("T5: -retest 变体码零残留（复验收敛批防复辟——解析器翻倍约定是唯一复验面）", () => {
    const leftovers = interfaces
      .map((i) => i.code as string)
      .filter((c) => c.endsWith("-retest"));
    expect(leftovers).toEqual([]);
  });
});
