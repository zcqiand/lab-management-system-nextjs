import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import { parseFormSchema } from "@/features/data-entry/models/schema";
import type { InspectionParameter } from "@/api/endpoints/model";
import type { TechnicalRequirementRow as InspectionTechnicalRequirement } from "@/features/data-entry/models/types";

/**
 * ADR-0056 DynamicFormRenderer：schema 驱动动态表单（component_path 退役后的唯一渲染路径）。
 * 覆盖每种字段类型至少一支 + computed 调算法 + onChange 上报 {data,result,verdict}
 * + readOnly 灰化 + 无 config 回退通用采集卡。
 */

const param = (code: string, name = "测试参数"): InspectionParameter =>
  ({
    id: code,
    code,
    name,
    rawName: name,
    canonicalName: name,
    aliases: [],
    unit: "MPa",
    sourceType: "official",
    sortOrder: 1,
    createdAt: "",
    updatedAt: "",
  }) as InspectionParameter;

const REQ: InspectionTechnicalRequirement = {
  id: "req-42.5",
  tenantId: "TENANT-001",
  inspectionObjectCode: "OBJ-SP01-P1",
  inspectionParameterCode: "IP-0556",
  judgmentStandardCode: "GB 175-2023",
  valueType: "numeric",
  comparison: "≥",
  minValue: 17,
  judgmentMode: "automatic",
  verificationStatus: "verified",
  sortOrder: 1,
  createdAt: "",
  updatedAt: "",
} as InspectionTechnicalRequirement;

function makeProps(
  over: Partial<Parameters<typeof DynamicFormRenderer>[0]> = {},
): Parameters<typeof DynamicFormRenderer>[0] {
  return {
    parameter: param("IP-X"),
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

describe("parseFormSchema", () => {
  it("合法 config → FormSchema；无 fields/非对象 → null（回退通用采集卡）", () => {
    expect(parseFormSchema(undefined)).toBeNull();
    expect(parseFormSchema({})).toBeNull();
    expect(parseFormSchema({ fields: [] })).toBeNull();
    expect(parseFormSchema("not-object")).toBeNull();
    const s = parseFormSchema({
      fields: [{ field: "loads", type: "number_series", label: "破坏荷载", count: 3 }],
      computed: [
        {
          field: "strengths",
          algorithm: "compressive_strength",
          from: ["loads"],
          label: "强度",
        },
      ],
      params: { area: 22500 },
    });
    expect(s).not.toBeNull();
    expect(s!.fields).toHaveLength(1);
    expect(s!.params.area).toBe(22500);
  });
});

describe("number_series 渲染 N 输入", () => {
  it("count=3 → 3 个「试件 N 破坏荷载」输入框（placeholder=label）", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              { field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 3 },
            ],
          },
        })}
      />,
    );
    expect(
      container.querySelectorAll<HTMLInputElement>(
        'input[type="number"][placeholder="破坏荷载 (kN)"]',
      ).length,
    ).toBe(3);
    expect(screen.getAllByLabelText(/试件 \d+ 破坏荷载/)).toHaveLength(3);
  });
});

describe("computed 调算法 + onChange 上报 data/result", () => {
  it("compressive_strength：录荷载 → strengths/representative 进 data，display 出代表值", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          config: {
            fields: [
              { field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 3 },
            ],
            computed: [
              {
                field: "strengths",
                algorithm: "compressive_strength",
                from: ["loads"],
                label: "抗压强度代表值",
              },
            ],
            params: {},
          },
        })}
      />,
    );
    const inputs = screen.getAllByLabelText(/试件 \d+ 破坏荷载/);
    inputs.forEach((el) => fireEvent.change(el, { target: { value: "157.5" } }));
    const last = onChange.mock.calls.at(-1)![0] as {
      ext: Record<string, unknown>;
      result: string;
    };
    // 157.5 kN / 22500 mm² → 7 MPa；result = JSON.stringify(data)（报告链 result 兜底解析契约）
    expect(last.ext.loads).toEqual([157.5, 157.5, 157.5]);
    expect(last.ext.strengths).toEqual([7, 7, 7]);
    expect(last.ext.representative).toBe(7);
    expect(JSON.parse(last.result).representative).toBe(7);
    expect(screen.getByText(/抗压强度代表值/)).toBeInTheDocument();
  });

  it("gb17671（±10% 剔除）→ data.mean + 自动单项评定", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          techReqs: [REQ],
          config: {
            fields: [
              { field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 6 },
            ],
            computed: [
              {
                field: "strengths",
                algorithm: "compressive_strength",
                variant: "gb17671_compress",
                from: ["loads"],
                label: "抗压强度 (MPa)",
              },
            ],
            params: { area: 1600 },
          },
        })}
      />,
    );
    const inputs = screen.getAllByLabelText(/试件 \d+ 破坏荷载/);
    // 80kN ×6 → 50 MPa ≥ 17 → 合格
    inputs.forEach((el) => fireEvent.change(el, { target: { value: "80" } }));
    const last = onChange.mock.calls.at(-1)![0] as {
      ext: Record<string, unknown>;
      verdict: string;
    };
    expect(last.ext.mean).toBe(50);
    expect(last.verdict).toBe("合格");
  });
});

