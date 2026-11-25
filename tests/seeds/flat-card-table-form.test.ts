// 参数卡表格化批（2026-11-18 用户裁定两则 + 图示）：
// ①「凝结时间参数界面布局应改成表格形式，其他类似的也要改成表格形式」
//   图示：表头「凝结时间(min)」列 初凝(min)/标准要求(min)/终凝(min)/标准要求(min)
// ②「氯离子含量界面布局应改成表格形式，一般都需要有技术要求，其他类似的也要改成表格形式」
//   图示：技术要求 / ✳检测结果 / 评定（评定保留卡头右上角自动评定，表内不做——
//   GB 175 氯离子行 max=null 技术要求面未拆，机判不成立，裁定在案）。
// 2026-11-20 收敛批（用户裁定「同构卡直接用默认卡+link 引用；单位由参数传入」）：
//   20 张纯单值同构卡（rows=1 + 技术要求(req_select)/检测结果(unit)(input) 两列）
//   全部删除，link 重指 default；列头单位由渲染端按 tech-req 行 unit（优先）/
//   参数字典 unit（兜底）动态注入——本文件钉收敛面：删卡面/link 重指面/
//   无列头写死单位面/default 卡形状面；多行表卡（凝结时间）与 computed 卡不收敛，
//   形状钉留在本文件与 formula-calc-wiring.test.ts。
// 渲染行为（table/req_select/单位注入通用面）由 DynamicFormRenderer.dom 覆盖。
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

const interfaces = readSeed("inspection_param_interfaces.json");
const byCode = (code: string) =>
  interfaces.find((r) => r.code === code) as {
    code: string;
    name: string;
    version: number;
    config: { fields: Array<Record<string, unknown>> };
  };

type Col = { field: string; label: string; mode: string };

// 收敛批删除的 20 张单值同构卡 → 承接参数（link 重指 default）
const MERGED: Array<[string, string]> = [
  ["cement-chloride", "IP-0004"],
  ["cement-alkali", "IP-0007"],
  ["cement-so3", "IP-0008"],
  ["cement-loss-on-ignition", "IP-0218"],
  ["concrete-elastic-modulus", "IP-0202"],
  ["soil-optimum-moisture", "IP-0227"],
  ["cement-mgo", "IP-0006"],
  ["cement-fineness-surface", "IP-0548"],
  ["cement-initial-set", "IP-0550"],
  ["cement-final-set", "IP-0551"],
  ["cement-soundness-boil", "IP-0552"],
  ["cement-soundness-autoclave", "IP-0553"],
  ["cement-water-requirement", "IP-0638"],
  ["flyash-fineness", "IP-0549"],
  ["flyash-water-requirement-ratio", "IP-0219"],
  ["flyash-activity-index", "IP-0221"],
  ["flyash-moisture-content", "IP-0565"],
  ["flyash-free-calcium-oxide", "IP-0403"],
  ["flyash-density", "IP-0074"],
  ["flyash-calcium-sulfite-hemihydrate", "IP-0637"],
];

describe("平铺卡表格化（2026-11-18 表格化批种子护栏；多行表卡形状）", () => {
  it("cement-setting-time v2：表格 初凝/标准要求/终凝/标准要求（图示形状）", () => {
    const i = byCode("cement-setting-time");
    expect(i.version).toBe(2);
    const table = i.config.fields[0] as Record<string, unknown>;
    expect(table.type).toBe("table");
    expect(table.rows).toBe(2);
    const cols = table.columns as Col[];
    expect(cols.map((c) => c.label)).toEqual([
      "初凝 (min)",
      "标准要求 (min)",
      "终凝 (min)",
      "标准要求 (min)",
    ]);
    expect(cols.map((c) => c.mode)).toEqual([
      "input",
      "req_select",
      "input",
      "req_select",
    ]);
    expect(table.showLabel).toBe(false);
  });
});

describe("收敛批：单值同构卡→默认卡+link（2026-11-20 用户裁定）", () => {
  it("20 张单值同构卡已删除（渲染统一走 default）", () => {
    for (const [code] of MERGED) {
      expect(byCode(code), `${code} 应已删除`).toBeUndefined();
    }
  });

  it("20 参数 link 重指 default 且恰好一条（append 前必红）", () => {
    // 2026-11-21 批F2 收官修正：IP-0004/0007/0008/0218/0403 五参数获专用
    // formula 卡（cement-chem-*），default 旧 link 随批摘除（IP-0568 挂真卡
    // 摘 default 先例）——resolveInterfaceByParam pool[0] 先落库先赢，残留
    // default=新卡被遮蔽（用户上屏验收发现）。其余 15 参数维持 default。
    const F2_REALLOCATED: Record<string, string> = {
      "IP-0004": "cement-chem-chloride",
      "IP-0007": "cement-chem-alkali",
      "IP-0008": "cement-chem-sulfate",
      "IP-0218": "cement-chem-loi",
      "IP-0403": "cement-chem-fcao",
      // MgO 三参数三卡批（2026-11-25 人批）：IP-0006 default link 重指
      // EDTA 差减法 formula 卡（同批 F2 五参数先例）。
      "IP-0006": "cement-chem-mgo-edta",
    };
    const links = readSeed("inspection_param_interface_links.json") as Array<
      Record<string, unknown>
    >;
    for (const [code, paramCode] of MERGED) {
      const old = links.filter((l) => l.param_interface_code === code);
      expect(old.length, `${code} 残留 link`).toBe(0);
      const all = links.filter((l) => l.inspection_parameter_code === paramCode);
      const realloc = F2_REALLOCATED[paramCode];
      if (realloc) {
        expect(all.length, `${paramCode} link 行数`).toBe(1);
        expect(all[0]!["param_interface_code"], `${paramCode} 挂卡`).toBe(realloc);
      } else {
        const hits = all.filter((l) => l.param_interface_code === "default");
        expect(hits.length, `${paramCode}→default link 缺失`).toBe(1);
        expect(all.length, `${paramCode} link 行数`).toBe(1);
      }
    }
  });

  it("无列头写死单位：全 interfaces 无「检测结果 (…)」形 label（单位走渲染端注入）", () => {
    for (const i of interfaces) {
      const fields = (i.config as { fields?: Array<Record<string, unknown>> }).fields;
      for (const f of fields ?? []) {
        const cols = f.columns as Col[] | undefined;
        if (!Array.isArray(cols)) continue;
        for (const c of cols) {
          expect(c.label, `${i.code}/${c.field}`).not.toMatch(/^检测结果 \(/);
        }
      }
    }
  });

  it("default 兜底卡 v2：更名「默认卡」+ 表格 技术要求(req_select)+检测结果(input)（纯标签无单位后缀）", () => {
    const i = byCode("default");
    expect(i.name).toBe("默认卡");
    expect(i.version).toBe(2);
    const table = i.config.fields[0] as Record<string, unknown>;
    expect(table.type).toBe("table");
    expect(table.rows).toBe(1);
    expect(table.showLabel).toBe(false);
    const cols = table.columns as Col[];
    expect(cols.map((c) => c.mode)).toEqual(["req_select", "input"]);
    expect(cols[0]!.label).toBe("技术要求");
    expect(cols[1]!.label).toBe("检测结果");
  });
});
