import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../../helpers/shared-seeds";
import {
  assembleInterfaceConfig,
  type InterfaceCandidate,
} from "@/lib/standard-gen/interface-config-assembler";

// 批C Task 7：P3 config 装配器——每族一例复用批 A/Task 2 既有深等价锚槽位值，
// 输出 deep-equal 现行种子卡 config（锚源同 card-templates.test.ts）。
// B1 Phase4 Task 13：锚切 shared/seeds 唯一源（vendor/generated 镜像退役）。
const paramInterface = loadSharedSeedRaw("inspection_param_interfaces");
const interfaceSeeds = loadSharedSeedRaw("inspection_param_interfaces");

type Row = { code: string; config: unknown };

function currentConfig(code: string): unknown {
  const row = (paramInterface as Row[]).find((r) => r.code === code);
  if (!row) throw new Error(`param-interface 缺卡: ${code}`);
  return row.config;
}

const base = (over: Partial<InterfaceCandidate> = {}): InterfaceCandidate => ({
  parameterCode: "IP-0086",
  standardCode: "GB/T 228.1-2021",
  interfaceCode: "rebar-mech-tensile",
  templateKey: "steel_tensile",
  label: "抗拉强度",
  specimenCount: 2,
  loadsLabel: "最大力",
  highlightMin: 540,
  rows: 2,
  terms: [
    { term: "最大力", clause: "表6", sourcePage: 10, sourceHash: "c645c4a848ee34ae" },
  ],
  confidence: "HIGH",
  evidence: "表6 锚",
  ...over,
});

describe("assembleInterfaceConfig · 九键映射八函数（批C Task 7）", () => {
  it("① steel_tensile → 深等价现行 rebar-mech-tensile", () => {
    expect(assembleInterfaceConfig(base())).toEqual(currentConfig("rebar-mech-tensile"));
  });

  it("① elongation → 深等价现行 rebar-mech-elongation", () => {
    const c = base({
      templateKey: "elongation",
      interfaceCode: "rebar-mech-elongation",
      label: "断后伸长率",
      loadsLabel: undefined,
      highlightMin: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-mech-elongation"));
  });

  it("① elongation_agt → 深等价现行 rebar-mech-agt（同落 elongationCard 变体）", () => {
    const c = base({
      templateKey: "elongation_agt",
      interfaceCode: "rebar-mech-agt",
      label: "最大力总伸长率",
      loadsLabel: undefined,
      highlightMin: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-mech-agt"));
  });

  it("① yield_ratio → 深等价现行 rebar-mech-yield-ratio", () => {
    const c = base({
      templateKey: "yield_ratio",
      interfaceCode: "rebar-mech-yield-ratio",
      label: "强屈比",
      loadsLabel: undefined,
      highlightMin: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-mech-yield-ratio"));
  });

  it("① super_ratio → 深等价现行 rebar-mech-super-ratio", () => {
    const c = base({
      templateKey: "super_ratio",
      interfaceCode: "rebar-mech-super-ratio",
      label: "超强比",
      loadsLabel: undefined,
      highlightMin: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-mech-super-ratio"));
  });

  it("① rebar_bend → 深等价现行 rebar-bend", () => {
    const c = base({
      templateKey: "rebar_bend",
      interfaceCode: "rebar-bend",
      label: "弯曲性能",
      options: ["无裂纹", "裂纹"],
      loadsLabel: undefined,
      highlightMin: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-bend"));
  });

  it("① weight_deviation → 深等价现行 rebar-weight-deviation（rows 缺省 1）", () => {
    const c = base({
      templateKey: "weight_deviation",
      interfaceCode: "rebar-weight-deviation",
      label: "重量偏差 (%)",
      rows: undefined,
      loadsLabel: undefined,
      highlightMin: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-weight-deviation"));
  });

  it("① welding_tensile → 深等价现行 rebar-welding-tensile（count=specimenCount）", () => {
    const c = base({
      templateKey: "welding_tensile",
      interfaceCode: "rebar-welding-tensile",
      label: "抗拉强度",
      loadsLabel: "最大荷重",
      specimenCount: 3,
      diameter: 22,
      highlightMin: undefined,
      rows: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-welding-tensile"));
  });

  it("① welding_bend → 深等价现行 rebar-welding-bend", () => {
    const c = base({
      templateKey: "welding_bend",
      interfaceCode: "rebar-welding-bend",
      label: "弯曲性能",
      options: ["合格", "不合格"],
      specimenCount: 3,
      angleDefault: 90,
      resultDefault: "合格",
      loadsLabel: undefined,
      highlightMin: undefined,
      rows: undefined,
    });
    expect(assembleInterfaceConfig(c)).toEqual(currentConfig("rebar-welding-bend"));
  });

  it("② 未知 templateKey → throw fail-fast", () => {
    const c = base({ templateKey: "not_a_family" });
    expect(() => assembleInterfaceConfig(c)).toThrow();
  });

  it("③ steel_tensile 缺 specimenCount 且 rows 未给 → throw（A 档缺源）", () => {
    const c = base({ specimenCount: undefined as unknown as number, rows: undefined });
    expect(() => assembleInterfaceConfig(c)).toThrow();
  });
});

// 水泥两键（批F Task 2）：装配深等现行种子行 config（种子漂移即红，Review Focus 1 同款锚）。
describe("cement 键装配（批F Task 2）", () => {
  const seedRows = interfaceSeeds as { code: string; config: unknown }[];

  it("cement_compress/cement_flexural：candidate 装配深等现行种子行 config", () => {
    const compress = assembleInterfaceConfig({
      parameterCode: "IP-0556",
      standardCode: "GB/T 17671-2021",
      interfaceCode: "cement-compress",
      templateKey: "cement_compress",
      label: "抗压强度",
      specimenCount: 6,
      terms: [],
      confidence: "HIGH",
      evidence: "测试",
    });
    expect(compress).toEqual(seedRows.find((r) => r.code === "cement-compress")!.config);
    const flexural = assembleInterfaceConfig({
      parameterCode: "IP-0555",
      standardCode: "GB/T 17671-2021",
      interfaceCode: "cement-flexural",
      templateKey: "cement_flexural",
      label: "抗折强度",
      specimenCount: 3,
      terms: [],
      confidence: "HIGH",
      evidence: "测试",
    });
    expect(flexural).toEqual(seedRows.find((r) => r.code === "cement-flexural")!.config);
  });

  it("cement 键缺 label → throw fail-fast（steel_tensile 缺 loadsLabel 同款）", () => {
    expect(() =>
      assembleInterfaceConfig({
        parameterCode: "IP-0556",
        standardCode: "",
        interfaceCode: "cement-compress",
        templateKey: "cement_compress",
        label: "",
        specimenCount: 6,
        terms: [],
        confidence: "HIGH",
        evidence: "测试",
      }),
    ).toThrow();
  });
});
