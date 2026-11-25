// 挂账 58 formula 合成卡运行时面（组件级）——R3 迁移版（2026-11-23 人裁「都转
// rules」）：formula/比值列求值面改 POST /api/calc/evaluate 服务驱动，本文件三
// describe 的回归锚逐条迁到 mock fetch 下，断言语义不变：
//   ① stale closure 回归锚（emitWith/evalInput 漏 formulaInput 依赖 → 上报滞后）
//      → mock 按请求体键面出值：依赖不齐响应 errors，齐了才回 87.8——闭包滞旧
//      时第二次请求带不出全键 → 永收不到 87.8（本地同步求值的「滞后一个输入」
//      语义在服务面等价于「依赖不齐不出值」）。
//   ② 缺依赖零上报 → errors 响应不产数值产物（禁兜 0 语义保持）。
//   ③ 灰底盒去重（批F3 验收人裁）+ 不滞旧（终审 BLOCK 修）语义原样。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import type { FormulaInput } from "@/features/data-entry/models/types";

const fetchMock = vi.fn();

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
    // 查找式改形（2026-11-24）+ 双标准解耦（2026-11-25 人裁）：无判定依据 ⇒
    // renderer 不发求值请求——mock fetch 面必须有 judgmentStandardCode 才进
    // 服务驱动链（检测依据可空，此处缺省键省略）。
    evaluateTarget: { judgmentStandardCode: "GB 175-2023" },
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

// 87.8=70.5+5.2+12.1（批F2 逐位回归值）；响应按请求键面分流——依赖不齐回 errors
const ctxTotal = (init: RequestInit | undefined): number | null => {
  const body = JSON.parse(String(init?.body ?? "{}")) as {
    contexts: Array<Record<string, number>>;
  };
  const ctx = body.contexts[0] ?? {};
  return "IP-0622" in ctx && "IP-0623" in ctx ? 87.8 : null;
};
const jsonRes = (payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
const okResult = (mean: number) => ({
  strengths: [mean],
  mean,
  errors: [],
  verdict: "合格",
});
const errResult = (message: string) => ({
  strengths: [null],
  mean: null,
  errors: [{ code: "CONTEXT_KEY_MISSING", message }],
  verdict: "",
});

const emittedTotals = (onChange: ReturnType<typeof vi.fn>) =>
  onChange.mock.calls
    .map((c) => c[0] as { result?: string })
    .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
    .filter((d) => typeof d.total === "number");

beforeEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("formula 合成卡 auto-emit 联动（挂账 58 组件级·R3 服务求值版）", () => {
  it("formulaInput 从缺依赖到齐 → onChange 上报 result 带最新合成值 87.8（stale closure 回归锚）", async () => {
    fetchMock.mockImplementation((_u: unknown, init: RequestInit | undefined) => {
      const total = ctxTotal(init);
      return Promise.resolve(
        jsonRes(total !== null ? okResult(total) : errResult("缺少 IP-0622")),
      );
    });
    const onChange = vi.fn();
    const { rerender } = render(
      <DynamicFormRenderer {...makeProps({ onChange, formulaInput: partial })} />,
    );
    rerender(<DynamicFormRenderer {...makeProps({ onChange, formulaInput: full })} />);
    // 依赖齐 → 服务回 87.8；auto-emit 上报的 result 必含该值（evalInput/emitWith
    // 捕获旧 formulaInput 时请求键面不齐 → 服务回 errors → 本断言红）
    await waitFor(
      () => {
        expect(emittedTotals(onChange).at(-1)?.total).toBe(87.8);
      },
      { timeout: 2000 },
    );
  });

  it("依赖缺失（partial）→ 零上报产物（禁兜 0；errors 警示面由 dom 用例②覆盖）", async () => {
    fetchMock.mockImplementation((_u: unknown, init: RequestInit | undefined) => {
      const total = ctxTotal(init);
      return Promise.resolve(
        jsonRes(total !== null ? okResult(total) : errResult("缺少 IP-0622")),
      );
    });
    const onChange = vi.fn();
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ onChange, formulaInput: partial })} />,
    );
    await waitFor(
      () => {
        expect(container.textContent).toContain("缺少 IP-0622");
      },
      { timeout: 2000 },
    );
    expect(emittedTotals(onChange), "缺依赖不求值不上报").toEqual([]);
  });
});

