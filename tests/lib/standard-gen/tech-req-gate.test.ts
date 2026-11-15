import { describe, expect, it } from "vitest";
// 批G Task 1 域化：domain 显式必传（禁默认域兜底），照批E interface/calc 先例
import {
  enrichNumericLimits,
  limitKey,
  runTechReqGate,
  type CandidateConfidence,
  type TechReqCandidate,
  type TechReqSeedRow,
} from "@/lib/standard-gen/tech-req-gate";

// fixture 值取自种子实测行（src/seeds/inspection_technical_requirements.json，
// IP-0086 HRB400 @ GB 1499.2-2024）——25 键 snake_case。
const genRow = (over: Partial<TechReqSeedRow> = {}): TechReqSeedRow => ({
  inspection_object_code: "OBJ-SP01-P2",
  inspection_parameter_code: "IP-0086",
  judgment_standard_code: "GB 1499.2-2024",
  conditions: "",
  value_type: "numeric",
  min_value: null,
  max_value: null,
  target_value: "",
  expression: "≥400",
  unit: "MPa",
  comparison: "≥",
  judgment_mode: "automatic",
  verification_status: "draft",
  clause: "表6",
  source_page: 10,
  source_hash: "c645c4a848ee34ae",
  brand: "HRB400",
  model: null,
  grade: null,
  spec: null,
  sieve: "",
  remark: "",
  sort_order: 0,
  created_at: "",
  updated_at: "",
  ...over,
});

// 人工 verified 行原样（unit ""/clause "" 是历史形状，不参与双源对比语义）。
const baselineRow = (): TechReqSeedRow =>
  genRow({
    min_value: 400,
    expression: "",
    unit: "",
    verification_status: "verified",
    clause: "",
    source_page: null,
    source_hash: "",
    sort_order: 1,
    remark: "屈服强度下限",
  });

const cand = (
  row: TechReqSeedRow,
  confidence: CandidateConfidence = "HIGH",
): TechReqCandidate => ({ row, confidence, evidence: "表6 屈服强度锚" });

// noUncheckedIndexedAccess 守卫：断言前先取行，缺失即炸（批A rebar 同坑同方）
function firstRejection(result: {
  rejected: { reason: string; detail: string; key: string; parameterCode: string }[];
}) {
  const rej = result.rejected[0];
  if (!rej) throw new Error("预期拒收缺失");
  return rej;
}
function firstAccepted(result: { accepted: TechReqSeedRow[] }): TechReqSeedRow {
  const acc = result.accepted[0];
  if (!acc) throw new Error("预期过门行缺失");
  return acc;
}

describe("enrichNumericLimits", () => {
  it("≥整数 → 回填 min_value", () => {
    const row = enrichNumericLimits(genRow({ expression: "≥400" }));
    expect(row.min_value).toBe(400);
    expect(row.max_value).toBeNull();
  });

  it("≤小数（≤1.30）→ 回填 max_value（V014 收口：实库列型 numeric(12,4)）", () => {
    const row = enrichNumericLimits(genRow({ expression: "≤1.30", comparison: "≤" }));
    expect(row.min_value).toBeNull();
    expect(row.max_value).toBe(1.3);
  });

  it("≥小数（≥11.0）→ 回填 min_value=11（Number 归一）", () => {
    const row = enrichNumericLimits(genRow({ expression: "≥11.0" }));
    expect(row.min_value).toBe(11);
    expect(row.max_value).toBeNull();
  });

  it("带空格变体（≥ 400）→ 仍不回填（暗门封堵锚）", () => {
    const row = enrichNumericLimits(genRow({ expression: "≥ 400" }));
    expect(row.min_value).toBeNull();
    expect(row.max_value).toBeNull();
  });

  it("区间（range）→ 不回填", () => {
    const row = enrichNumericLimits(
      genRow({ expression: "-5.5~+5.5", comparison: "range" }),
    );
    expect(row.min_value).toBeNull();
    expect(row.max_value).toBeNull();
  });

  it("已填不覆盖", () => {
    const row = enrichNumericLimits(genRow({ min_value: 350, expression: "≥400" }));
    expect(row.min_value).toBe(350);
  });
});

describe("runTechReqGate · 溯源", () => {
  it.each([
    ["clause 空", { clause: "" }],
    ["source_page 缺", { source_page: null }],
    ["source_hash 空", { source_hash: "" }],
  ])("%s → PROVENANCE_INCOMPLETE", (_name, over) => {
    const result = runTechReqGate([cand(genRow(over as Partial<TechReqSeedRow>))], [], {
      domain: "rebar",
    });
    expect(result.accepted).toHaveLength(0);
    expect(result.rejected).toHaveLength(1);
    expect(firstRejection(result).reason).toBe("PROVENANCE_INCOMPLETE");
  });
});

