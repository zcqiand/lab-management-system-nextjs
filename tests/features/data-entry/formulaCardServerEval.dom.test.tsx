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
    // 查找式改形（2026-11-24）+ 双标准解耦（2026-11-25 人裁）：evaluate 目标 =
    // 判定依据（必带）+ 检测依据（可空）+ 样品上下文——techReq 按判定依据查，
    // calc_methods 按检测依据查（空则服务端按参数兜底选行）
    evaluateTarget: {
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB/T 176-2025",
    },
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
    // 查找式改形（2026-11-24 spec 裁定 1）+ 双标准解耦（2026-11-25 人裁）：
    // 请求只带 param+判定依据+检测依据(+可空)+contexts，formula/techReq/
    // resultNonNegative 三请求键退役（全服务端读）
    const body = JSON.parse(String(init!.body)) as {
      parameterCode?: string;
      judgmentStandardCode?: string;
      testingStandardCode?: string;
      contexts?: Record<string, number>[];
      formula?: unknown;
      techReq?: unknown;
      resultNonNegative?: unknown;
    };
    expect(body.parameterCode).toBe("IP-0568");
    expect(body.judgmentStandardCode).toBe("GB 175-2023");
    expect(body.testingStandardCode).toBe("GB/T 176-2025");
    expect(body.contexts).toEqual([{ V44: 11, V43: 10, m50: 0.5 }]);
    expect("formula" in body, "formula 键退役——服务端按 param+std 查行").toBe(false);
    expect("techReq" in body, "techReq 键退役——服务端过滤选行").toBe(false);
    expect("resultNonNegative" in body, "守卫旗标退役——服务端读 method.conditions").toBe(
      false,
    );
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

  it("仅判定依据（检测依据缺省）→ 仍发请求：gate 判据驱动，请求体无 testingStandardCode 键", async () => {
    // 2026-11-25 人裁双标准解耦：发不发请求由判定依据驱动——检测依据可空
    // （记录侧 2026-11-11 删依据下拉后常态为 null），空时服务端按参数兜底选行。
    // 旧 gate（testingStandardCode 空 ⇒ 不发）是氯离子卡「检测结果 -」层 1 根因。
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(okResult(1.5)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          formulaInput: full,
          evaluateTarget: { judgmentStandardCode: "GB 175-2023" },
        })}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      judgmentStandardCode?: string;
      testingStandardCode?: string;
    };
    expect(body.judgmentStandardCode).toBe("GB 175-2023");
    expect("testingStandardCode" in body, "检测依据缺省键省略——服务端按参数兜底").toBe(
      false,
    );
    await waitFor(
      () => {
        expect(container.textContent).toContain("1.5");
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
    // 批3 稳定化：警示（commit N₄）与失败归零格（N₅，R3 effect setValues 次帧）
    // 差一帧——重负载（gate 并行 worker）下 N₅ 晚于同步断言即抢跑假红（2026-11-25
    // gate 三连实红）。归零断言进有界 waitFor，意图不变：旧值终局不得滞留。
    await waitFor(
      () => {
        expect(container.textContent, "旧数值 1.5 不回退滞留").not.toContain("1.5");
      },
      { timeout: 2000 },
    );
  }, 10000);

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