// 批F3 验收人裁（2026-11-22）：顶层 computed 与表内 computed 列同 field 时灰底盒
// 纯重复 → 渲染层去重。outputs 派发不动（缺依赖警告/自动判定/auto-emit 都吃
// outputs，去重只压显示面）。
describe("灰底盒去重：顶层 computed 已是表内 computed 列", () => {
  it("同 field → 「label：值」灰底行消失，onChange 求值上报不受影响", async () => {
    fetchMock.mockResolvedValue(jsonRes(okResult(87.8)));
    const onChange = vi.fn();
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ onChange, formulaInput: full })} />,
    );
    await waitFor(
      () => {
        expect(emittedTotals(onChange).at(-1)?.total).toBe(87.8);
      },
      { timeout: 2000 },
    );
    expect(
      container.textContent,
      "灰底盒与表内列同 field → 不再重复显示 label：值",
    ).not.toContain("总量合成 (%)：");
  });

  it("异 field（顶层 computed 不在表内列）→ 灰底盒照常显示（回归锚）", async () => {
    fetchMock.mockResolvedValue(jsonRes(okResult(87.8)));
    const config = {
      ...FORMULA_CARD,
      computed: [{ ...FORMULA_CARD.computed[0]!, field: "sum", label: "合计 (%)" }],
    };
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ config, formulaInput: full })} />,
    );
    await waitFor(
      () => {
        expect(container.textContent, "无表内同名列 → 灰底盒保留").toContain(
          "合计 (%)：87.8",
        );
      },
      { timeout: 2000 },
    );
  });
});

// 终审 BLOCK 修（2026-11-22）：采集改值后 formula 格不滞旧（屏显≠落库）。
// R3 版：格值来自服务响应回填（serverOwnedRef）——录入 11/10/0.5 → 服务回 1.5；
// 改 12 → 新响应 2.5，服务写过的格随新响应刷新（回填护栏不锁非零格）。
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

describe("采集改值后 formula 格不滞旧（终审阻断修·R3 服务回填版）", () => {
  it("首录 11/10/0.5 服务回 1.5 后改 12 → 格随新响应 2.5（回填护栏不锁非零格）", async () => {
    // mock 按请求 context 真算 V44-V43+m50——格值严格由服务响应驱动
    fetchMock.mockImplementation((_u: unknown, init: RequestInit | undefined) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        contexts: Array<Record<string, number>>;
      };
      const ctx = body.contexts[0] ?? {};
      const total = (ctx.V44 ?? 0) - (ctx.V43 ?? 0) + (ctx.m50 ?? 0);
      return Promise.resolve(jsonRes(okResult(total)));
    });
    const onChange = vi.fn();
    const fi = (v44: number): FormulaInput => ({
      formula: "V44 - V43 + m50",
      crossValues: { V44: v44, V43: 10, m50: 0.5 },
    });
    const { container } = render(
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
    // 11-10+0.5=1.5（防抖末次请求 → 服务响应回填零格）
    await waitFor(
      () => {
        expect(container.textContent, "首录出值 11-10+0.5=1.5").toContain("1.5");
      },
      { timeout: 2000 },
    );
    // 改采集值 11→12（页面同步 roundtrip formulaInput V44:12）→ 新请求 → 新响应回填
    set("空白滴定消耗体积 (mL)", "12");
    await waitFor(
      () => {
        expect(container.textContent, "改值后格随新值 2.5").toContain("2.5");
      },
      { timeout: 2000 },
    );
    expect(container.textContent, "滞旧值 1.5 不得残留").not.toContain("1.5");
  });
});
