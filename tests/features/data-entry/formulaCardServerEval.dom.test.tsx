// 公式/比值卡服务端求值（R3 spec 2026-11-23 G3）：渲染器计算面改由
// POST /api/calc/evaluate（同源代理 → rules）驱动，本地 formula/比值算法退役。
// 四用例钉 plan Review Focus：请求形状/错误警示/不可达不滞旧/乱序守卫；
// 第五用例钉比值卡 crossRecord 数组逐组展开（2026-11-23 人裁「都转给 rules」）。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import type { FormulaInput } from "@/features/data-entry/models/types";
import type { CrossRecordInput } from "@/features/data-entry/models/types";

const fetchMock = vi.fn();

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

const RATIO_CARD = {
  fields: [
    {
      field: "ratioTable",
      type: "table",
      label: "拉伸比值",
      showLabel: false,
      rows: 2,
      columns: [
        { field: "loads", label: "实测值", mode: "input" },
        {
          field: "strengths",
          label: "强屈比",
          mode: "computed",
          algorithm: "auto_calc_ratio",
          variant: "yield_ratio",
          decimals: 2,
        },
      ],
    },
  ],
  params: {},
  computed: [
    {
      field: "strengths",
      algorithm: "auto_calc_ratio",
      variant: "yield_ratio",
      from: ["loads"],
      label: "强屈比",
    },
  ],
};

function makeProps(
  over: Partial<Parameters<typeof DynamicFormRenderer>[0]>,
  config: unknown = INPUT_CARD,
) {
  return {
    parameter: { code: "IP-0568", name: "总质量分数" },
    record: undefined,
    sampleId: "s1",
    standards: [],
    stdParams: [],
    techReqs: [],
    config,
    onChange: vi.fn(),
    readOnly: false,
    ...over,
  } as Parameters<typeof DynamicFormRenderer>[0];
}

const full: FormulaInput = {
  formula: "V44 - V43 + m50",
  crossValues: { V44: 11, V43: 10, m50: 0.5 },
};

// 已录记录形状（真实流：页面按 record.ext 灌格——initValuesFromSchema 零填充
// 只对新纪录；formulaInput.crossValues 与格值同源，二者不一致是假夹具）。
const recordWithVals = {
  id: "r1",
  ext: { chlorideTable: { V44: [11], V43: [10], m50: [0.5] } },
} as unknown as Parameters<typeof DynamicFormRenderer>[0]["record"];

const okResult = (mean: number) => ({
  strengths: [mean],
  mean,
  errors: [],
  verdict: "合格",
});

