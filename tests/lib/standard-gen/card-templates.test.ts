// 卡模板骨架回归锚（批 A）：模板 + 现行槽位值 deep-equal 现行种子卡 config。
// 锚源 = src/data/generated/inspection-param-interface.json（正式件镜像，非 _work 过程件）。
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
} from "@/lib/standard-gen/card-templates";
import paramInterface from "../../../src/data/generated/inspection-param-interface.json";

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