describe("select / select_series / input / textarea / input_series / number", () => {
  it("select 渲染 options；select_series 渲染 N 下拉（试件 N 渗水情况）", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              {
                field: "seepage",
                type: "select_series",
                label: "渗水情况",
                count: 6,
                options: ["未渗", "已渗"],
              },
              {
                field: "basis",
                type: "select",
                label: "检测依据",
                options: ["GB/T 50082-2009"],
              },
            ],
          },
        })}
      />,
    );
    expect(screen.getAllByLabelText(/试件 \d+ 渗水情况/)).toHaveLength(6);
    const sel = screen.getByLabelText("检测依据") as HTMLSelectElement;
    expect(sel.options).toHaveLength(2); // 空选项 + 1
  });

  it("input / textarea / number / input_series 各一支", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              { field: "note", type: "textarea", label: "备注" },
              { field: "who", type: "input", label: "检测人" },
              { field: "max", type: "number", label: "最大干密度 (g/cm³)" },
              { field: "codes", type: "input_series", label: "试样编号", count: 2 },
            ],
          },
        })}
      />,
    );
    expect(screen.getByLabelText("备注")).toBeTruthy();
    expect(screen.getByLabelText("检测人")).toBeTruthy();
    expect(screen.getByLabelText(/最大干密度/)).toBeTruthy();
    expect(screen.getAllByLabelText(/试件 \d+ 试样编号/)).toHaveLength(2);
  });
});

describe("table 类型渲染（颗粒级配）", () => {
  it("rows×columns 单元格 + columnOptions 列头 + rowExtras 附加列", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              {
                field: "sieveRetains",
                type: "table",
                label: "筛孔分计筛余 (%)",
                rows: 2,
                cellType: "number",
                rowExtras: [{ field: "totalBefore", label: "分筛前总量 (g)" }],
              },
            ],
            params: {
              columnOptionsSand: ["4.75mm", "2.36mm", "筛底"],
              columnOptionsGravel: ["90mm"],
              gravel: false,
            },
          },
        })}
      />,
    );
    expect(screen.getByText("4.75mm")).toBeInTheDocument();
    expect(screen.getByText("2.36mm")).toBeInTheDocument();
    // 2 行 × 3 筛孔 = 6 个分计筛余输入 + 2 个分筛前总量
    // 单元格 aria 形状 = `第 N 行 <列名>`
    expect(container.querySelectorAll('input[aria-label$="4.75mm"]').length).toBe(2);
    expect(container.querySelectorAll('input[aria-label$="分筛前总量 (g)"]').length).toBe(
      2,
    );
  });
});

describe("table 结构化列（2026-11-10 人裁三件）", () => {
  const structConfig = {
    fields: [
      {
        field: "strengthTable",
        type: "table",
        label: "力学结构化表",
        rows: 2,
        columns: [
          { field: "loads", label: "荷载 (kN)", mode: "input" },
          {
            field: "diameters",
            label: "公称直径 (mm)",
            mode: "readonly",
            source: "sample.specification",
          },
          {
            field: "strengths",
            label: "强度 (MPa)",
            mode: "computed",
            algorithm: "steel_tensile",
          },
          { field: "req", label: "标准要求", mode: "req_select" },
        ],
      },
    ],
    params: {},
  };

  it("readonly 列从 sampleSpecification 预填（Φ8 → 8）且灰化", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({ config: structConfig, sampleSpecification: "HRB400E Φ8" })}
      />,
    );
    const cells = screen.getAllByLabelText(/第 \d+ 行 公称直径/) as HTMLInputElement[];
    expect(cells).toHaveLength(2);
    for (const c of cells) {
      expect(c.value).toBe("8");
      expect(c.hasAttribute("readonly")).toBe(true);
    }
  });

  it("第 2 行 computed 逐行独立重算（rv[0] 修复：不再是 '-'）", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          config: structConfig,
          sampleSpecification: "Φ8",
        })}
      />,
    );
    const loads = screen.getAllByLabelText(/第 \d+ 行 荷载/) as HTMLInputElement[];
    fireEvent.change(loads[0]!, { target: { value: "40" } });
    const last1 = onChange.mock.calls.at(-1)![0] as { ext: Record<string, unknown> };
    const t1 = last1.ext["strengthTable"] as Record<string, number[]>;
    expect(t1.strengths![0]).toBeGreaterThan(0);
    fireEvent.change(loads[1]!, { target: { value: "60" } });
    const last2 = onChange.mock.calls.at(-1)![0] as { ext: Record<string, unknown> };
    const t2 = last2.ext["strengthTable"] as Record<string, number[]>;
    // 两行各自按本行荷载算出，行 2 不能因 rv[ri] 越界而落 0
    expect(t2.strengths![0]).toBeGreaterThan(0);
    expect(t2.strengths![1]).toBeGreaterThan(0);
  });

  it("req_select 列渲染标准要求下拉（空选项「——」+ techReqs）", () => {
    render(
      <DynamicFormRenderer {...makeProps({ config: structConfig, techReqs: [REQ] })} />,
    );
    const sel = screen.getAllByLabelText(/第 \d+ 行 标准要求/)[0] as HTMLSelectElement;
    // 空选项「——」（2026-11-11 用户裁定，原「未选」）+ 1 条技术要求
    expect(sel.options).toHaveLength(2);
    expect(sel.options[0]!.textContent).toBe("——");
    expect(sel.options[1]!.textContent).toContain("17"); // minValue 进 label
  });
});

