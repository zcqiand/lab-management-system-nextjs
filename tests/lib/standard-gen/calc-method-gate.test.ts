import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  calcMethodKey,
  checkFormulaEngine,
  runCalcMethodGate,
  type CalcMethodCandidate,
  type CalcMethodSeedRow,
} from "@/lib/standard-gen/calc-method-gate";

// 批C Task 4：P2 引擎门三检（语法/函数白名单→FORMULA_PARSE_ERROR、上下文键→CONTEXT_KEY_UNKNOWN）。
// parser 解析期已拒未知函数（validateCall），故④归 FORMULA_PARSE_ERROR 而非键检。
describe("checkFormulaEngine · 引擎门（批C Task 4）", () => {
  it("① 现行比值公式 + allowedKeys [Fm,d] → null（过门）", () => {
    expect(
      checkFormulaEngine("ROUND_HALF_EVEN(Fm / (PI() * d^2 / 4), 0)", ["Fm", "d"]),
    ).toBeNull();
  });

  it("② ident 不在键集 → CONTEXT_KEY_UNKNOWN 且 detail 含键名", () => {
    const failure = checkFormulaEngine("Fm + X", ["Fm"]);
    expect(failure?.code).toBe("CONTEXT_KEY_UNKNOWN");
    expect(failure?.detail).toContain("X");
  });

  it("③ 语法坏（Fm +）→ FORMULA_PARSE_ERROR", () => {
    const failure = checkFormulaEngine("Fm +", ["Fm"]);
    expect(failure?.code).toBe("FORMULA_PARSE_ERROR");
    expect(failure?.detail.length).toBeGreaterThan(0);
  });

  it("④ 未知函数 FOO(Fm) → FORMULA_PARSE_ERROR 且 detail 含 FOO（parser 白名单解析期拒）", () => {
    const failure = checkFormulaEngine("FOO(Fm)", ["Fm"]);
    expect(failure?.code).toBe("FORMULA_PARSE_ERROR");
    expect(failure?.detail).toContain("FOO");
  });

  it("⑤ 空白 allowedKeys 下任何 ident → CONTEXT_KEY_UNKNOWN", () => {
    const failure = checkFormulaEngine("Fm", []);
    expect(failure?.code).toBe("CONTEXT_KEY_UNKNOWN");
    expect(failure?.detail).toContain("Fm");
  });
});

// 批C Task 5：P2 计算方法门（a 溯源→b 置信→d sanity→e 引擎→c 回归锚）。
// Ruling（ledger Task 5）：种子行无 clause/source_page/source_hash——溯源检落
// candidate.evidence 非空；fixture 值取种子实测行 IP-0559（auto_calc_ratio）。
// Phase 3 注（2026-11-17）：specimen_count 列删——种子行 13 键→12 键，残留键
// 由形状契约键集失配拒（③）。
// 2026-11-24：report_name_code 列退役（evaluate 查找式批）——12 键→11 键。
const genRow = (over: Partial<CalcMethodSeedRow> = {}): CalcMethodSeedRow => ({
  inspection_object_code: "OBJ-SP01-P2",
  inspection_parameter_code: "IP-0559",
  testing_standard_code: "GB/T 228.1-2021",
  algorithm_type: "auto_calc_ratio",
  formula: "ROUND_HALF_EVEN(Rm / ReH, 2)",
  conditions: null,
  rounding_rule: "GB/T 8170 修约到 0.01（五成双）",
  remark: "强屈比=抗拉强度/屈服强度",
  sort_order: 9,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...over,
});

const cand = (
  row: CalcMethodSeedRow,
  confidence: CalcMethodCandidate["confidence"] = "HIGH",
  evidence = "表9 强屈比公式锚",
): CalcMethodCandidate => ({ row, confidence, evidence });

const OPTS = {
  allowedFormulaKeys: ["Rm", "ReH", "ReH_spec", "Fm", "d"],
  regression: (code: string) =>
    code === "IP-0559"
      ? [{ contexts: [{ Rm: 450, ReH: 400 }], expected: [1.12] as (number | null)[] }]
      : undefined,
};

function firstRejection(result: { rejected: { reason: string; detail: string }[] }) {
  const rej = result.rejected[0];
  if (!rej) throw new Error("预期拒收缺失");
  return rej;
}