// 数组版（真实比值响应：strengths 多行 + mean 均值）
const okResult2 = (strengths: number[], mean: number) => ({
  strengths,
  mean,
  errors: [],
  verdict: "合格",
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

describe("公式卡服务端求值（R3）", () => {
  it("录入到位 → 发 evaluate 请求（contexts=组装产物）且计算列显示响应 mean", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(okResult(1.5)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onChange = vi.fn();
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ onChange, formulaInput: full, record: recordWithVals })}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain("/api/calc/evaluate");
    expect(init!.method).toBe("POST");
    const body = JSON.parse(String(init!.body)) as {
      formula: string;
      contexts: Record<string, number>[];
    };
    expect(body.formula).toBe("V44 - V43 + m50");
    expect(body.contexts).toEqual([{ V44: 11, V43: 10, m50: 0.5 }]);
    await waitFor(
      () => {
        expect(container.textContent).toContain("1.5");
      },
      { timeout: 2000 },
    );
    await waitFor(
      () => {
        expect(emittedTotals(onChange).at(-1)?.total).toBe(1.5);
      },
      { timeout: 2000 },
    );
  });

  it("响应 errors 非空 → 计算列显 — 且警示文案含 errors[0].message", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          strengths: [null],
          mean: null,
          errors: [{ code: "CONTEXT_KEY_MISSING", message: "缺少 V43" }],
          verdict: "",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ formulaInput: full })} />,
    );
    await waitFor(
      () => {
        expect(container.textContent).toContain("缺少 V43");
      },
      { timeout: 2000 },
    );
    expect(container.textContent, "求值失败不显数值").not.toContain("87.8");
  });

  it("服务不可达 → 显计算服务不可达且不回退显示旧数值", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(okResult(1.5)), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockRejectedValueOnce(new TypeError("fetch failed"));
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, record: recordWithVals })}
      />,
    );
    await waitFor(
      () => {
        expect(container.textContent).toContain("1.5");
      },
      { timeout: 2000 },
    );
    // 采集值改动 → 新请求 reject → 旧数值不得滞留
    fireEvent.change(screen.getByLabelText(`第 1 行 空白滴定消耗体积 (mL)`), {
      target: { value: "12" },
    });
    await waitFor(
      () => {
        expect(container.textContent).toContain("计算服务不可达");
      },
      { timeout: 2000 },
    );
    expect(container.textContent, "旧数值 1.5 不回退滞留").not.toContain("1.5");
  });

  it("乱序双响应 → 只认末次输入对应的结果", async () => {
    const deferreds: Array<(v: unknown) => void> = [];
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          deferreds.push(resolve);
        }),
    );
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, record: recordWithVals })}
      />,
    );
    // 首请求在飞后再改值 → 第二请求（V44:12 → 期望 2.5）先行到达
    await waitFor(
      () => {
        expect(deferreds.length).toBe(1);
      },
      { timeout: 2000 },
    );
    fireEvent.change(screen.getByLabelText(`第 1 行 空白滴定消耗体积 (mL)`), {
      target: { value: "12" },
    });
    await waitFor(
      () => {
        expect(deferreds.length).toBe(2);
      },
      { timeout: 2000 },
    );
    deferreds[1]!(
      new Response(JSON.stringify(okResult(2.5)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    await waitFor(
      () => {
        expect(container.textContent).toContain("2.5");
      },
      { timeout: 2000 },
    );
    // 慢的第一次响应（1.5，对应旧输入）后到 → 不得覆盖
    deferreds[0]!(
      new Response(JSON.stringify(okResult(1.5)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    await new Promise((r) => setTimeout(r, 30));
    expect(container.textContent, "慢响应不得覆盖末次结果").not.toContain("1.5");
    expect(container.textContent).toContain("2.5");
  });
});

describe("比值卡服务端求值（2026-11-23 人裁：都转 rules）", () => {
  // 真实种子形状（shared seeds rebar-mech-yield-ratio）：表内 computed 列 field
  // （strengths）≠ 顶层 computed 项 field（mean）——storage 真键=列 field。
  const RATIO_CARD_REAL = {
    fields: [
      {
        field: "ratioTable",
        type: "table",
        label: "强屈比",
        showLabel: false,
        rows: 2,
        columns: [
          {
            field: "strengths",
            label: "强屈比",
            mode: "computed",
            algorithm: "yield_ratio",
            decimals: 2,
          },
          { field: "req", label: "技术要求", mode: "req_select" },
        ],
      },
    ],
    params: {},
    computed: [
      {
        field: "mean",
        algorithm: "yield_ratio",
        from: ["gaugeLengths", "ratios"],
        label: "强屈比均值",
        showDisplay: false,
      },
    ],
  };

  const TR = {
    id: "tr-9",
    inspectionParameterCode: "IP-0568",
    verificationStatus: "verified",
    comparison: "≥",
    minValue: 1.2,
  } as unknown as Parameters<typeof DynamicFormRenderer>[0]["techReqs"][number];

  it("真实种子形状（computed field=mean）→ 计算数组落库键=表列 field，mean 不撞键", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(okResult2([1.26, 1.25], 1.26)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps(
          {
            onChange,
            crossRecord: { tensileStrengths: [542, 538], yieldStrengths: [431, 429] },
            formulaInput: { formula: "ROUND_HALF_EVEN(Rm / ReH, 2)", crossValues: {} },
            techReqs: [TR],
          },
          RATIO_CARD_REAL,
        )}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    await waitFor(
      () => {
        const last = onChange.mock.calls
          .map((c) => c[0] as { result?: string })
          .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
          .at(-1);
        expect(Array.isArray(last?.strengths)).toBe(true);
      },
      { timeout: 2000 },
    );
    const last = onChange.mock.calls
      .map((c) => c[0] as { result?: string })
      .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
      .at(-1)!;
    expect((last.strengths as number[]).join(",")).toBe("1.26,1.25");
    expect(last.mean).toBe(1.26);
  });

  it("比值卡落库带 techReqId/techReqLabel/requirement（needsTechReq 服务面恢复）", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(okResult2([1.26, 1.25], 1.26)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onChange = vi.fn();
    const recordSelReq = {
      id: "r1",
      ext: { techReqId: "tr-9" },
    } as unknown as Parameters<typeof DynamicFormRenderer>[0]["record"];
    render(
      <DynamicFormRenderer
        {...makeProps(
          {
            onChange,
            crossRecord: { tensileStrengths: [542, 538], yieldStrengths: [431, 429] },
            formulaInput: { formula: "ROUND_HALF_EVEN(Rm / ReH, 2)", crossValues: {} },
            techReqs: [TR],
            record: recordSelReq,
          },
          RATIO_CARD_REAL,
        )}
      />,
    );
    await waitFor(
      () => {
        const last = onChange.mock.calls
          .map(
            (c) =>
              c[0] as { result?: string; techReqId?: unknown; requirement?: unknown },
          )
          .map((r) => ({
            ...r,
            ...(r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}),
          }))
          .at(-1);
        expect(last?.techReqId).toBe("tr-9");
      },
      { timeout: 2000 },
    );
    const last = onChange.mock.calls
      .map(
        (c) =>
          c[0] as {
            result?: string;
            requirement?: unknown;
          } & Record<string, unknown>,
      )
      .map((r) => ({
        ...r,
        ...(r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}),
      }))
      .at(-1)!;
    expect(last.techReqId).toBe("tr-9");
    expect(last.techReqLabel).toBe("≥ 1.2");
    expect(last.requirement).toBe("≥ 1.2");
  });

  it("crossRecord 数组逐组展开进 contexts，响应 strengths 逐行回显", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          strengths: [1.26, 1.25],
          mean: 1.26,
          errors: [],
          verdict: "合格",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const crossRecord: CrossRecordInput = {
      tensileStrengths: [542, 538],
      yieldStrengths: [431, 429],
    };
    const onChange = vi.fn();
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps(
          {
            onChange,
            crossRecord,
            formulaInput: {
              formula: "ROUND_HALF_EVEN(Rm / ReH, 2)",
              crossValues: {},
            },
          },
          RATIO_CARD,
        )}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      contexts: Record<string, number>[];
    };
    expect(body.contexts).toEqual([
      { Rm: 542, ReH: 431 },
      { Rm: 538, ReH: 429 },
    ]);
    await waitFor(
      () => {
        expect(container.textContent).toContain("1.26");
        expect(container.textContent).toContain("1.25");
      },
      { timeout: 2000 },
    );
    const strengthsEmitted = onChange.mock.calls
      .map((c) => c[0] as { result?: string })
      .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
      .filter((d) => Array.isArray(d.strengths));
    expect((strengthsEmitted.at(-1)?.strengths as number[]).join(",")).toBe("1.26,1.25");
  });
});

