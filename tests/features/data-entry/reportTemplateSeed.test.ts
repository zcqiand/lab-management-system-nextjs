import { describe, it, expect, beforeAll } from "vitest";
import {
  mockResult,
  inferUnit,
  requirementFor,
} from "@/features/data-entry/reportTemplateSeed";
import { initReportTemplateCaches } from "./helpers/initReportTemplateCaches";

// B1 Phase3 9b：缓存改 SDK 异步装载 → 测试经 shared/seeds 注入（不经 bundle JSON）。
beforeAll(() => initReportTemplateCaches());

describe("reportTemplateSeed", () => {
  it("同 parameterCode 确定性输出（含 data 快照）", () => {
    const a = mockResult("IP-0001");
    const b = mockResult("IP-0001");
    expect(a).toEqual(b);
    expect(a.data).toEqual(b.data);
  });

  it("不同 parameterCode 产生不同检测值", () => {
    // 排除巧合：两个真实 code 的 jcz 不应相等
    expect(mockResult("IP-0001").jcz).not.toEqual(mockResult("IP-0086").jcz);
  });

  it("inferUnit 按关键字推断", () => {
    expect(inferUnit("抗压强度")).toBe("MPa");
    expect(inferUnit("含泥量")).toBe("%");
    expect(inferUnit("凝结时间")).toBe("min");
    expect(inferUnit("细度模数")).toBe(""); // 无匹配规则
    expect(inferUnit("密度")).toBe("kg/m³");
    expect(inferUnit("氯离子含量")).toBe("%"); // 含量 → %
    expect(inferUnit("屈服强度")).toBe("MPa");
    expect(inferUnit("直径")).toBe("mm");
  });

  it("requirementFor 取该参数首条真技术要求（shared 种子全量 125 行，find() 首匹配）", () => {
    // IP-0086 屈服强度 ≥400（首行）
    expect(requirementFor("IP-0086").jz).toBe("≥ 400");
    expect(requirementFor("IP-0086").req?.minValue).toBe(400);
    // IP-0087 抗拉强度 ≥540
    expect(requirementFor("IP-0087").jz).toBe("≥ 540");
    // IP-0055 抗压强度 ≥30
    expect(requirementFor("IP-0055").jz).toBe("≥ 30");
    // B1 9b 数据面更新：bundle 时代只有 5 条精选 demo 行（IP-0004 ≤0.06 / IP-0171 ≤3）；
    // shared 种子全量 125 行中两参数首行 min/max 均为 null（分档值在后续 grade 行）→
    // 首匹配落空 = 模板化描述。分档展示走 requirementsByGrade / 二维 sieve 路径。
    expect(requirementFor("IP-0004").jz).toBe("符合相应标准要求");
    expect(requirementFor("IP-0171").jz).toBe("符合相应标准要求");
  });

  it("requirementFor 无技术要求时返回模板化描述且 req 为 undefined", () => {
    const r = requirementFor("IP-0001");
    expect(r.req).toBeUndefined();
    expect(r.jz).toBe("符合相应标准要求");
  });

  it("IP-0086 屈服强度 mock 值 ≥ 400 且单位 MPa 且合格", () => {
    const m = mockResult("IP-0086");
    expect(m.dw).toBe("MPa");
    expect(Number(m.jcz)).toBeGreaterThanOrEqual(400);
    expect(m.jd).toBe("合格");
  });

  it("IP-0004 氯离子首行无边界值 → 无真技术要求，mock 落百分比兜底区间", () => {
    const m = mockResult("IP-0004");
    expect(m.dw).toBe("%");
    const v = Number(m.jcz);
    expect(v).toBeGreaterThanOrEqual(0.5); // PERCENT_FALLBACK_RANGE
    expect(v).toBeLessThanOrEqual(8);
    expect(m.jd).toBe("合格");
  });

  it("IP-0055 抗压强度 单位 MPa 且值落在推断区间 [25,50]", () => {
    const m = mockResult("IP-0055");
    expect(m.dw).toBe("MPa");
    const v = Number(m.jcz);
    expect(v).toBeGreaterThanOrEqual(30); // 真下限
    expect(v).toBeLessThanOrEqual(50);
  });

  it("无技术要求参数：单位按名推断、jd 合格、jcz 非空", () => {
    // IP-0001 凝结时间 → min
    const m = mockResult("IP-0001");
    expect(m.dw).toBe("min");
    expect(m.jd).toBe("合格");
    expect(m.jcz.length).toBeGreaterThan(0);
    const v = Number(m.jcz);
    expect(v).toBeGreaterThanOrEqual(90); // RANGE_RULES 凝结时间 [90,300]
    expect(v).toBeLessThanOrEqual(300);
  });

  it("requirement 参数覆盖内部技术要求文案但不影响数值与 data", () => {
    const plain = mockResult("IP-0086");
    const overridden = mockResult("IP-0086", "客户特别要求 ≥420");
    // 数值仍按真技术要求（≥400）确定性生成
    expect(overridden.jcz).toBe(plain.jcz);
    expect(overridden.dw).toBe(plain.dw);
    expect(overridden.jd).toBe("合格");
    // ADR-0056：data 快照同样不受 requirement 影响
    expect(overridden.data).toEqual(plain.data);
  });

  it("强度类 mock 的 data 快照照强度卡 JSON 键形状（strengths/representative）", () => {
    const m = mockResult("IP-0086"); // 屈服强度 → MPa
    const arr = (m.data.strengths as number[]) ?? [];
    expect(arr.length).toBeGreaterThan(0);
    expect(arr[0]).toBe(Number(m.jcz));
  });

  it('未知 code（name 查不到）走 fallback：jcz="—" dw="" jd="合格" data={}', () => {
    const m = mockResult("IP-9999-strong");
    expect(m).toEqual({ jcz: "—", dw: "", jd: "合格", data: {} });
  });
});
