// 挂账 58 formula 合成卡运行时面（组件级）：formulaInput（跨参数依赖实测值）
// 变化 → formula auto-emit effect 同步一次落 dirty，onChange 上报的 result 必须带
// **最新** formulaInput 的求值产物。回归锚：emitWith useCallback 漏 formulaInput 依赖
// 时闭包捕获旧值，联动上报滞后一个输入更新（exhaustive-deps 实红，2026-11-19）。
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";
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

// 批F3 验收人裁（2026-11-22）：顶层 computed 与表内 computed 列同 field 时灰底盒
// 纯重复（同一公式两处表达，且两条路径取整口径还不同：格 toFixed(decimals??1)
// vs 盒 round2）→ 渲染层去重。outputs 派发不动（缺依赖警告/自动判定/auto-emit
// 都吃 outputs，去重只压显示面）。
describe("灰底盒去重：顶层 computed 已是表内 computed 列", () => {
  it("同 field → 「label：值」灰底行消失，onChange 求值上报不受影响", () => {
    const onChange = vi.fn();
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ onChange, formulaInput: full })} />,
    );
    expect(
      container.textContent,
      "灰底盒与表内列同 field → 不再重复显示 label：值",
    ).not.toContain("总量合成 (%)：");
    // 去重只压显示面，派发面同屏断言（防「隐藏实现=删派发」假绿）
    const emitted = onChange.mock.calls
      .map((c) => c[0] as { result?: string })
      .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
      .filter((d) => typeof d.total === "number");
    expect(emitted.at(-1)?.total, "auto-emit 上报带求值产物").toBe(87.8);
  });

  it("异 field（顶层 computed 不在表内列）→ 灰底盒照常显示（回归锚）", () => {
    const config = {
      ...FORMULA_CARD,
      computed: [{ ...FORMULA_CARD.computed[0]!, field: "sum", label: "合计 (%)" }],
    };
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ config, formulaInput: full })} />,
    );
    expect(container.textContent, "无表内同名列 → 灰底盒保留").toContain(
      "合计 (%)：87.8",
    );
  });
});

// 终审 BLOCK 修（2026-11-22）：setStructuredCell 逐行重算 formula computed 列时
// 传原始页面级 formulaInput（闭包旧 crossValues）→ 格写入慢一拍；回填 effect 有
// arr[0]===0 护栏只填零格 → 首录能出值、改任一采集值后可见格永久滞旧（屏显≠落库）。
// INPUT_CARD 三输入列 + formula computed 列，公式 V44 - V43 + m50。
const INPUT_CARD = {
  fields: [
    {
      field: "chlorideTable",
      type: "table",
      label: "氯离子测定",
      showLabel: false,
      rows: 1,
      columns: [
        { field: "V44", label: "空白滴定消耗体积 (mL)", mode: "input" },
        { field: "V43", label: "试样滴定消耗体积 (mL)", mode: "input" },
        { field: "m50", label: "试料质量 (g)", mode: "input" },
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
      from: ["V44", "V43", "m50"],
      label: "总量合成 (%)",
    },
  ],
};

describe("采集改值后 formula 格不滞旧（终审阻断修）", () => {
  it("首录 11/10/0.5 出 1.5 后改 12 → 格随新值 2.5（回填护栏不锁非零格）", () => {
    const onChange = vi.fn();
    const fi = (v44: number): FormulaInput => ({
      formula: "V44 - V43 + m50",
      crossValues: { V44: v44, V43: 10, m50: 0.5 },
    });
    const { container, rerender } = render(
      <DynamicFormRenderer
        {...makeProps({ config: INPUT_CARD, onChange, formulaInput: fi(11) })}
      />,
    );
    const set = (label: string, v: string) =>
      fireEvent.change(screen.getByLabelText(`第 1 行 ${label}`), {
        target: { value: v },
      });
    set("空白滴定消耗体积 (mL)", "11");
    set("试样滴定消耗体积 (mL)", "10");
    set("试料质量 (g)", "0.5");
    // 页面 roundtrip：formulaInput 带值回来 → 回填 effect 首次填零格 → 1.5
    rerender(
      <DynamicFormRenderer
        {...makeProps({ config: INPUT_CARD, onChange, formulaInput: fi(11) })}
      />,
    );
    expect(container.textContent, "首录出值 11-10+0.5=1.5").toContain("1.5");
    // 改采集值 11→12（页面同步 roundtrip formulaInput V44:12）
    set("空白滴定消耗体积 (mL)", "12");
    rerender(
      <DynamicFormRenderer
        {...makeProps({ config: INPUT_CARD, onChange, formulaInput: fi(12) })}
      />,
    );
    // 12-10+0.5=2.5；滞旧则格仍 1.5（旧 crossValues 慢一拍 + 回填护栏不覆盖非零格）
    expect(container.textContent, "改值后格随新值 2.5").toContain("2.5");
    expect(container.textContent, "滞旧值 1.5 不得残留").not.toContain("1.5");
  });
});