// 2026-11-24 用户裁定（技术要求选取语义 + 回填刷新）：
// ①技术要求未选（req_select「——」）⇒ 该卡不评定——evaluate 请求不带 techReq、
//   徽章不显存档旧 verdict（显未评定）；selReq 不再兜底 reqOptions[0]。
// ②选取技术要求 ⇒ 请求带该行 techReq，判定按选取行。
// ③存档非零 computed 格随服务响应刷新（「存档非零格不覆盖」对只读 computed 列退役）。
describe("技术要求选取语义与回填刷新（2026-11-24 用户裁定）", () => {
  const REQ_CARD = {
    fields: [
      {
        field: "chlorideTable",
        type: "table",
        label: "氯离子测定",
        showLabel: false,
        rows: 1,
        columns: [
          { field: "req", label: "技术要求", mode: "req_select" },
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

  const TR = {
    id: "tr-9",
    inspectionParameterCode: "IP-0568",
    verificationStatus: "verified",
    comparison: "≥",
    minValue: 1.2,
  } as unknown as Parameters<typeof DynamicFormRenderer>[0]["techReqs"][number];

  it("技术要求未选（——）→ 请求不带 techReq 且徽章显——（不兜底首行）", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(okResult(1.5)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, techReqs: [TR] }, REQ_CARD)}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      techReq?: unknown;
    };
    expect(body.techReq, "未选「——」不得自动兜底首行判定参照").toBeUndefined();
    expect(container.textContent, "未选⇒单项评定显——（2026-11-24 用户裁定）").toContain(
      "——",
    );
    expect(container.textContent, "未选不得显示判定").not.toContain("合格");
  });

  it("未选但有存档判定 → 徽章显——不回显存档 verdict", async () => {
    // 2026-11-24 用户 live 复现：技术要求「——」、右上徽章显存档「不合格」——
    // 未选就是不评定，存档 verdict 不得回显（改判/旧自动判定一律不豁免）。
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(okResult(1.5)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    const recordJudged = {
      id: "r1",
      verdict: "不合格",
      ext: { chlorideTable: { V44: [27], V43: [10], m50: [0.5], total: [1.8] } },
    } as unknown as Parameters<typeof DynamicFormRenderer>[0]["record"];
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps(
          { formulaInput: full, techReqs: [TR], record: recordJudged },
          REQ_CARD,
        )}
      />,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 2000 });
    expect(container.textContent, "未选⇒单项评定显——").toContain("——");
    expect(
      container.textContent,
      "未选不得回显存档判定（含响应 verdict 与存档 verdict）",
    ).not.toContain("不合格");
    expect(container.textContent, "未选不得显示响应判定").not.toContain("合格");
  });

  it("技术要求候选为空（reqOptions 空）→ 徽章显——不回显存档 verdict", async () => {
    // 门不得依赖 reqOptions.length：清单空/未加载完同样未选 ⇒ 不评定
    // （live 时序伪影指纹：techReqs 在途时旧门被旁路回显存档判定）。
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(okResult(1.5)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    const recordJudged = {
      id: "r1",
      verdict: "不合格",
      ext: { chlorideTable: { V44: [27], V43: [10], m50: [0.5], total: [1.8] } },
    } as unknown as Parameters<typeof DynamicFormRenderer>[0]["record"];
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps(
          { formulaInput: full, techReqs: [], record: recordJudged },
          REQ_CARD,
        )}
      />,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 2000 });
    expect(container.textContent, "候选空⇒单项评定显——").toContain("——");
    expect(container.textContent, "候选空不得回显存档判定").not.toContain("不合格");
    // 响应 verdict 同样不得显——未选就是不评定，与候选清单是否在场无关
    expect(container.textContent, "候选空不得显示响应判定").not.toContain("合格");
  });

  it("选取技术要求 → 请求带该行 techReq 且判定徽章显响应 verdict", async () => {
    // 每次调用产新 Response——单一 Response 实例 body 只可读一次，二次调用会抛错。
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(okResult(1.5)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, techReqs: [TR] }, REQ_CARD)}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    fireEvent.change(screen.getByLabelText(`第 1 行 技术要求`), {
      target: { value: "tr-9" },
    });
    await waitFor(
      () => {
        expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls.at(-1)![1]!.body)) as {
      techReq?: { comparison: string; minValue: number | null };
    };
    expect(body.techReq?.comparison).toBe("≥");
    expect(body.techReq?.minValue).toBe(1.2);
    await waitFor(
      () => {
        expect(container.textContent).toContain("合格");
      },
      { timeout: 2000 },
    );
  });

  it("存档非零 computed 格随服务响应刷新（先 1.8 → 响应 1.5 → 改值响应 2.5）", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(okResult(1.5)), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(okResult(2.5)), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    const recordArchived = {
      id: "r1",
      ext: { chlorideTable: { V44: [11], V43: [10], m50: [0.5], total: [1.8] } },
    } as unknown as Parameters<typeof DynamicFormRenderer>[0]["record"];
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, record: recordArchived })}
      />,
    );
    await waitFor(
      () => {
        expect(container.textContent).toContain("1.5");
      },
      { timeout: 2000 },
    );
    fireEvent.change(screen.getByLabelText(`第 1 行 空白滴定消耗体积 (mL)`), {
      target: { value: "12" },
    });
    await waitFor(
      () => {
        expect(container.textContent).toContain("2.5");
      },
      { timeout: 2000 },
    );
    expect(container.textContent, "存档旧值 1.8 不得滞留").not.toContain("1.8");
  });
});

