// 卡模板骨架回归锚（批 A）：模板 + 现行槽位值 deep-equal 现行种子卡 config。
// 锚源 = shared/seeds/inspection_param_interfaces.json（B1 Phase4 Task 13：
// vendor/generated 镜像退役，锚切唯一源，config 值不变）。
// 深等价失败键 = spec §9 分级表判档反例，禁放宽断言硬过。
import { describe, expect, it } from "vitest";
import { parseFormSchema } from "@/features/data-entry/models/schema";
import { REGISTRY } from "@/features/data-entry/models/algorithms";
import {
  steelTensileCard,
  elongationCard,
  yieldRatioCard,
  superRatioCard,
  rebarBendCard,
  weightDeviationCard,
  weldingTensileCard,
  weldingBendCard,
  cementCompressCard,
  cementFlexuralCard,
} from "@/lib/standard-gen/card-templates";
import { loadSharedSeedRaw } from "../../helpers/shared-seeds";

const paramInterface = loadSharedSeedRaw("inspection_param_interfaces");
const interfaceSeeds = loadSharedSeedRaw("inspection_param_interfaces");

type Row = { code: string; config: unknown };

function currentConfig(code: string): Record<string, unknown> {
  const row = (paramInterface as Row[]).find((r) => r.code === code);
  if (!row) throw new Error(`param-interface 缺卡: ${code}`);
  if (!row.config || typeof row.config !== "object") {
    throw new Error(`param-interface 卡无 config: ${code}`);
  }
  return row.config as Record<string, unknown>;
}

function assertSchemaAndRegistry(templateName: string, config: unknown): void {
  const schema = parseFormSchema(config);
  expect(schema, `${templateName}: parseFormSchema 应非 null`).not.toBeNull();
  for (const computed of schema?.computed ?? []) {
    expect(
      REGISTRY[computed.algorithm],
      `${templateName}: algorithm ${computed.algorithm} 应在 REGISTRY`,
    ).toBeDefined();
    if (computed.variant !== undefined) {
      expect(
        REGISTRY[computed.variant],
        `${templateName}: variant ${computed.variant} 应在 REGISTRY`,
      ).toBeDefined();
    }
  }
}

describe("card-templates", () => {
  it("steelTensileCard: 抗拉代表卡深等价 + 三断言", () => {
    const config = steelTensileCard({
      specimenCount: 2,
      label: "抗拉强度",
      loadsLabel: "最大力",
      highlightMin: 540,
      rows: 2,
    });
    assertSchemaAndRegistry("steelTensileCard", config);
    expect(config).toEqual(currentConfig("rebar-mech-tensile"));
  });

  it("steelTensileCard: 屈服卡槽位差异可表达（单模板）", () => {
    const config = steelTensileCard({
      specimenCount: 2,
      label: "屈服强度",
      loadsLabel: "屈服荷载",
      highlightMin: 400,
      rows: 2,
    });
    assertSchemaAndRegistry("steelTensileCard(yield)", config);
    expect(config).toEqual(currentConfig("rebar-mech-yield"));
  });

  it("elongationCard: 断后伸长率代表卡深等价 + 三断言", () => {
    const config = elongationCard({
      specimenCount: 2,
      label: "断后伸长率",
      rows: 2,
    });
    assertSchemaAndRegistry("elongationCard", config);
    expect(config).toEqual(currentConfig("rebar-mech-elongation"));
  });

  it("elongationCard: agt 变体代表卡深等价 + 三断言", () => {
    const config = elongationCard({
      specimenCount: 2,
      label: "最大力总伸长率",
      variant: "agt",
      rows: 2,
    });
    assertSchemaAndRegistry("elongationCard(agt)", config);
    expect(config).toEqual(currentConfig("rebar-mech-agt"));
  });

  it("yieldRatioCard: 强屈比代表卡深等价 + 三断言", () => {
    const config = yieldRatioCard({
      specimenCount: 2,
      label: "强屈比",
      rows: 2,
    });
    assertSchemaAndRegistry("yieldRatioCard", config);
    expect(config).toEqual(currentConfig("rebar-mech-yield-ratio"));
  });

  it("superRatioCard: 超强比代表卡深等价 + 三断言", () => {
    const config = superRatioCard({
      specimenCount: 2,
      label: "超强比",
      rows: 2,
    });
    assertSchemaAndRegistry("superRatioCard", config);
    expect(config).toEqual(currentConfig("rebar-mech-super-ratio"));
  });

  it("rebarBendCard: 弯曲代表卡深等价 + 三断言", () => {
    const config = rebarBendCard({
      label: "弯曲性能",
      options: ["无裂纹", "裂纹"],
      rows: 2,
    });
    assertSchemaAndRegistry("rebarBendCard", config);
    expect(config).toEqual(currentConfig("rebar-bend"));
  });

  it("weightDeviationCard: 重量偏差代表卡深等价 + 三断言", () => {
    const config = weightDeviationCard({ label: "重量偏差 (%)", rows: 1 });
    assertSchemaAndRegistry("weightDeviationCard", config);
    expect(config).toEqual(currentConfig("rebar-weight-deviation"));
  });
});

