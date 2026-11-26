// 批R22（2026-11-26 用户报告：建设用砂报告 13 个参数未配置参数界面）。
// 根因：GB/T 14684-2022 junction 13 参数与 inspection_param_interface_links
// 完全脱节（58 条 link 零覆盖；旧守卫 param-interface-link-coverage T1 只钉
// 它自己批次的 12 参数，junction 面无护栏 → 缺口静默）。
// 修复形状（2026-11-20 收敛批设计延续：单值同构参数走 default 卡 + link，零新卡）：
// - 12 单值参数（吸水率/放射性/含水率/含泥量/泥块含量/坚固性/表观密度/堆积密度/
//   空隙率/轻物质含量/有机物含量/贝壳含量）→ 全局 default link（IP-0202 先例）；
// - IP-0170 颗粒级配 → 复用现役 particle-gradation 卡，RN-103-1 作用域
//   （IP-0577 同款——卡 config 为砂 7 筛孔表，RN 作用域防卵石报告串卡）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);
const readSeed = (name: string) =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${name}`), "utf8"),
  ) as Array<Record<string, unknown>>;

const STD = "GB/T 14684-2022";
const REPORT = "RN-103-1";

// 12 单值参数（junction 全集 13 − IP-0170）
const SINGLE_VALUE = [
  "IP-0059", // 吸水率 %
  "IP-0062", // 放射性（无单位）
  "IP-0156", // 含水率 %
  "IP-0171", // 含泥量 %
  "IP-0172", // 泥块含量 %
  "IP-0175", // 坚固性 %
  "IP-0177", // 表观密度 kg/m³
  "IP-0178", // 堆积密度 kg/m³
  "IP-0179", // 空隙率 %
  "IP-0183", // 轻物质含量 %
  "IP-0184", // 有机物含量 %
  "IP-0185", // 贝壳含量 %
];

describe("建设用砂 GB/T 14684-2022 参数界面挂卡（批R22）", () => {
  const junction = readSeed("inspection_standard_parameters.json").filter(
    (r) => r.inspection_standard_code === STD,
  );
  const links = readSeed("inspection_param_interface_links.json");

  it("junction 全集恰 13 参数（钉面：本护栏守护对象不多不少）", () => {
    expect(junction.map((r) => r.inspection_parameter_code).sort()).toHaveLength(13);
  });

  it("junction 13 参数各 ≥1 挂接（append 前必红；junction 面护栏防缺口静默）", () => {
    const withLink = new Set(links.map((l) => l.inspection_parameter_code));
    const missing = junction
      .map((r) => r.inspection_parameter_code as string)
      .filter((c) => !withLink.has(c));
    expect(missing, "无挂接参数（须补 link）").toEqual([]);
  });

  it("12 单值参数 → 全局 default（恰好一条，无任何作用域）", () => {
    for (const p of SINGLE_VALUE) {
      const all = links.filter((l) => l.inspection_parameter_code === p);
      expect(all.length, `${p} link 行数`).toBe(1);
      expect(all[0]!.param_interface_code, `${p} 挂卡`).toBe("default");
      expect(all[0]!.report_name_code, `${p} 应无报告作用域`).toBeNull();
      expect(all[0]!.inspection_standard_code, `${p} 应无标准作用域`).toBeNull();
    }
  });

  it("IP-0170 → particle-gradation（RN-103-1 作用域，IP-0577 同款防串卡）", () => {
    const all = links.filter((l) => l.inspection_parameter_code === "IP-0170");
    expect(all.length, "IP-0170 link 行数").toBe(1);
    expect(all[0]!.param_interface_code).toBe("particle-gradation");
    expect(all[0]!.report_name_code).toBe(REPORT);
    expect(all[0]!.inspection_standard_code).toBeNull();
  });
});
