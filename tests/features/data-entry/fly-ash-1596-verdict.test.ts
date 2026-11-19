// 单项评定判定核验收（批CE6/CE7 导入面 × autoVerdict 接缝，2026-11-19）：
// GB/T 1596-2017 tech-req 29 行（verified+automatic 全量）在运行时判定逻辑
// autoVerdict（cement-strength.ts，≥/≤/range 三形）下逐行边界判定语义正确。
// 「上屏录入即验收」自动化层1——行数据直读 shared/seeds 唯一源（限值被改即红），
// 判定逻辑与 DynamicFormRenderer 运行时同源（consistency.test.ts 先例形状）。
// 注：层2（dom 录入即验收）与层3（端到端 FM 样品可达）前置缺口另批——
// 8 参数零界面卡（GenericParamCard 无判定路径）/REGISTRY 无粉煤灰算法/
// FM 样品维度不匹配（suite HISTORY 挂账在案）。
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../../helpers/shared-seeds";
import { autoVerdict } from "@/features/data-entry/models/cement-strength";
import type { TechnicalRequirementRow as InspectionTechnicalRequirement } from "@/features/data-entry/models/types";

type Row = Record<string, unknown>;

const techReqs = loadSharedSeedRaw("inspection_technical_requirements") as Row[];

const ROWS_1596 = techReqs.filter((r) => r.judgment_standard_code === "GB/T 1596-2017");

/** 种子 snake_case 行 → autoVerdict 消费的 camelCase 判定面（判定消费字段 + 骨架字段）。 */
function verdictReq(r: Row): InspectionTechnicalRequirement {
  return {
    id: `seed-${String(r.sort_order)}`,
    inspectionObjectCode: String(r.inspection_object_code),
    inspectionParameterCode: String(r.inspection_parameter_code),
    judgmentStandardCode: String(r.judgment_standard_code),
    valueType: r.value_type as InspectionTechnicalRequirement["valueType"],
    comparison: r.comparison as InspectionTechnicalRequirement["comparison"],
    minValue: (r.min_value ?? undefined) as number | undefined,
    maxValue: (r.max_value ?? undefined) as number | undefined,
    judgmentMode: r.judgment_mode as InspectionTechnicalRequirement["judgmentMode"],
    verificationStatus:
      r.verification_status as InspectionTechnicalRequirement["verificationStatus"],
    sortOrder: Number(r.sort_order),
    createdAt: "",
    updatedAt: "",
  } as InspectionTechnicalRequirement;
}

describe("1596 判定核验收：tech-req 29 行 × autoVerdict", () => {
  it("用例1 导出面钉：29 行全 verified+automatic，comparison ∈ {≥,≤} 且判定值非空（autoVerdict 可判面 100%）", () => {
    expect(ROWS_1596.length).toBe(29);
    const bad: string[] = [];
    for (const r of ROWS_1596) {
      const key = `${r.inspection_parameter_code}/${r.grade || "-"}${r.model || "-"}`;
      if (r.verification_status !== "verified" || r.judgment_mode !== "automatic") {
        bad.push(`${key}: status/mode 面`);
      }
      const cmp = r.comparison;
      const judgeable =
        (cmp === "≤" && r.max_value != null) ||
        (cmp === "≥" && r.min_value != null) ||
        ((cmp === "range" || r.value_type === "range") &&
          r.min_value != null &&
          r.max_value != null);
      if (!judgeable) bad.push(`${key}: comparison=${String(cmp)} 无判定值`);
    }
    expect(bad, "verified+automatic 行必须全部 autoVerdict 可判").toEqual([]);
  });

  it("用例2 逐行边界判定：≤ 行 max 合格/max+ε 不合格；≥ 行 min 合格/min-ε 不合格", () => {
    expect(ROWS_1596.length).toBeGreaterThan(0);
    for (const r of ROWS_1596) {
      const req = verdictReq(r);
      const key = String(r.inspection_parameter_code);
      if (req.comparison === "≤" && req.maxValue != null) {
        expect(autoVerdict(req.maxValue, req), `${key} 边界=${req.maxValue}`).toBe(
          "合格",
        );
        expect(
          autoVerdict(req.maxValue + 0.0001, req),
          `${key} 越界=${req.maxValue + 0.0001}`,
        ).toBe("不合格");
      } else if (req.comparison === "≥" && req.minValue != null) {
        expect(autoVerdict(req.minValue, req), `${key} 边界=${req.minValue}`).toBe(
          "合格",
        );
        expect(
          autoVerdict(req.minValue - 0.0001, req),
          `${key} 越界=${req.minValue - 0.0001}`,
        ).toBe("不合格");
      } else {
        // range 或无值行：明确不可静默放行
        throw new Error(`未覆盖判定形状: ${key} comparison=${req.comparison}`);
      }
    }
  });

  it("用例3 维度抽核钉值：细度三级 12/30/45、总量 F≥70/C≥50、SO3 按 spec 分流 3.0 vs 3.5", () => {
    const fineness = ROWS_1596.filter((r) => r.inspection_parameter_code === "IP-0549");
    expect(
      fineness.map((r) => r.max_value).sort((a, b) => Number(a) - Number(b)),
    ).toEqual([12, 30, 45]);
    // 总量 4 行 = 表1（续）×F/C + 表2×F/C（同值跨表，spec 分流共存）
    const total = ROWS_1596.filter((r) => r.inspection_parameter_code === "IP-0568");
    expect(total.map((r) => [r.model, r.min_value]).sort()).toEqual([
      ["C类", 50],
      ["C类", 50],
      ["F类", 70],
      ["F类", 70],
    ]);
    const so3 = ROWS_1596.filter((r) => r.inspection_parameter_code === "IP-0008");
    expect(so3.map((r) => [r.spec, r.max_value])).toEqual([
      ["拌制砂浆和混凝土用", 3],
      ["水泥活性混合材料用", 3.5],
    ]);
    // spec 分流面：18 拌制砂浆和混凝土用 / 10 水泥活性混合材料用 / 1 条款行（全空哨兵）
    const specCount = (s: string) => ROWS_1596.filter((r) => r.spec === s).length;
    expect(specCount("拌制砂浆和混凝土用")).toBe(18);
    expect(specCount("水泥活性混合材料用")).toBe(10);
    expect(specCount("")).toBe(1);
  });

  it("用例4 判定不可判形状：缺判定值行 autoVerdict 返回 ''（不误判合格）", () => {
    expect(autoVerdict(12, undefined)).toBe("");
    const noMax = verdictReq({ ...ROWS_1596[0], max_value: null, comparison: "≤" });
    expect(autoVerdict(12, noMax)).toBe("");
    const noMin = verdictReq({ ...ROWS_1596[0], min_value: null, comparison: "≥" });
    expect(autoVerdict(12, noMin)).toBe("");
  });
});