describe("runTechReqGate · sanity", () => {
  it("枚举外 comparison → SANITY_INVALID", () => {
    const result = runTechReqGate([cand(genRow({ comparison: "==" }))], [], {
      domain: "rebar",
    });
    expect(firstRejection(result).reason).toBe("SANITY_INVALID");
  });

  it("eq 缺 target_value → SANITY_INVALID", () => {
    const result = runTechReqGate(
      [cand(genRow({ comparison: "eq", expression: "", target_value: "" }))],
      [],
      { domain: "rebar" },
    );
    expect(firstRejection(result).reason).toBe("SANITY_INVALID");
  });

  it("numeric 缺 unit → SANITY_INVALID", () => {
    const result = runTechReqGate([cand(genRow({ unit: "" }))], [], { domain: "rebar" });
    expect(firstRejection(result).reason).toBe("SANITY_INVALID");
  });

  it("min > max 双填 → SANITY_INVALID", () => {
    const result = runTechReqGate(
      [cand(genRow({ min_value: 500, max_value: 400 }))],
      [],
      { domain: "rebar" },
    );
    expect(firstRejection(result).reason).toBe("SANITY_INVALID");
  });

  it("小数限值全链（≤3.5，unit %）→ 过门且 max_value 机读（V014 收口）", () => {
    const result = runTechReqGate(
      [cand(genRow({ expression: "≤3.5", comparison: "≤", unit: "%" }))],
      [],
      { domain: "rebar" },
    );
    expect(result.rejected).toHaveLength(0);
    expect(result.accepted).toHaveLength(1);
    expect(firstAccepted(result).max_value).toBe(3.5);
    expect(firstAccepted(result).min_value).toBeNull();
  });

  it("比值小数限值 unit 空、白名单外 → SANITY_INVALID（批B终审①收窄：豁免不再按 expression 形状全域放行）", () => {
    const result = runTechReqGate(
      [cand(genRow({ expression: "≥1.25", comparison: "≥", unit: "" }))],
      [],
      { domain: "rebar" },
    );
    expect(result.accepted).toHaveLength(0);
    expect(firstRejection(result).reason).toBe("SANITY_INVALID");
  });

  it("比值小数限值 unit 空、白名单内 → 过门（ratioParamAllowlist；重量偏差类小数限值丢 unit 不再搭车）", () => {
    const result = runTechReqGate(
      [cand(genRow({ expression: "≥1.25", comparison: "≥", unit: "" }))],
      [],
      { ratioParamAllowlist: ["IP-0086"], domain: "rebar" },
    );
    expect(result.rejected).toHaveLength(0);
    expect(result.accepted).toHaveLength(1);
    // V014 收口后小数 enrich 命中 → 机读限值就位（豁免只管 unit 丢失，不压限值回填）
    expect(firstAccepted(result).min_value).toBe(1.25);
  });

  it("变体 expression（「≥ 400」带空格）整数限值 enrich 不命中 → SANITY_INVALID（暗门封堵）", () => {
    const result = runTechReqGate([cand(genRow({ expression: "≥ 400" }))], [], {
      domain: "rebar",
    });
    expect(result.accepted).toHaveLength(0);
    expect(firstRejection(result).reason).toBe("SANITY_INVALID");
    expect(firstRejection(result).detail).toContain("≥ 400");
  });
});

describe("runTechReqGate · 置信", () => {
  it("LOW → CONFIDENCE_LOW 拒收", () => {
    const result = runTechReqGate([cand(genRow(), "LOW")], [], { domain: "rebar" });
    expect(result.accepted).toHaveLength(0);
    expect(firstRejection(result).reason).toBe("CONFIDENCE_LOW");
  });

  it("MED → 过门且 medCount === 1", () => {
    const result = runTechReqGate([cand(genRow(), "MED")], [], { domain: "rebar" });
    expect(result.accepted).toHaveLength(1);
    expect(result.rejected).toHaveLength(0);
    expect(result.medCount).toBe(1);
  });

  it("HIGH → 过门 medCount === 0", () => {
    const result = runTechReqGate([cand(genRow(), "HIGH")], [], { domain: "rebar" });
    expect(result.accepted).toHaveLength(1);
    expect(result.medCount).toBe(0);
  });
});