describe("runCalcMethodGate · 门序（批C Task 5）", () => {
  it("① 溯源：evidence 空串 → PROVENANCE_INCOMPLETE（Ruling：种子无溯源列，落 evidence）", () => {
    const result = runCalcMethodGate([cand(genRow(), "HIGH", "")], OPTS);
    expect(result.accepted).toHaveLength(0);
    expect(firstRejection(result).reason).toBe("PROVENANCE_INCOMPLETE");
  });

  it("② 置信：LOW 拒 / MED 过门 medCount=1 / HIGH 过门 medCount=0", () => {
    expect(firstRejection(runCalcMethodGate([cand(genRow(), "LOW")], OPTS)).reason).toBe(
      "CONFIDENCE_LOW",
    );
    const med = runCalcMethodGate([cand(genRow(), "MED")], OPTS);
    expect(med.accepted).toHaveLength(1);
    expect(med.medCount).toBe(1);
    const high = runCalcMethodGate([cand(genRow(), "HIGH")], OPTS);
    expect(high.accepted).toHaveLength(1);
    expect(high.medCount).toBe(0);
  });

  it("③ sanity：algorithm_type 枚举外拒 / formula 非字符串拒；残留 specimen_count 键 → 键集失配 throw（Phase 3 删列契约）", () => {
    expect(
      firstRejection(
        runCalcMethodGate([cand(genRow({ algorithm_type: "not_real" }))], OPTS),
      ).reason,
    ).toBe("SANITY_INVALID");
    expect(() =>
      runCalcMethodGate(
        [cand({ ...genRow(), specimen_count: 2 } as unknown as CalcMethodSeedRow)],
        OPTS,
      ),
    ).toThrow(/键集失配/);
    expect(
      firstRejection(
        runCalcMethodGate([cand(genRow({ formula: 42 as unknown as string }))], OPTS),
      ).reason,
    ).toBe("SANITY_INVALID");
  });

  it("③b formula 型空公式 → SANITY_INVALID（终审建议项2：空串/null 跳双门直落坏卡）", () => {
    expect(
      firstRejection(
        runCalcMethodGate(
          [cand(genRow({ algorithm_type: "formula", formula: "" }))],
          OPTS,
        ),
      ).reason,
    ).toBe("SANITY_INVALID");
    expect(
      firstRejection(
        runCalcMethodGate(
          [cand(genRow({ algorithm_type: "formula", formula: null }))],
          OPTS,
        ),
      ).reason,
    ).toBe("SANITY_INVALID");
  });

  it("④ 引擎门：语法坏公式 → ENGINE_INVALID；formula null → 放行且不触回归锚", () => {
    expect(
      firstRejection(runCalcMethodGate([cand(genRow({ formula: "Fm +" }))], OPTS)).reason,
    ).toBe("ENGINE_INVALID");
    const spy = () => {
      throw new Error("formula null 不应触回归锚");
    };
    const result = runCalcMethodGate([cand(genRow({ formula: null }), "HIGH", "")], {
      allowedFormulaKeys: [],
      regression: spy,
    });
    // 引擎门跳过，但溯源检（evidence ""）先行拒——两阶段各验各的
    expect(firstRejection(result).reason).toBe("PROVENANCE_INCOMPLETE");
    const passable = runCalcMethodGate([cand(genRow({ formula: null }))], {
      allowedFormulaKeys: [],
      regression: spy,
    });
    expect(passable.accepted).toHaveLength(1);
    expect(passable.rejected).toHaveLength(0);
  });

  it("⑤ 回归锚：用例4 tie 数字 half-even 1.12 过门；half-up 1.13 拒 REGRESSION_MISMATCH；expected null 哨兵拒", () => {
    const pass = runCalcMethodGate([cand(genRow())], OPTS);
    expect(pass.rejected).toHaveLength(0);
    expect(pass.accepted).toHaveLength(1);
    const mismatch = runCalcMethodGate([cand(genRow())], {
      allowedFormulaKeys: OPTS.allowedFormulaKeys,
      regression: (code) =>
        code === "IP-0559"
          ? [{ contexts: [{ Rm: 450, ReH: 400 }], expected: [1.13] }]
          : undefined,
    });
    const rej = firstRejection(mismatch);
    expect(rej.reason).toBe("REGRESSION_MISMATCH");
    expect(rej.detail).toContain("1.12");
    expect(rej.detail).toContain("1.13");
    expect(rej.detail).toContain("ROUND_HALF_EVEN(Rm / ReH, 2)");
    // 哨兵：expected [null]（引擎产数值 ≠ null）→ 拒；引擎侧产出 null 的 case 归 ⑤c（一律拒，expected null 语义批D 人裁）
    const sentinel = runCalcMethodGate([cand(genRow())], {
      allowedFormulaKeys: OPTS.allowedFormulaKeys,
      regression: (code) =>
        code === "IP-0559"
          ? [{ contexts: [{ Rm: 450, ReH: 400 }], expected: [null] }]
          : undefined,
    });
    expect(firstRejection(sentinel).reason).toBe("REGRESSION_MISMATCH");
  });

  it("⑤c 引擎组越界产出 null + expected null → 拒 REGRESSION_MISMATCH（终审建议项1：both-null 不得静默等价）", () => {
    // expected 比引擎产出多一组：gi=1 引擎侧 null（组越界/键缺失语义），expected 侧也 null——
    // valuesEqual both-null=true 会静默放行，引擎侧 null 一律拒（expected null 语义批D 人裁）
    const result = runCalcMethodGate([cand(genRow())], {
      allowedFormulaKeys: OPTS.allowedFormulaKeys,
      regression: (code) =>
        code === "IP-0559"
          ? [{ contexts: [{ Rm: 450, ReH: 400 }], expected: [1.12, null] }]
          : undefined,
    });
    const rej = firstRejection(result);
    expect(rej.reason).toBe("REGRESSION_MISMATCH");
    expect(rej.detail).toContain("null");
  });

  it("⑤b regression 未提供 / 新参数无 cases → 放行（裁定④ 纯抽检兜底）", () => {
    const noRegression = runCalcMethodGate([cand(genRow())], {
      allowedFormulaKeys: OPTS.allowedFormulaKeys,
    });
    expect(noRegression.accepted).toHaveLength(1);
    const newParam = runCalcMethodGate(
      [cand(genRow({ inspection_parameter_code: "IP-0700" }))],
      OPTS,
    );
    expect(newParam.accepted).toHaveLength(1);
  });

  it("⑧ 五 reason detail 均非空", () => {
    const results = [
      runCalcMethodGate([cand(genRow(), "HIGH", "")], OPTS),
      runCalcMethodGate([cand(genRow(), "LOW")], OPTS),
      runCalcMethodGate([cand(genRow({ algorithm_type: "not_real" }))], OPTS),
      runCalcMethodGate([cand(genRow({ formula: "Rm /" }))], OPTS),
      runCalcMethodGate([cand(genRow())], {
        allowedFormulaKeys: OPTS.allowedFormulaKeys,
        regression: (code) =>
          code === "IP-0559"
            ? [{ contexts: [{ Rm: 450, ReH: 400 }], expected: [null] }]
            : undefined,
      }),
    ];
    const reasons = results.map((r) => firstRejection(r).reason);
    expect(reasons).toEqual([
      "PROVENANCE_INCOMPLETE",
      "CONFIDENCE_LOW",
      "SANITY_INVALID",
      "ENGINE_INVALID",
      "REGRESSION_MISMATCH",
    ]);
    for (const r of results) {
      expect(firstRejection(r).detail.length).toBeGreaterThan(0);
    }
  });

  it("calcMethodKey = 对象|参数|试验标准（批M 裁定对齐 DB PK 三键）", () => {
    expect(calcMethodKey(genRow())).toBe("OBJ-SP01-P2|IP-0559|GB/T 228.1-2021");
  });
});