// 焊接两形态扩族（批C Task 2）：fixture = _work/welding-card-configs-dump.txt
// 现行 config 字面量（焊接卡是平铺 number_series/input_series/select_series 形状，
// 非 table 六族形状——schema/REGISTRY 断言不适用，deep-equal 为验收锚）。
describe("welding 扩族（批C Task 2）", () => {
  it("weldingTensileCard: 焊接抗拉卡深等价现行 rebar-welding-tensile config", () => {
    const config = weldingTensileCard({
      label: "抗拉强度",
      loadsLabel: "最大荷重",
      count: 3,
      diameter: 22,
    });
    expect(config).toEqual({
      fields: [
        {
          field: "loads",
          type: "number_series",
          label: "最大荷重 (kN)",
          required: true,
          count: 3,
          unit: "kN",
        },
        {
          field: "fractureDistances",
          type: "number_series",
          label: "断口距 (mm)",
          count: 3,
          unit: "mm",
        },
        {
          field: "fractureFeatures",
          type: "input_series",
          label: "断裂特征",
          count: 3,
        },
      ],
      computed: [
        {
          field: "strengths",
          algorithm: "steel_tensile",
          variant: "welding_tensile",
          from: ["loads"],
          label: "抗拉强度 (MPa)",
        },
      ],
      params: { diameter: 22 },
    });
  });

  it("weldingBendCard: 焊接弯曲卡深等价现行 rebar-welding-bend config（无 params 键）", () => {
    const config = weldingBendCard({
      options: ["合格", "不合格"],
      count: 3,
      angleDefault: 90,
      resultDefault: "合格",
    });
    expect(config).toEqual({
      fields: [
        {
          field: "angles",
          type: "number_series",
          label: "弯曲角度 (°)",
          required: true,
          count: 3,
          defaultValue: 90,
          unit: "°",
        },
        {
          field: "results",
          type: "select_series",
          label: "弯曲结果",
          count: 3,
          defaultValue: "合格",
          options: ["合格", "不合格"],
        },
      ],
      computed: [
        {
          field: "verdictDraft",
          algorithm: "manual",
          variant: "welding_bend",
          from: ["results"],
          label: "弯曲性能评定",
        },
      ],
    });
  });
});

// 水泥两形态扩族（批F Task 1）：GB/T 17671-2021 胶砂强度卡。验收锚双钉——
// ① 种子行 live 深等（种子漂移即红，Review Focus 1）；② 字面量钉协议常数（FT-2）。
describe("cement 扩族（批F Task 1）", () => {
  const seedRows = interfaceSeeds as { code: string; config: unknown }[];

  it("cementCompressCard: 深等现行 cement-compress 种子行 config", () => {
    const curated = seedRows.find((r) => r.code === "cement-compress");
    if (!curated) throw new Error("种子行缺失: cement-compress");
    expect(cementCompressCard({ label: "抗压强度" })).toEqual(curated.config);
  });

  it("cementFlexuralCard: 深等现行 cement-flexural 种子行 config", () => {
    const curated = seedRows.find((r) => r.code === "cement-flexural");
    if (!curated) throw new Error("种子行缺失: cement-flexural");
    expect(cementFlexuralCard({ label: "抗折强度" })).toEqual(curated.config);
  });

  it("协议常数钉：count 6/3、破坏荷载 (kN)、area 1600、span 100/width 40（字面量）", () => {
    expect(cementCompressCard({ label: "抗压强度" })).toEqual({
      fields: [
        {
          field: "loads",
          type: "number_series",
          label: "破坏荷载 (kN)",
          required: true,
          count: 6,
          unit: "kN",
        },
      ],
      computed: [
        {
          field: "strengths",
          algorithm: "compressive_strength",
          variant: "gb17671_compress",
          from: ["loads"],
          label: "抗压强度 (MPa)",
        },
      ],
      params: { area: 1600 },
    });
    expect(cementFlexuralCard({ label: "抗折强度" })).toEqual({
      fields: [
        {
          field: "loads",
          type: "number_series",
          label: "破坏荷载 (kN)",
          required: true,
          count: 3,
          unit: "kN",
        },
      ],
      computed: [
        {
          field: "strengths",
          algorithm: "flexural_strength",
          variant: "gb17671_flexural",
          from: ["loads"],
          label: "抗折强度 (MPa)",
        },
      ],
      params: { span: 100, width: 40 },
    });
  });
});