describe("runTechReqGate · 双源交叉", () => {
  it("同键语义限值相等 → 过门且 status=verified", () => {
    const result = runTechReqGate([cand(genRow())], [baselineRow()], { domain: "rebar" });
    expect(result.accepted).toHaveLength(1);
    expect(firstAccepted(result).verification_status).toBe("verified");
  });

  it("同键 min 400 vs 500 → CROSS_SOURCE_MISMATCH 且 detail 含双方值", () => {
    const conflict = { ...baselineRow(), min_value: 500 };
    const result = runTechReqGate([cand(genRow())], [conflict], { domain: "rebar" });
    expect(result.accepted).toHaveLength(0);
    expect(firstRejection(result).reason).toBe("CROSS_SOURCE_MISMATCH");
    expect(firstRejection(result).detail).toContain("400");
    expect(firstRejection(result).detail).toContain("500");
  });

  it("2018 baseline 不拦 2024 candidate（版本在标准码内天然隔离）", () => {
    const old = {
      ...baselineRow(),
      judgment_standard_code: "GB 1499.2-2018",
      min_value: 500,
    };
    const result = runTechReqGate([cand(genRow())], [old], { domain: "rebar" });
    expect(result.accepted).toHaveLength(1);
    expect(firstAccepted(result).min_value).toBe(400);
  });

  it("无同键 baseline（新键）→ 放行", () => {
    const result = runTechReqGate([cand(genRow({ brand: "HRB500" }))], [baselineRow()], {
      domain: "rebar",
    });
    expect(result.accepted).toHaveLength(1);
  });
});

describe("runTechReqGate · 拒收显式性", () => {
  it("四 reason 每例 detail 非空", () => {
    const results = [
      runTechReqGate([cand(genRow({ clause: "" }))], [], { domain: "rebar" }),
      runTechReqGate([cand(genRow({ comparison: "==" }))], [], { domain: "rebar" }),
      runTechReqGate([cand(genRow(), "LOW")], [], { domain: "rebar" }),
      runTechReqGate([cand(genRow())], [{ ...baselineRow(), min_value: 500 }], {
        domain: "rebar",
      }),
    ];
    const reasons = results.map((r) => firstRejection(r).reason);
    expect(reasons).toEqual([
      "PROVENANCE_INCOMPLETE",
      "SANITY_INVALID",
      "CONFIDENCE_LOW",
      "CROSS_SOURCE_MISMATCH",
    ]);
    for (const r of results) {
      const rej = firstRejection(r);
      expect(rej.detail.length).toBeGreaterThan(0);
      expect(rej.key.length).toBeGreaterThan(0);
      expect(rej.parameterCode).toBe("IP-0086");
    }
  });
});

describe("批B终审 deferred minor ①②③（2026-11-12 批C Task 1）", () => {
  it("③ limitKey 从 gate 导出（单份实现，pipeline re-export）——V020 收尾缺口修复后=DB PK 八键", () => {
    expect(limitKey(genRow())).toBe("OBJ-SP01-P2|IP-0086|GB 1499.2-2024|HRB400||||");
  });

  it("② baseline comparison `=` vs candidate `eq` 语义等价 → 不假拒 CROSS_SOURCE_MISMATCH", () => {
    const base = genRow({
      min_value: 400,
      expression: "",
      unit: "",
      comparison: "=",
      target_value: "400",
      verification_status: "verified",
      clause: "",
      source_page: null,
      source_hash: "",
    });
    const candidate = genRow({
      min_value: 400,
      expression: "",
      unit: "MPa",
      comparison: "eq",
      target_value: "400",
    });
    const result = runTechReqGate([cand(candidate)], [base], { domain: "rebar" });
    expect(result.rejected).toHaveLength(0);
    expect(result.accepted).toHaveLength(1);
  });

  it("② 真不一致（min 500 vs 400）仍拒 CROSS_SOURCE_MISMATCH（归一不吃掉真差异）", () => {
    const base = genRow({
      min_value: 400,
      expression: "",
      unit: "",
      comparison: "=",
      target_value: "400",
      verification_status: "verified",
      clause: "",
      source_page: null,
      source_hash: "",
    });
    const candidate = genRow({
      min_value: 500,
      expression: "",
      unit: "MPa",
      comparison: "eq",
      target_value: "500",
    });
    const result = runTechReqGate([cand(candidate)], [base], { domain: "rebar" });
    expect(firstRejection(result).reason).toBe("CROSS_SOURCE_MISMATCH");
  });
});

describe("runTechReqGate · 契约 fail-fast", () => {
  it("缺键 throw", () => {
    const noClause: Record<string, unknown> = { ...genRow() };
    delete noClause.clause;
    expect(() =>
      runTechReqGate([cand(noClause as unknown as TechReqSeedRow)], [], {
        domain: "rebar",
      }),
    ).toThrow();
  });

  it("多键 throw", () => {
    expect(() =>
      runTechReqGate([cand({ ...genRow(), extra: 1 } as TechReqSeedRow)], [], {
        domain: "rebar",
      }),
    ).toThrow();
  });
});

// 批G Task 1：域显式必传（禁默认域兜底）——缺/空 domain 即契约失败
describe("runTechReqGate · 域化（批G Task 1）", () => {
  it("缺 domain throw（消息含 domain）", () => {
    expect(() => runTechReqGate([cand(genRow())], [])).toThrow(/domain/);
  });
  it("空串 domain throw", () => {
    expect(() => runTechReqGate([cand(genRow())], [], { domain: "  " })).toThrow(
      /domain/,
    );
  });
});