// 批D Task 1（裁定③）：真值回放值面守卫——`tests/fixtures/regression-contexts-real.json`
// （实测锚首批，入库 fixture；终审修复：原读 _work/ 属 gitignored 过程件，fresh clone 必红，
// 抽取端过程件不进测试面系批B/C 先例——fixture 钉首批真值，live 供货文件由 builder
// fail-fast 在源头把守）。键形与值域 fail-fast。FORMULA_KEYS 镜像
// scripts/calc-method-import.ts ADAPTERS 的 formulaKeys（该表私有不导出，此处钉契约；
// 漂移即本测试红）。
describe("真值供货 contexts 键形守卫（批D Task 1）", () => {
  const FORMULA_KEYS: Record<string, string[]> = {
    "IP-0086": ["Fm", "d"],
    "IP-0087": ["Fm", "d"],
    "IP-0559": ["Rm", "ReH"],
    "IP-0560": ["ReH", "ReH_spec"],
  };

  const readRealContexts = (): Record<
    string,
    { contexts: Record<string, number>[] }[]
  > => {
    const file = resolve(
      process.cwd(),
      "tests",
      "fixtures",
      "regression-contexts-real.json",
    );
    return JSON.parse(readFileSync(file, "utf-8"));
  };

  it("文件存在且至少 1 个参数有 contexts", () => {
    const real = readRealContexts();
    const params = Object.keys(real).filter((k) => (real[k]?.length ?? 0) > 0);
    expect(params.length).toBeGreaterThanOrEqual(1);
  });

  it("每个参数 contexts 键 ⊆ formulaKeys 且非空；值全为有限正数（禁毒值）", () => {
    const real = readRealContexts();
    for (const [code, groups] of Object.entries(real)) {
      const allowed = FORMULA_KEYS[code];
      if (!allowed) {
        throw new Error(`未知参数码 ${code}（ADAPTERS 无此键）`);
      }
      for (const group of groups) {
        expect(group.contexts.length, `${code} 组 contexts 非空`).toBeGreaterThan(0);
        for (const ctx of group.contexts) {
          const keys = Object.keys(ctx);
          expect(keys.length, `${code} 组键非空`).toBeGreaterThan(0);
          for (const k of keys) {
            expect(
              allowed.includes(k),
              `${code} 键 ${k} ∉ ADAPTERS formulaKeys [${allowed.join(",")}]`,
            ).toBe(true);
          }
          for (const [k, v] of Object.entries(ctx)) {
            expect(
              typeof v === "number" && Number.isFinite(v) && v > 0,
              `${code}.${k} 必须是有限正数，got ${String(v)}`,
            ).toBe(true);
          }
        }
      }
    }
  });
});

