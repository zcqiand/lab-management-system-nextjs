// 样品界面配置生成面 · 种子护栏（spec §4b / plan Task 4 Step 1）。
// 守护对象：shared/seeds 静态 JSON 单面（B1 唯一源格局）——
//  1. jointType options 收口（JGJ 107-2016 五接头类型，2026-11-14 人裁）
//  2. 五 sri 行结构不变式（code/name/version/config 形状齐全）
//  3. 字典首批行数（按需供货：brands P1=4 / grades 细骨料=1 / models P5=1 /
//     specs P1=2 / specs P2=6）
// RED 基线：现行种子 jointType options=[]（清单 --write 前必然红）。
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";

interface InterfaceSeedRow {
  code: string;
  name: string;
  version: number;
  config: { fields: { field: string; type: string; options?: string[] }[] };
}

interface DictSeedRow {
  code: string;
  inspection_object_code: string;
  name: string;
  remark: string;
  sort_order: number;
}

const SRI_CODES = [
  "sri-rebar-mech",
  "sri-mech-joint",
  "sri-welding",
  "sri-concrete-strength",
  "sri-concrete-impermeability",
] as const;

const JOINT_TYPE_OPTIONS = [
  "套筒挤压接头",
  "锥螺纹接头",
  "剥肋滚轧直螺纹接头",
  "直接滚轧直螺纹接头",
  "镦粗直螺纹接头",
] as const;

describe("specimen 种子护栏：jointType options 收口（JGJ 107-2016）", () => {
  const rows = loadSharedSeedRaw(
    "inspection_report_name_interfaces",
  ) as InterfaceSeedRow[];

  it("sri-mech-joint jointType options = JGJ 107-2016 五接头类型", () => {
    const row = rows.find((r) => r.code === "sri-mech-joint");
    expect(row).toBeDefined();
    const jt = row!.config.fields.find((f) => f.field === "jointType");
    expect(jt).toBeDefined();
    expect(jt!.type).toBe("select");
    expect(jt!.options).toEqual([...JOINT_TYPE_OPTIONS]);
  });

  it("五 sri 行结构不变式：code/name/version/config.fields 齐全", () => {
    for (const code of SRI_CODES) {
      const row = rows.find((r) => r.code === code);
      expect(row, `缺行: ${code}`).toBeDefined();
      expect(row!.name.length).toBeGreaterThan(0);
      expect(row!.version).toBeGreaterThanOrEqual(1);
      expect(row!.config.fields.length).toBeGreaterThan(0);
    }
  });
});

describe("specimen 种子护栏：字典首批（按需供货）", () => {
  it("brands OBJ-SP01-P1 = 4 行（32.5/32.5R/42.5/42.5R，无补全后缀）", () => {
    const rows = loadSharedSeedRaw("inspection_brands") as DictSeedRow[];
    const p1 = rows.filter((r) => r.inspection_object_code === "OBJ-SP01-P1");
    expect(p1.map((r) => r.name).sort()).toEqual(["32.5", "32.5R", "42.5", "42.5R"]);
    for (const r of p1) {
      expect(r.name).not.toContain("seed 补全");
      expect(r.remark).toBe("");
    }
  });

  it("grades 细骨料 1区收敛 + models P5 C30", () => {
    const grades = loadSharedSeedRaw("inspection_grades") as DictSeedRow[];
    const fine = grades.filter((r) => r.inspection_object_code === "OBJ-SP01-P3-细骨料");
    expect(fine.map((r) => r.name)).toContain("1区");
    for (const r of fine.filter((x) => x.name === "1区")) {
      expect(r.name).toBe("1区");
      expect(r.remark).toBe("");
    }
    const models = loadSharedSeedRaw("inspection_models") as DictSeedRow[];
    const c30 = models.find(
      (r) => r.inspection_object_code === "OBJ-SP01-P5" && r.name === "C30",
    );
    expect(c30).toBeDefined();
    expect(c30!.remark).toBe("");
  });

  it("specs P1=2 行（3d/28d）+ P2=6 行（Φ 分段）", () => {
    const rows = loadSharedSeedRaw("inspection_specs") as DictSeedRow[];
    const p1 = rows.filter((r) => r.inspection_object_code === "OBJ-SP01-P1");
    expect(p1.map((r) => r.name).sort()).toEqual(["28d", "3d"]);
    const p2 = rows
      .filter((r) => r.inspection_object_code === "OBJ-SP01-P2")
      .map((r) => r.name);
    for (const name of ["Φ6~12", "Φ6~25", "Φ14~20", "Φ22~50", "Φ28~40", "Φ>40~50"]) {
      expect(p2, `缺 specs P2 行: ${name}`).toContain(name);
    }
    for (const r of rows.filter(
      (x) =>
        (x.inspection_object_code === "OBJ-SP01-P1" ||
          x.inspection_object_code === "OBJ-SP01-P2") &&
        ["3d", "28d", "Φ6~12", "Φ6~25"].includes(x.name),
    )) {
      expect(r.remark).toBe("");
    }
  });

  it("specs P7=2 行（1596 用途二值，批57/账 57② 供货）", () => {
    // 2026-11-19 批57：粉煤灰样品界面配置 spec 字典按需供货——GB/T 1596-2017
    // tech-req spec 维度实值（表1/表2 用途面），1596 tech-req 29 行消费
    const rows = loadSharedSeedRaw("inspection_specs") as DictSeedRow[];
    const p7 = rows
      .filter((r) => r.inspection_object_code === "OBJ-SP01-P7")
      .map((r) => r.name);
    expect(p7).toContain("拌制砂浆和混凝土用");
    expect(p7).toContain("水泥活性混合材料用");
  });
});