// 查找式判定语义（2026-11-24 evaluate 查找式改形，spec 裁定 3）：卡内 techReq
// 下拉退役——判定全服务端（param+std 选行 + sample 属性过滤），响应 verdict 直接
// 映射徽章（""=「——」不评定，接棒「未选⇒不评定」语义）；存档 verdict 不回显。
describe("查找式判定语义（2026-11-24）", () => {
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

  it("响应 verdict 空 ⇒ 徽章显——（判定面全服务端，请求永不含 techReq 键）", async () => {
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(
            JSON.stringify({ strengths: [1.5], mean: 1.5, errors: [], verdict: "" }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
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
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      techReq?: unknown;
    };
    expect(
      body.techReq,
      "请求永不含 techReq（下拉退役，服务端过滤选行）",
    ).toBeUndefined();
    expect(container.textContent, "verdict 空⇒单项评定显——").toContain("——");
    expect(container.textContent, "不得显示判定").not.toContain("合格");
  });

  it("响应 verdict 空 + 存档「不合格」→ 徽章显——不回显存档 verdict（服务端空集接棒未选语义）", async () => {
    // 2026-11-24 live 复现语义升级：下拉没了，服务端 sample 过滤空集 ⇒ verdict ""
    // ⇒ 不评定——存档旧判定一律不回显（改判/旧自动判定不豁免）。
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(
            JSON.stringify({ strengths: [1.5], mean: 1.5, errors: [], verdict: "" }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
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
    expect(container.textContent, "服务端不评定⇒单项评定显——").toContain("——");
    expect(container.textContent, "不得回显存档判定（服务端空集语义接棒）").not.toContain(
      "不合格",
    );
    expect(container.textContent, "不得显示响应判定").not.toContain("合格");
  });

  it("sample 四键下传：evaluateTarget.sample 形状逐键进请求体", async () => {
    // renderer 直传 sample（DataEntryPage 侧 specification→spec 映射由页面测试钉）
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
        {...makeProps({
          formulaInput: full,
          evaluateTarget: {
            judgmentStandardCode: "GB 175-2023",
            testingStandardCode: "GB/T 176-2025",
            sample: { brand: "B1", grade: "G1", spec: "S1", model: "M1" },
          },
        })}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      sample?: Record<string, string>;
    };
    expect(body.sample).toEqual({ brand: "B1", grade: "G1", spec: "S1", model: "M1" });
  });

  it("sample 全空/缺省 → 请求体无 sample 键（请求 JSON 稳定，去重键不抖）", async () => {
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
        {...makeProps({
          formulaInput: full,
          evaluateTarget: {
            judgmentStandardCode: "GB 175-2023",
            testingStandardCode: "GB/T 176-2025",
            sample: { brand: "", grade: undefined, spec: "", model: undefined },
          },
        })}
      />,
    );
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as {
      sample?: unknown;
    };
    expect("sample" in body, "全空 sample 不得带键").toBe(false);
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

// 负值物理有效性守卫（2026-11-24 evaluate 查找式改形）：旗标不再经请求下传——
// 服务端按 param+std 选 calc_methods 行、读行 conditions（parseNonNegativeFlag），
// 负值响应 errors 含 NEGATIVE_RESULT、verdict 强制空。请求面钉三退役键永不在体。
describe("负值物理有效性守卫（查找式，2026-11-24）", () => {
  it("请求体永不含 formula/techReq/resultNonNegative 三退役键（旗标服务端读 conditions）", async () => {
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(okResult(1.5)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    render(<DynamicFormRenderer {...makeProps({ formulaInput: full })} />);
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as Record<
      string,
      unknown
    >;
    expect(
      "resultNonNegative" in body,
      "旗标退役——服务端读 calc_methods.conditions",
    ).toBe(false);
    expect("formula" in body, "formula 退役——服务端按行读公式").toBe(false);
    expect("techReq" in body, "techReq 退役——服务端 sample 过滤选行").toBe(false);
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
      <DynamicFormRenderer {...makeProps({ formulaInput: full })} />,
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

// 重开会话回载（批3：氯离子卡「保存后重开丢检测结果/单项评定」）。
// 根因 1 = useCalcEvaluate 防抖窗竞态：挂载 armed timer(300ms) 后父组件重渲染
// （真实 app 各卡 attrReq 挂载即 emit → applyPatch → 父重渲染风暴）触发 effect
// cleanup 清 timer；重跑时内容去重（key === lastKeyRef）提前 return 不补 timer
// ⇒ 键已烧、POST 永不发出（live repro：重开会话 0 evaluate，打字即恢复）。
// 根因 2 = auto-emit 陈旧闭包：evaluate 响应同 commit 里 R3 effect 先 setValues
// （total 格刷新），后行的 formulaAutoKey effect 用旧 values 闭包 emit ⇒ 存档
// ext.totalTable.total 恒 [0]（DB TR-mwvzm6at 实证：totalTable.total=[0] 但
// 顶层 ext.total=1.773、verdict=不合格 已落库），重开回载即「-」。
describe("重开会话回载（批3 根因钉死）", () => {
  const ARCHIVE_CARD = {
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
            label: "检测结果 (%)",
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
        label: "检测结果 (%)",
      },
    ],
  };

  const TR = {
    id: "tr-9",
    inspectionParameterCode: "IP-0568",
    verificationStatus: "verified",
    comparison: "≤",
    maxValue: 0.06,
  } as unknown as Parameters<typeof DynamicFormRenderer>[0]["techReqs"][number];

  // 真实存档形状（DB TR-mwvzm6at）：格值 11/10/0.5 完整，total 格 [0]（根因 2
  // 产物），verdict=不合格 已落库。真实重开 = 挂载后立刻被父组件重渲染（echo）。
  const recordArchived = {
    id: "r1",
    verdict: "不合格",
    ext: { chlorideTable: { V44: [11], V43: [10], m50: [0.5], req: [0], total: [0] } },
  } as unknown as Parameters<typeof DynamicFormRenderer>[0]["record"];

  const baseProps = (over: Record<string, unknown> = {}) =>
    makeProps(
      {
        formulaInput: {
          formula: "V44 - V43 + m50",
          crossValues: { V44: 11, V43: 10, m50: 0.5 },
        },
        record: recordArchived,
        techReqs: [TR],
        evaluateTarget: {
          judgmentStandardCode: "GB 175-2023",
          testingStandardCode: "GB/T 176-2025",
        },
        ...over,
      } as Partial<Parameters<typeof DynamicFormRenderer>[0]>,
      ARCHIVE_CARD,
    );

  const failResult = (mean: number) => ({
    strengths: [mean],
    mean,
    errors: [],
    verdict: "不合格",
  });

  it("防抖窗内父重渲染（重开 echo 风暴）不得吞掉挂载 evaluate → 检测结果 1.8 + 判定 不合格 回填", async () => {
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(failResult(1.8)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    const { container, rerender } = render(<DynamicFormRenderer {...baseProps()} />);
    // 真实重开形态：挂载后 300ms 内父组件重渲染（props 新身份同内容）
    rerender(<DynamicFormRenderer {...baseProps()} />);
    await waitFor(
      () => {
        expect(
          fetchMock,
          "重开会话必须发出 evaluate（竞态吞请求=根因 1）",
        ).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    await waitFor(
      () => {
        expect(container.textContent, "检测结果格回填响应 mean").toContain("1.8");
      },
      { timeout: 2000 },
    );
    expect(container.textContent, "单项评定徽章回填响应 verdict").toContain("不合格");
  });

  it("evaluate 响应后的落库 ext 格值非陈旧（chlorideTable.total=[1.8] 而非存档 [0]）", async () => {
    // 根因 2 钉死：R3 刷新 values 与 formulaAutoKey emit 同 commit——emit 读到的
    // 格值必须是刷新后的（存档 [0] 经陈旧闭包落库 = 下次重开又「-」）
    fetchMock.mockImplementation(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(failResult(1.8)), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ) as unknown as Promise<Response>,
    );
    const onChange = vi.fn();
    const { rerender } = render(<DynamicFormRenderer {...baseProps({ onChange })} />);
    rerender(<DynamicFormRenderer {...baseProps({ onChange })} />);
    await waitFor(
      () => {
        const last = onChange.mock.calls
          .map((c) => c[0] as { result?: string })
          .map((r) => (r.result ? (JSON.parse(r.result) as Record<string, unknown>) : {}))
          .at(-1);
        expect(last?.total, "响应到位后必须 emit（顶层 total=1.8）").toBe(1.8);
      },
      { timeout: 2000 },
    );
    const lastExt = onChange.mock.calls
      .map((c) => c[0] as { ext?: Record<string, unknown> })
      .map((c) => c.ext ?? {})
      .at(-1)! as { chlorideTable?: { total?: number[] } };
    expect(
      lastExt.chlorideTable?.total,
      "落库格值必须=刷新后的 [1.8]（陈旧闭包落 [0]=根因 2）",
    ).toEqual([1.8]);
  });
});