describe("表格卡顶层 computed 自动评定（2026-11-11 未评定修复）", () => {
  // 用户场景（2026-11-11）：屈服强度表格卡录完荷载保存，单项评定恒「未评定」——
  // 机械性能表格卡 interface config 没有顶层 computed，schema.computed 派发从不
  // 发生（算法域 verdict 产物永远不进 outputs）。修复两件：
  // ① 渲染层派发 computed 前把表格列袋提升为顶层键（算法读 ctx.values["loads"]
  //    等顶层键，表格卡数据存 values["strengthTable"]={loads:[...]}）；
  // ② 种子给机械表格卡补顶层 computed（SSOT shared/seeds 三镜像同步）。
  const yieldTopComputed = {
    fields: [
      {
        field: "strengthTable",
        type: "table",
        label: "屈服强度测定",
        showLabel: false,
        rows: 2,
        columns: [
          { field: "loads", label: "荷载 (kN)", mode: "input" },
          {
            field: "diameters",
            label: "公称直径 (mm)",
            mode: "readonly",
            source: "sample.specification",
          },
          {
            field: "strengths",
            label: "强度 (MPa)",
            mode: "computed",
            algorithm: "steel_tensile",
          },
          { field: "req", label: "标准要求", mode: "req_select" },
        ],
      },
    ],
    params: {},
    computed: [
      {
        field: "mean",
        algorithm: "steel_tensile",
        from: ["loads"],
        label: "屈服强度均值 (MPa)",
        showDisplay: false,
      },
    ],
  };

  it("录完荷载 → 顶层 computed 派发，onChange 上报 verdict（≥minValue → 合格）", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          config: yieldTopComputed,
          techReqs: [REQ],
          sampleSpecification: "Φ25",
        })}
      />,
    );
    const loads = screen.getAllByLabelText(/第 \d+ 行 荷载/) as HTMLInputElement[];
    // 4000·260/(π·25²) ≈ 529.7 ≥ minValue 17 → 合格（meanOf 滤零，未填行不进均值）
    fireEvent.change(loads[0]!, { target: { value: "260" } });
    const last = onChange.mock.calls.at(-1)![0] as {
      verdict?: string;
      requirement?: string;
    };
    expect(last.verdict).toBe("合格");
    // needsTechReq=true（steel_tensile）→ requirement 文本随卡上报
    expect((last.requirement ?? "").length).toBeGreaterThan(0);
  });

  it("右上角评定位自动判定；不出均值行、不出手选单项评定（2026-11-11 用户裁定）", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          config: yieldTopComputed,
          techReqs: [REQ],
          sampleSpecification: "Φ25",
        })}
      />,
    );
    // 空卡：自动可达（已选 verified 技术要求）→ 不出手选「单项评定」下拉
    expect(screen.queryByLabelText("单项评定")).toBeNull();
    const loads = screen.getAllByLabelText(/第 \d+ 行 荷载/) as HTMLInputElement[];
    fireEvent.change(loads[0]!, { target: { value: "260" } });
    // 右上角评定位（头部 span）显示 自动判定结果
    expect(screen.getByText("合格")).toBeInTheDocument();
    // 不渲染均值 display 行（showDisplay:false；2026-11-11 用户裁定不要「均值：—」行）
    expect(screen.queryByText(/屈服强度均值 \(MPa\)：/)).toBeNull();
    // 自动已判定 → 手选下拉也不出现
    expect(screen.queryByLabelText("单项评定")).toBeNull();
  });

  it("不出表格小标题与底部技术要求下拉（2026-11-11 用户裁定：卡头已命名+逐行标准要求已够）", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          config: yieldTopComputed,
          techReqs: [REQ],
          sampleSpecification: "Φ25",
        })}
      />,
    );
    // showLabel:false → 不渲染「屈服强度测定」小标题
    expect(screen.queryByText("屈服强度测定")).toBeNull();
    // 卡内已有逐行「标准要求」列 → 不再渲染底部「技术要求」下拉（重复选择器）
    expect(screen.queryByLabelText("技术要求")).toBeNull();
    // 逐行标准要求下拉仍在（req_select 列，aria=`第 N 行 标准要求`）
    expect(screen.getAllByLabelText(/第 \d+ 行 标准要求/).length).toBeGreaterThan(0);
  });
});

