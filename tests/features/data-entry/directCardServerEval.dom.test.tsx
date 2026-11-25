// 直录参数卡服务端判定（2026-11-25 人裁 A 批）：manual calc 行（formula=null）
// 的直录卡（default 界面 = req_select + 单 input 列）数据变化触发
// POST /api/calc/evaluate——contexts=[{value: 单输入列首行}]，徽章映射响应
// verdict 并 auto-emit 落 dirty（persistParam 消费 verdicts[k]）。
// 缺口背景：直录参数 verdict 零产出路径（用户报「输入46，单项评定没有反应」）。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import type { FormulaInput } from "@/features/data-entry/models/types";

const fetchMock = vi.fn();

// default 界面形状（seeds inspection_param_interfaces default v2）：
// 技术要求（req_select，查找式退役后只读回显）+ 检测结果（input）
const DIRECT_CARD = {
  fields: [
    {
      field: "resultTable",
      type: "table",
      label: "检测结果",
      rows: 1,
      columns: [
        { field: "req", label: "技术要求", mode: "req_select" },
        { field: "values", label: "检测结果", mode: "input" },
      ],
      showLabel: false,
    },
  ],
  params: {},
};

const okResult = (mean: number, verdict: string) => ({
  strengths: [mean],
  mean,
  errors: [],
  verdict,
});

const techReqRow = {
  id: "tr-550",
  inspectionParameterCode: "IP-0550",
  judgmentStandardCode: "GB 175-2023",
  comparison: "≥",
  minValue: "45",
  unit: "min",
  valueType: "numeric",
  judgmentMode: "automatic",
  verificationStatus: "verified",
  sortOrder: 0,
} as unknown as Parameters<typeof DynamicFormRenderer>[0]["techReqs"][number];

function makeProps(over: Partial<Parameters<typeof DynamicFormRenderer>[0]>) {
  const directInput: FormulaInput = { formula: "", crossValues: {} };
  return {
    parameter: { code: "IP-0550", name: "凝结时间（初凝）", unit: "min" },
    record: undefined,
    sampleId: "s1",
    standards: [],
    stdParams: [],
    techReqs: [techReqRow],
    config: DIRECT_CARD,
    // manual calc 行直录信号：formula=""（DataEntryPage.formulaInputFor 对
    // algorithm_type=manual 行返回空公式 FormulaInput——A 批新增面）
    formulaInput: directInput,
    evaluateTarget: {
      judgmentStandardCode: "GB 175-2023",
      testingStandardCode: "GB/T 1346-2024",
    },
    onChange: vi.fn(),
    readOnly: false,
    ...over,
  } as Parameters<typeof DynamicFormRenderer>[0];
}

beforeEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("直录卡服务端判定（A 批）", () => {
  it("录入 46 → 发 evaluate（contexts=[{value:46}]）且评定位显示响应 verdict + onChange 带 verdict", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(okResult(46, "合格")), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onChange = vi.fn();
    const { container } = render(<DynamicFormRenderer {...makeProps({ onChange })} />);
    fireEvent.change(await screen.findByLabelText("第 1 行 检测结果"), {
      target: { value: "46" },
    });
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
      parameterCode?: string;
      judgmentStandardCode?: string;
      testingStandardCode?: string;
      contexts?: Record<string, number>[];
    };
    expect(body.parameterCode).toBe("IP-0550");
    expect(body.judgmentStandardCode).toBe("GB 175-2023");
    expect(body.testingStandardCode).toBe("GB/T 1346-2024");
    expect(body.contexts).toEqual([{ value: 46 }]);
    await waitFor(
      () => {
        expect(container.textContent).toContain("合格");
      },
      { timeout: 2000 },
    );
    await waitFor(
      () => {
        const emitted = onChange.mock.calls.some(
          (c) => (c[0] as { verdict?: string }).verdict === "合格",
        );
        expect(emitted, "verdict 随 emit 落 dirty（persistParam 消费）").toBe(true);
      },
      { timeout: 2000 },
    );
  });

  it("低于限值 → 徽章映射不合格（直录真判定非恒合格）", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(okResult(44, "不合格")), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const { container } = render(<DynamicFormRenderer {...makeProps({})} />);
    fireEvent.change(await screen.findByLabelText("第 1 行 检测结果"), {
      target: { value: "44" },
    });
    await waitFor(
      () => {
        expect(container.textContent).toContain("不合格");
      },
      { timeout: 2000 },
    );
  });

  it("未录入 → 不发请求（无值不评定，不空烧 POST）", async () => {
    render(<DynamicFormRenderer {...makeProps({})} />);
    await new Promise((r) => setTimeout(r, 700));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
