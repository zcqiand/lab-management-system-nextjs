// 表格列扩展（2026-11-18 表格化批子批 1）：input_text 文本输入列 + 列级
// defaultValue。驱动面 = 15 卡形界面表格化（对照表人批 2026-11-18）：
// - 试样编号/取样部位/层次/断裂特征是文本量——渲染器 input 列只出数字输入，
//   需 input_text 列（mode 命名天然排除 computed 逐行喂入——喂入只收
//   input/readonly，见 setStructuredCell rowVals 循环）。
// - 焊接弯曲卡默认值（角度 90 / 结果 合格）在 series 字段有 defaultValue，
//   表格化后需列级 defaultValue 承接（新记录预填语义不变）。
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import type { InspectionParameter } from "@/api/endpoints/model";

const param = (code: string, name = "测试参数"): InspectionParameter =>
  ({
    id: code,
    code,
    name,
    rawName: name,
    canonicalName: name,
    aliases: [],
    unit: "",
    sourceType: "official",
    sortOrder: 1,
    createdAt: "",
    updatedAt: "",
  }) as InspectionParameter;

function makeProps(
  over: Partial<Parameters<typeof DynamicFormRenderer>[0]> = {},
): Parameters<typeof DynamicFormRenderer>[0] {
  return {
    parameter: param("IP-TEST"),
    record: undefined,
    sampleId: "s1",
    standards: [],
    stdParams: [],
    techReqs: [],
    config: undefined,
    onChange: vi.fn(),
    readOnly: false,
    ...over,
  };
}

beforeEach(() => cleanup());

describe("表格列扩展：input_text 文本输入列", () => {
  it("input_text 列渲染文本输入（type=text），input 列仍数字输入", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              {
                field: "degreeTable",
                type: "table",
                label: "压实度测定",
                rows: 2,
                columns: [
                  { field: "codes", label: "试样编号", mode: "input_text" },
                  { field: "wetDensities", label: "湿密度 (g/cm³)", mode: "input" },
                ],
              },
            ],
          },
        })}
      />,
    );
    // 文本输入列：aria-label 同款「第 N 行 <列 label>」，type=text
    const textInputs = container.querySelectorAll<HTMLInputElement>(
      'input[type="text"][aria-label="第 1 行 试样编号"]',
    );
    expect(textInputs).toHaveLength(1);
    // 数字输入列不受影响
    expect(
      container.querySelectorAll<HTMLInputElement>(
        'input[type="number"][aria-label="第 1 行 湿密度 (g/cm³)"]',
      ).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("input_text 录入字符串进袋（onChange data 带文本列数组），不触发 computed 重算", () => {
    const onChange = vi.fn();
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          config: {
            fields: [
              {
                field: "tTable",
                type: "table",
                label: "表",
                rows: 2,
                columns: [
                  { field: "codes", label: "试样编号", mode: "input_text" },
                  { field: "loads", label: "荷载 (kN)", mode: "input" },
                  {
                    field: "strengths",
                    label: "抗拉强度 (MPa)",
                    mode: "computed",
                    algorithm: "welding_tensile",
                    decimals: 0,
                  },
                ],
              },
            ],
            computed: [
              {
                field: "strengths",
                algorithm: "steel_tensile",
                variant: "welding_tensile",
                from: ["loads"],
                label: "抗拉强度 (MPa)",
              },
            ],
            params: { diameter: 22 },
          },
        })}
      />,
    );
    // 数字列录 270（Φ22 → 710 MPa，整数修约）
    const load1 = container.querySelector<HTMLInputElement>(
      'input[type="number"][aria-label="第 1 行 荷载 (kN)"]',
    );
    if (!load1) throw new Error("数字输入列缺失");
    fireEvent.change(load1, { target: { value: "270" } });
    // computed 列逐行算出（display 由顶层 computed 渲染，data 由 onChange 上报）
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1]?.[0] as
      { ext?: Record<string, unknown> } | undefined;
    if (!lastCall?.ext) throw new Error("onChange 未上报");
    const bag = lastCall.ext["tTable"] as Record<string, unknown>;
    expect(Array.isArray(bag["strengths"])).toBe(true);
    expect((bag["strengths"] as number[])[0]).toBe(710);
    // 文本列录中文 → 进袋为字符串
    const code1 = container.querySelector<HTMLInputElement>(
      'input[type="text"][aria-label="第 1 行 试样编号"]',
    );
    if (!code1) throw new Error("文本输入列缺失");
    fireEvent.change(code1, { target: { value: "K1-1" } });
    const last2 = onChange.mock.calls[onChange.mock.calls.length - 1]?.[0] as
      { ext?: Record<string, unknown> } | undefined;
    const bag2 = last2?.ext?.["tTable"] as Record<string, unknown>;
    expect((bag2["codes"] as string[])[0]).toBe("K1-1");
  });
});

describe("表格列扩展：列级 defaultValue 新记录预填", () => {
  it("select 列 defaultValue 合格 + number 列 defaultValue 90 → 新记录预填", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              {
                field: "bendTable",
                type: "table",
                label: "弯曲测定",
                rows: 2,
                columns: [
                  {
                    field: "angles",
                    label: "弯曲角度 (°)",
                    mode: "input",
                    defaultValue: 90,
                  },
                  {
                    field: "results",
                    label: "弯曲结果",
                    mode: "select",
                    options: ["合格", "不合格"],
                    defaultValue: "合格",
                  },
                ],
              },
            ],
          },
        })}
      />,
    );
    const angle1 = container.querySelector<HTMLInputElement>(
      'input[type="number"][aria-label="第 1 行 弯曲角度 (°)"]',
    );
    expect(angle1?.value).toBe("90");
    const result1 = container.querySelector<HTMLSelectElement>(
      'select[aria-label="第 1 行 弯曲结果"]',
    );
    expect(result1?.value).toBe("合格");
  });
});