// 批D Task 2（裁定①）：公式面 kN 语境——种子 formula 的 Fm 键语义从 N 改 kN（公式串补
// * 1000），引擎/REGISTRY 不动。kN 锚钉新语义，字面量钉防倒退（回翻旧串即红）。
describe("公式面 kN 语境（批D Task 2）", () => {
  const KN_FORMULA = "ROUND_HALF_EVEN(Fm * 1000 / (PI() * d^2 / 4), 0)";

  it("① kN 锚：新公式 + {Fm:92.5, d:25} → 引擎 188 过门（= 4000×92.5/(π×625) 整数修约）", () => {
    const row = genRow({
      inspection_parameter_code: "IP-0086",
      algorithm_type: "steel_tensile",
      formula: KN_FORMULA,
    });
    const result = runCalcMethodGate([cand(row)], {
      allowedFormulaKeys: OPTS.allowedFormulaKeys,
      regression: (code) =>
        code === "IP-0086"
          ? [{ contexts: [{ Fm: 92.5, d: 25 }], expected: [188] }]
          : undefined,
    });
    expect(result.rejected).toHaveLength(0);
    expect(result.accepted).toHaveLength(1);
  });

  it("② 防倒退字面量：种子面 steel_tensile 公式全含 Fm * 1000 且无旧 N 语境串头", () => {
    // B1 Phase4 Task 13：读 shared/seeds 唯一源（src/seeds 镜像退役）。
    const file = resolve(
      process.cwd(),
      "..",
      "lab-management-system-shared",
      "seeds",
      "inspection_calculation_methods.json",
    );
    const seeds = JSON.parse(readFileSync(file, "utf-8")) as {
      formula: string;
      algorithm_type: string;
      inspection_parameter_code: string;
    }[];
    const rows = seeds.filter(
      (r) =>
        r.algorithm_type === "steel_tensile" &&
        typeof r.formula === "string" &&
        r.formula,
    );
    // 账 44（2026-11-18 人裁）：228.1 双胞胎删 null 孪生两行 → steel_tensile 公式行 4→3
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const r of rows) {
      expect(
        r.formula.includes("Fm * 1000"),
        `${r.inspection_parameter_code} formula 缺 kN 语境（Fm * 1000）：${r.formula}`,
      ).toBe(true);
      expect(
        r.formula.startsWith("ROUND_HALF_EVEN(Fm /"),
        `${r.inspection_parameter_code} formula 仍是旧 N 语境串：${r.formula}`,
      ).toBe(false);
    }
  });
});
