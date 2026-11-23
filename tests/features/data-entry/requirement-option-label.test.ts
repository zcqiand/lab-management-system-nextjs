import { describe, expect, it } from "vitest";
import { requirementOptionLabel } from "@/features/data-entry/models/requirement";
import type { TechnicalRequirement as InspectionTechnicalRequirement } from "@/api/endpoints/model";

// 批57/账 57①：技术要求选择器 option 文本拼 model/grade/spec 维度注记——
// F类/C类 同限值行渲染成相同选项（溯源可辨性损失）的修法面。
// 判定正确性不受影响（存限值文本）；本 helper 只改显示文本，value 仍存 requirementLabel。

function row(
  over: Partial<InspectionTechnicalRequirement>,
): InspectionTechnicalRequirement {
  return {
    id: "req-1",
    tenantId: "TENANT-001",
    inspectionObjectCode: "OBJ-SP01-P7",
    inspectionParameterCode: "IP-0560",
    judgmentStandardCode: "GB/T 1596-2017",
    valueType: "numeric",
    comparison: "≤",
    maxValue: 2.6,
    unit: "g/cm³",
    judgmentMode: "automatic",
    verificationStatus: "verified",
    sortOrder: 1,
    createdAt: "",
    updatedAt: "",
    ...over,
  } as InspectionTechnicalRequirement;
}

describe("requirementOptionLabel 维度注记（批57）", () => {
  it("无维度行 = 纯 requirementLabel（零视觉变化面）", () => {
    expect(requirementOptionLabel(row({}))).toBe("≤ 2.6 g/cm³");
  });

  it("model 维度行拼注记：≤ 2.6 g/cm³（C类）", () => {
    expect(requirementOptionLabel(row({ model: "C类" }))).toBe("≤ 2.6 g/cm³（C类）");
  });

  it("grade/spec 维度行拼注记；多维度 · 连接", () => {
    expect(requirementOptionLabel(row({ grade: "Ⅰ" }))).toBe("≤ 2.6 g/cm³（Ⅰ）");
    expect(requirementOptionLabel(row({ spec: "拌制砂浆和混凝土用", grade: "Ⅱ" }))).toBe(
      "≤ 2.6 g/cm³（Ⅱ·拌制砂浆和混凝土用）",
    );
  });

  it("同限值不同维度（F类/C类）label 可辨（账 57① 动机面）", () => {
    const f = requirementOptionLabel(row({ model: "F类" }));
    const c = requirementOptionLabel(row({ model: "C类" }));
    expect(f).not.toBe(c);
  });
});

describe("requirementOptionLabel 标准号注记（2026-11-23）", () => {
  // 动机：氯离子同参数 7 行跨 7 标准，同限值行（≤0.06 有 3 个标准给出）在
  // 候选下拉里不可辨。标准号注记是集合级歧义面：仅候选集跨多标准时启用
  //（withStd 由 renderer 判），单标准卡零视觉变化。
  it("withStd=true 拼标准号注记", () => {
    expect(requirementOptionLabel(row({}), true)).toBe("≤ 2.6 g/cm³（GB/T 1596-2017）");
  });

  it("withStd 与 model 维度共存：维度在前标准号殿后 · 连接", () => {
    expect(requirementOptionLabel(row({ model: "C类" }), true)).toBe(
      "≤ 2.6 g/cm³（C类·GB/T 1596-2017）",
    );
  });

  it("withStd=false 零视觉变化（向后兼容面）", () => {
    expect(requirementOptionLabel(row({ model: "C类" }))).toBe("≤ 2.6 g/cm³（C类）");
  });
});