describe("比值表格跨记录预填（强屈比/超强比，2026-11-10 人裁）", () => {
  const ratioConfig = {
    fields: [
      {
        field: "ratioTable",
        type: "table",
        label: "比值测定",
        rows: 2,
        columns: [
          {
            field: "strengths",
            label: "强屈比",
            mode: "computed",
            algorithm: "yield_ratio",
            decimals: 2,
          },
          {
            field: "superRatios",
            label: "超强比",
            mode: "computed",
            algorithm: "auto_calc_ratio",
            variant: "super_ratio",
            decimals: 2,
          },
        ],
      },
    ],
    params: {},
  };
  const CR = {
    tensileStrengths: [540, 550],
    yieldStrengths: [420, 430],
    specStandardYield: 400,
  };

  it("无 input 列的比值表：crossRecord 到位即预填，不依赖手输触发", async () => {
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ config: ratioConfig, crossRecord: CR })} />,
    );
    // effect 回填异步落值
    await new Promise((r) => setTimeout(r, 0));
    // computed 列渲染为 td 文本（非 input）
    const ql = [...container.querySelectorAll("td")].filter((td) =>
      /^1\.\d{2}$/.test(td.textContent ?? ""),
    );
    expect(ql.map((td) => td.textContent)).toEqual(["1.29", "1.05", "1.28", "1.08"]);
  });
});

describe("onChange 上报 verdict / readOnly 灰化", () => {
  it("readOnly：输入被吞，onChange 不触发", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          readOnly: true,
          config: {
            fields: [
              { field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 3 },
            ],
          },
        })}
      />,
    );
    const input = screen.getAllByLabelText(/试件 \d+ 破坏荷载/)[0]!;
    expect(input.hasAttribute("readonly") || (input as HTMLInputElement).disabled).toBe(
      true,
    );
    fireEvent.change(input, { target: { value: "80" } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("record.ext 回显：loads 初值来自 ext", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          record: {
            id: "r1",
            tenantId: "T",
            sampleId: "s1",
            parameterCode: "IP-X",
            ext: { loads: [120, 135, 0] },
            requirement: "",
            result: "",
            createdAt: "",
            updatedAt: "",
          },
          config: {
            fields: [
              { field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 3 },
            ],
          },
        })}
      />,
    );
    const inputs = screen.getAllByLabelText(/试件 \d+ 破坏荷载/) as HTMLInputElement[];
    expect(inputs[0]!.value).toBe("120");
    expect(inputs[1]!.value).toBe("135");
    expect(inputs[2]!.value).toBe("");
  });
});

describe("无 config / 无 fields → 通用采集卡回退", () => {
  it("渲染三格：技术要求 / 检测结果 / 单项评定；检测依据下拉已除（2026-11-11 用户裁定）", () => {
    render(<DynamicFormRenderer {...makeProps({ config: undefined })} />);
    expect(screen.queryByText("检测依据")).not.toBeInTheDocument();
    expect(screen.getByText("技术要求")).toBeInTheDocument();
    expect(screen.getByText("检测结果")).toBeInTheDocument();
    expect(screen.getByText("单项评定")).toBeInTheDocument();
  });

  it("通用卡：录检测结果 + 单项评定 → onChange 上报 result/verdict", () => {
    const onChange = vi.fn();
    render(<DynamicFormRenderer {...makeProps({ config: undefined, onChange })} />);
    fireEvent.change(screen.getByPlaceholderText("录入检测结果"), {
      target: { value: "18.2" },
    });
    fireEvent.change(screen.getAllByLabelText("单项评定")[0]!, {
      target: { value: "合格" },
    });
    const calls = onChange.mock.calls.map((c) => c[0]);
    expect(calls.some((p) => (p as { result?: string }).result === "18.2")).toBe(true);
    expect(calls.some((p) => (p as { verdict?: string }).verdict === "合格")).toBe(true);
  });
});