// 负值物理有效性守卫（2026-11-24 人批「② +① 执行」）：formula 卡经
// resultNonNegative 旗标走 rules NEGATIVE_RESULT 守卫——旗标源自 calc_methods
// 行 conditions（DataEntryPage 按 basisStd 拾取下传），请求只在 true 时带键；
// 负值响应 → 计算列「—」+ 判定面零文案（verdict 强制空）。conditions 脏值
// ⇒ 旗标 off ⇒ 请求不带键（与 rules parseNonNegativeFlag 逐字面镜像）。
describe("负值物理有效性守卫（2026-11-24）", () => {
  it("旗标 true → 请求体带 resultNonNegative=true", async () => {
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(okResult(1.5)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, resultNonNegative: true })}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      resultNonNegative?: boolean;
    };
    expect(body.resultNonNegative).toBe(true);
  });

  it("旗标 off（conditions 脏值）→ 请求不带 resultNonNegative 键", async () => {
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(okResult(1.5)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, resultNonNegative: false })}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      resultNonNegative?: boolean;
    };
    expect(
      "resultNonNegative" in body,
      "旗标 off 不得带键（请求 JSON 稳定，去重键不抖）",
    ).toBe(false);
  });

  it("负值响应（NEGATIVE_RESULT）→ 计算列「—」、页面零判定文案", async () => {
    // live 事故形状：V44/V43 填反 → 负质量分数。守卫响应 errors 非空 →
    // 计算列显 — 且警示；verdict 强制空 ⇒ 无「合格」绿标。
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              strengths: [-7.09],
              mean: -7.09,
              errors: [
                {
                  code: "NEGATIVE_RESULT",
                  message: "计算结果为负，物理量不可为负，请核对录入",
                },
              ],
              verdict: "",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
        ) as unknown as Promise<Response>,
    );
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ formulaInput: full, resultNonNegative: true })}
      />,
    );
    await waitFor(
      () => {
        expect(container.textContent).toContain("计算结果为负");
      },
      { timeout: 2000 },
    );
    expect(container.textContent, "负值不得显数值").not.toContain("-7.09");
    expect(container.textContent, "守卫阻断判定——无「合格」").not.toContain("合格");
    expect(container.textContent, "守卫阻断判定——无「不合格」").not.toContain("不合格");
  });
});
