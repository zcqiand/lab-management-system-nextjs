// 挂账 58 formula 合成卡运行时面（组件级）：formulaInput（跨参数依赖实测值）
// 变化 → formula auto-emit effect 同步一次落 dirty，onChange 上报的 result 必须带
// **最新** formulaInput 的求值产物。回归锚：emitWith useCallback 漏 formulaInput 依赖
// 时闭包捕获旧值，联动上报滞后一个输入更新（exhaustive-deps 实红，2026-11-19）。
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import type { FormulaInput } from "@/features/data-entry/models/types";

const FORMULA_CARD = {
  fields: [
    {
      field: "totalTable",
      type: "table",
      label: "总质量分数测定",
      showLabel: false,
      rows: 1,
      columns: [
        { field: "req", label: "技术要求", mode: "req_select" },
        {
          field: "total",
          label: "总量合成 (%)",
          mode: "computed",
          algorithm: "formula",
        },
      ],
    },
  ],
  params: {},
  computed: [
    {
      field: "total",
      algorithm: "formula",
      from: ["IP-0621", "IP-0622", "IP-0623"],
      label: "总量合成 (%)",
    },
  ],
};

function makeProps(over: Partial<Parameters<typeof DynamicFormRenderer>[0]>) {
  return {
    parameter: { code: "IP-0568", name: "总质量分数" },
    record: undefined,
    sampleId: "s1",
    standards: [],
    stdParams: [],
    techReqs: [],
    config: FORMULA_CARD,
    onChange: vi.fn(),
    readOnly: false,
    ...over,
  } as Parameters<typeof DynamicFormRenderer>[0];
}

const partial: FormulaInput = {
  formula: "IP-0621 + IP-0622 + IP-0623",
  crossValues: { "IP-0621": 70.5, "IP-0622": undefined, "IP-0623": undefined },
};

const full: FormulaInput = {
  formula: "IP-0621 + IP-0622 + IP-0623",
  crossValues: { "IP-0621": 70.5, "IP-0622": 5.2, "IP-0623": 12.1 },
};

beforeEach(() => cleanup());

describe("formula 合成卡 auto-emit 联动（挂账 58 组件级）", () => {
  it("formulaInput 从缺依赖到齐 → onChange 上报 result 带最新合成值 87.8（stale closure 回归锚）", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DynamicFormRenderer {...makeProps({ onChange, formulaInput: partial })} />,
    );
    rerender(<DynamicFormRenderer {...makeProps({ onChange, formulaInput: full })} />);
    // 依赖齐 → 求值 70.5+5.2+12.1=87.8；auto-emit 上报的 result 必含该值
    // （emitWith 捕获旧 formulaInput 时 result.total 缺失/滞后 → 本断言红）
    const emitted = onChange.mock.calls
      .map((c) => c[0] as { result?: string })
      .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
      .filter((d) => typeof d.total === "number");
    expect(emitted.at(-1)?.total, "联动上报带最新 formulaInput 求值产物").toBe(87.8);
  });

  it("依赖缺失（partial）→ 零上报产物（禁兜 0，警告面由 REGISTRY 单测覆盖）", () => {
    const onChange = vi.fn();
    render(<DynamicFormRenderer {...makeProps({ onChange, formulaInput: partial })} />);
    const totals = onChange.mock.calls
      .map((c) => c[0] as { result?: string })
      .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
      .filter((d) => typeof d.total === "number");
    expect(totals, "缺依赖不求值不上报").toEqual([]);
  });
});
