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
    // 缺省参数 code 与 REQ.inspectionParameterCode 对齐（2026-11-11 起 reqOptions
    // 按当前参数过滤——通用卡同款口径，防跨参数技术要求误喂自动判定）
    parameter: param("IP-0556"),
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

const stdReq = (id: string, std: string): InspectionTechnicalRequirement =>
  ({
    ...REQ,
    id,
    inspectionParameterCode: "IP-0556",
    comparison: "≤",
    minValue: null,
    maxValue: 0.06,
    unit: "%",
    judgmentStandardCode: std,
  }) as unknown as InspectionTechnicalRequirement;

// 卡内选择器退役（2026-11-24 查找式裁定 3）后，标准号/维度注记的幸存面 =
// needsTechReq 卡底部只读参照行（requirementOptionLabel(attrReq, reqMultiStd)）
const BOTTOM_ROW_CARD = {
  fields: [{ field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 3 }],
  computed: [
    { field: "strengths", algorithm: "gb17671_compress", from: ["loads"], label: "强度" },
  ],
};

describe("参照行文本注记（原 req_select option 注记，2026-11-24 下拉退役后迁面）", () => {
  it("候选同限值跨两标准 → 参照行文本带标准号可辨（reqMultiStd 注记）", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: BOTTOM_ROW_CARD,
          techReqs: [
            stdReq("req-gb175", "GB 175-2023"),
            stdReq("req-gb200", "GB/T 200-2025"),
          ],
        })}
      />,
    );
    // attrReq 首行兜底（sortOrder 同 1 → 数组序），reqMultiStd=true → 拼标准号
    expect(screen.getByText("≤ 0.06 %（GB 175-2023）")).toBeInTheDocument();
  });

  it("候选单标准 → 参照行文本不带标准号也不带维度注记（2026-11-25 用户反馈：回显是归因镜像非候选选择，维度后缀是噪音）", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: BOTTOM_ROW_CARD,
          techReqs: [
            { ...stdReq("req-c", "GB 175-2023"), model: "C类", sortOrder: 0 },
            stdReq("req-gb175", "GB 175-2023"),
          ],
        })}
      />,
    );
    expect(screen.getByText("≤ 0.06 %")).toBeInTheDocument();
    expect(screen.queryByText(/GB 175-2023/)).toBeNull();
    expect(screen.queryByText(/（C类）/)).toBeNull();
  });
});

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
    // 2026-11-24 查找式改形：卡内下拉退役——attrReq 首行兜底，录入即自动评定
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

  it("req_select 格回显判定参照行文本（2026-11-25 人裁：占位符藏参照=「要求 — 但评定不合格」观感矛盾）", () => {
    render(
      <DynamicFormRenderer {...makeProps({ config: structConfig, techReqs: [REQ] })} />,
    );
    // 行内选择器仍不渲染——判定参照全服务端选行，格内只读回显 attribution 镜像行
    expect(screen.queryByLabelText(/第 \d+ 行 标准要求/)).toBeNull();
    // 2 行 → 2 个参照格（REQ 夹具无 unit → 文本无单位后缀；单标准无注记）
    expect(screen.getAllByText("≥ 17")).toHaveLength(2);
  });

  it("无参照行 → req_select 格保持「—」占位（此时评定亦「——」不评定，语义闭环）", () => {
    render(<DynamicFormRenderer {...makeProps({ config: structConfig })} />);
    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("候选跨多标准 → 参照格文本带标准号注记（reqMultiStd）", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: structConfig,
          techReqs: [stdReq("req-a", "GB 175-2023"), stdReq("req-b", "GB/T 2015-2017")],
        })}
      />,
    );
    // attrReq = sortOrder 升序首行（同序保持原数组序 → req-a）
    expect(screen.getAllByText("≤ 0.06 %（GB 175-2023）")).toHaveLength(2);
  });

  it("回显不带 model/grade/spec 维度注记（2026-11-25 用户反馈：技术要求多了「（P·O）」——归因镜像非候选选择，维度已由服务端选行消化）", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: structConfig,
          techReqs: [{ ...stdReq("req-po", "GB 175-2023"), model: "P·O" }],
        })}
      />,
    );
    expect(screen.getAllByText("≤ 0.06 %")).toHaveLength(2);
    expect(screen.queryAllByText("≤ 0.06 %（P·O）")).toHaveLength(0);
  });
});

// 屈服强度表格卡 fixture（带顶层 computed；模块级供多个 describe 复用）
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

describe("表格卡顶层 computed 自动评定（2026-11-11 未评定修复）", () => {
  // 用户场景（2026-11-11）：屈服强度表格卡录完荷载保存，单项评定恒「未评定」——
  // 机械性能表格卡 interface config 没有顶层 computed，schema.computed 派发从不
  // 发生（算法域 verdict 产物永远不进 outputs）。修复两件：
  // ① 渲染层派发 computed 前把表格列袋提升为顶层键（算法读 ctx.values["loads"]
  //    等顶层键，表格卡数据存 values["strengthTable"]={loads:[...]}）；
  // ② 种子给机械表格卡补顶层 computed（SSOT shared/seeds 三镜像同步）。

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
    // 2026-11-24 查找式改形：行内 req_select 退役——attrReq 首行兜底，录入即自动评定
    // 4000·260/(π·25²) ≈ 529.7 → 整数修约 530 ≥ minValue 17 → 合格（meanOf 滤零，未填行不进均值）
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
    // 空卡：自动可达（verified 技术要求在位，attrReq 首行兜底）→ 不出手选「单项评定」下拉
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
    // 逐行标准要求列只读回显判定参照（2026-11-25 人裁：不再「—」硬编码占位），
    // 列头保留防列宽漂移
    expect(screen.getAllByText("≥ 17").length).toBeGreaterThan(0);
  });
});

describe("单项评定手选全线退役（2026-11-11 用户裁定「都不要」）", () => {
  // 有无技术要求、自动可达与否，一律不出手选——评定只走算法域自动判定，
  // 判不了保持「未评定」。水泥卡旧锚「无技术要求回退手选」随裁定废止。
  it("伸长率卡（无本参数 verified 技术要求）：输入后也不出手选，徽章显——（2026-11-24 裁定）", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({
          onChange,
          config: yieldTopComputed,
          techReqs: [{ ...REQ, inspectionParameterCode: "IP-别的参数" }],
          sampleSpecification: "Φ25",
        })}
      />,
    );
    const loads = screen.getAllByLabelText(/第 \d+ 行 荷载/) as HTMLInputElement[];
    fireEvent.change(loads[0]!, { target: { value: "260" } });
    expect(screen.queryByLabelText("单项评定")).toBeNull();
    // 徽章 span（text-xs）与行内 req_select 下拉空选项都显「——」——取 getAllByText
    expect(screen.getAllByText("——").length).toBeGreaterThanOrEqual(1);
  });

  it("通用采集卡：不出单项评定下拉（两格：技术要求/检测结果）", () => {
    render(<DynamicFormRenderer {...makeProps({})} />);
    expect(screen.queryByLabelText("单项评定")).toBeNull();
    expect(screen.getByLabelText("技术要求")).toBeInTheDocument();
    // 检测结果与技术要求同单位口径（2026-11-20 收敛批人裁；缺省 param unit=MPa）
    expect(screen.getByText("检测结果 (MPa)")).toBeInTheDocument();
  });
});

describe("弯曲性能卡（rebar-bend，2026-11-11 用户裁定按报告模板建卡）", () => {
  const bendConfig = {
    fields: [
      {
        field: "bendTable",
        type: "table",
        label: "弯曲性能",
        showLabel: false,
        rows: 2,
        columns: [
          { field: "bendDiameters", label: "弯心直径 (mm)", mode: "input" },
          {
            field: "results",
            label: "弯曲结果",
            mode: "select",
            options: ["无裂纹", "裂纹"],
          },
        ],
      },
    ],
    computed: [
      {
        field: "bendVerdict",
        algorithm: "manual",
        variant: "rebar_bend",
        from: ["results"],
        label: "弯曲性能评定",
        showDisplay: false,
      },
    ],
    params: {},
  };

  it("select 列渲染行内下拉（无裂纹/裂纹），全无裂纹 → 自动合格", () => {
    const onChange = vi.fn();
    render(<DynamicFormRenderer {...makeProps({ onChange, config: bendConfig })} />);
    const sels = screen.getAllByLabelText(/第 \d+ 行 弯曲结果/) as HTMLSelectElement[];
    expect(sels).toHaveLength(2);
    expect(Array.from(sels[0]!.options).map((o) => o.textContent)).toContain("无裂纹");
    for (const s of sels) fireEvent.change(s, { target: { value: "无裂纹" } });
    const last = onChange.mock.calls.at(-1)![0] as { verdict?: string };
    expect(last.verdict).toBe("合格");
    expect(screen.getByText("合格")).toBeInTheDocument();
  });

  it("任一行裂纹 → 自动不合格", () => {
    const onChange = vi.fn();
    render(<DynamicFormRenderer {...makeProps({ onChange, config: bendConfig })} />);
    const sels = screen.getAllByLabelText(/第 \d+ 行 弯曲结果/) as HTMLSelectElement[];
    fireEvent.change(sels[0]!, { target: { value: "无裂纹" } });
    fireEvent.change(sels[1]!, { target: { value: "裂纹" } });
    const last = onChange.mock.calls.at(-1)![0] as { verdict?: string };
    expect(last.verdict).toBe("不合格");
  });
});

describe("重量偏差卡（rebar-weight-deviation，2026-11-11 用户裁定按报告模板建卡）", () => {
  // 模板实证数字：长度 595/599/604/599/694（Σ3091）、实际总重 18985g、
  // 理论重量 6.31g/mm → dev = (18985−6.31×3091)/(6.31×3091)×100 ≈ −2.7。
  const weightConfig = {
    fields: [
      {
        field: "weightTable",
        type: "table",
        label: "重量偏差 (%)",
        showLabel: false,
        rows: 1,
        columns: [
          { field: "lengths1", label: "试样长度1 (mm)", mode: "input" },
          { field: "lengths2", label: "试样长度2 (mm)", mode: "input" },
          { field: "lengths3", label: "试样长度3 (mm)", mode: "input" },
          { field: "lengths4", label: "试样长度4 (mm)", mode: "input" },
          { field: "lengths5", label: "试样长度5 (mm)", mode: "input" },
          { field: "actualWeights", label: "试样实际总重量 (g)", mode: "input" },
          { field: "theoryWeights", label: "理论重量 (g/mm)", mode: "input" },
          { field: "req", label: "技术要求", mode: "req_select" },
          {
            field: "weightDeviation",
            label: "检测结果 (%)",
            mode: "computed",
            algorithm: "manual",
            variant: "weight_deviation",
            decimals: 1,
          },
        ],
      },
    ],
    computed: [
      {
        field: "weightDeviation",
        algorithm: "manual",
        variant: "weight_deviation",
        from: [
          "lengths1",
          "lengths2",
          "lengths3",
          "lengths4",
          "lengths5",
          "actualWeights",
          "theoryWeights",
        ],
        label: "重量偏差 (%)",
        showDisplay: false,
      },
    ],
    params: {},
  };
  const RANGE_REQ = {
    ...REQ,
    inspectionParameterCode: "IP-0556",
    comparison: "range",
    valueType: "range",
    minValue: -3.5,
    maxValue: 3.5,
  } as InspectionTechnicalRequirement;

  it("模板数字 → 检测结果列 −2.7，±3.5 range 内 → 自动合格", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({ onChange, config: weightConfig, techReqs: [RANGE_REQ] })}
      />,
    );
    const set = (label: RegExp, value: string) => {
      const el = screen.getByLabelText(label) as HTMLInputElement;
      fireEvent.change(el, { target: { value } });
    };
    // 2026-11-24 查找式改形：行内 req_select 退役——attrReq 首行兜底，录入即自动评定
    set(/第 1 行 试样长度1/, "595");
    set(/第 1 行 试样长度2/, "599");
    set(/第 1 行 试样长度3/, "604");
    set(/第 1 行 试样长度4/, "599");
    set(/第 1 行 试样长度5/, "694");
    set(/第 1 行 试样实际总重量/, "18985");
    set(/第 1 行 理论重量/, "6.31");
    const last = onChange.mock.calls.at(-1)![0] as {
      verdict?: string;
      ext?: Record<string, unknown>;
    };
    expect(last.verdict).toBe("合格");
    // 列内逐行重算产物进表格袋（检测结果 −2.7，decimals 1）
    const bag = (last.ext?.["weightTable"] ?? {}) as Record<string, number[]>;
    expect(bag["weightDeviation"]?.[0]).toBeCloseTo(-2.7, 5);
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
  it("渲染两格：技术要求 / 检测结果；单项评定已退役、检测依据已除（2026-11-11 用户裁定）", () => {
    render(<DynamicFormRenderer {...makeProps({ config: undefined })} />);
    expect(screen.queryByText("检测依据")).not.toBeInTheDocument();
    // label 带单位冒号（2026-11-18 用户裁定③④；缺省 param unit=MPa）；
    // 检测结果同单位口径（2026-11-20 收敛批人裁）
    expect(screen.getByText("技术要求 (MPa)：")).toBeInTheDocument();
    expect(screen.getByText("检测结果 (MPa)")).toBeInTheDocument();
    expect(screen.queryByText("单项评定")).toBeNull();
  });

  it("通用卡：录检测结果 → onChange 上报 result（判定不再手选，走自动/详情面）", () => {
    const onChange = vi.fn();
    render(<DynamicFormRenderer {...makeProps({ config: undefined, onChange })} />);
    fireEvent.change(screen.getByPlaceholderText("录入检测结果"), {
      target: { value: "18.2" },
    });
    const calls = onChange.mock.calls.map((c) => c[0]);
    expect(calls.some((p) => (p as { result?: string }).result === "18.2")).toBe(true);
  });
});

describe("技术要求标签带单位和冒号（2026-11-18 用户裁定③④）", () => {
  it("通用卡：unit=MPa → 「技术要求 (MPa)：」；无 unit → 「技术要求：」", () => {
    render(<DynamicFormRenderer {...makeProps({ config: undefined })} />);
    expect(screen.getByText("技术要求 (MPa)：")).toBeInTheDocument();
    cleanup();
    const noUnit = { ...param("IP-U0", "无单位参数"), unit: "" };
    render(
      <DynamicFormRenderer
        {...makeProps({ config: undefined, parameter: noUnit as InspectionParameter })}
      />,
    );
    expect(screen.getByText("技术要求：")).toBeInTheDocument();
    expect(screen.queryByText("技术要求 (MPa)：")).toBeNull();
  });

  it("schema 卡底部下拉：needsTechReq 且无 req_select 列 → 「技术要求 (MPa)：」", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              { field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 3 },
            ],
            computed: [
              {
                field: "strengths",
                algorithm: "gb17671_compress",
                from: ["loads"],
                label: "强度",
              },
            ],
          },
          techReqs: [REQ],
        })}
      />,
    );
    expect(screen.getByText("技术要求 (MPa)：")).toBeInTheDocument();
  });
});

describe("computed 显示并入技术要求同一行（2026-11-18 用户裁定）", () => {
  it("底部参照行在位时，「强度：—」并入参照同一行，不再单独成行", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              { field: "loads", type: "number_series", label: "破坏荷载 (kN)", count: 3 },
            ],
            computed: [
              {
                field: "strengths",
                algorithm: "gb17671_compress",
                from: ["loads"],
                label: "强度",
              },
            ],
          },
          techReqs: [REQ],
        })}
      />,
    );
    // 下拉退役（2026-11-24 裁定 3）——底部行变只读参照行（label + 参照文本 span），
    // computed 单行显示仍与之同排（2026-11-18 用户裁定布局不变）
    const row = screen.getByText("技术要求 (MPa)：").closest("div")!;
    expect(row.textContent).toContain("强度：—");
    // 「强度：」全文唯一——并入行后不再有独立 display 行
    expect(screen.getAllByText("强度：").length).toBe(1);
  });

  it("无底部下拉（req_select 列在卡内）时 display 仍独立成行不丢失", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          config: {
            fields: [
              {
                field: "strengthTable",
                type: "table",
                label: "强度测定",
                showLabel: false,
                rows: 1,
                columns: [
                  { field: "loads", label: "荷载 (kN)", mode: "input" },
                  { field: "req", label: "标准要求", mode: "req_select" },
                ],
              },
            ],
            params: {},
            computed: [
              {
                field: "strengths",
                algorithm: "gb17671_compress",
                from: ["loads"],
                label: "强度",
              },
            ],
          },
          techReqs: [REQ],
          sampleSpecification: "Φ25",
        })}
      />,
    );
    // 表格卡（req_select 列）→ 无底部下拉，computed 单行显示保持旧位独立成行
    expect(screen.queryByLabelText("技术要求")).toBeNull();
    expect(container.textContent).toContain("强度：—");
    // 独立 display 行与技术要求行同款背景和边距（2026-11-18 用户裁定：
    // 「这几个界面要跟技术要求一下，要有背景，要有边距」）
    const box = screen.getByText("强度：").closest(".bg-gray-50")!;
    expect(box.className).toContain("bg-gray-50");
    expect(box.className).toContain("p-2");
  });
});

describe("技术要求选择器维度注记（批57/账 57①）", () => {
  it("model 维度行 option 显示拼注记（F类/C类 同限值可辨）；value 仍存纯限值文本", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({
          techReqs: [
            { ...REQ, id: "req-c", model: "C类" },
            { ...REQ, id: "req-f", model: "F类" },
          ],
        })}
      />,
    );
    const sel = screen.getAllByLabelText("技术要求")[0] as HTMLSelectElement;
    const texts = Array.from(sel.options).map((o) => o.textContent);
    expect(texts.some((t) => t!.includes("（C类）"))).toBe(true);
    expect(texts.some((t) => t!.includes("（F类）"))).toBe(true);
    // value 面不注记（存限值文本——判定正确性面不变）
    const optC = Array.from(sel.options).find((o) => o.textContent!.includes("（C类）"))!;
    expect(optC.value).not.toContain("（C类）");
  });

  it("无维度行保持纯限值文本（零视觉变化面）", () => {
    render(<DynamicFormRenderer {...makeProps({ techReqs: [REQ] })} />);
    const sel = screen.getAllByLabelText("技术要求")[0] as HTMLSelectElement;
    const texts = Array.from(sel.options).map((o) => o.textContent);
    expect(texts.every((t) => !t!.includes("（"))).toBe(true);
  });
});

// —— 列头单位注入（2026-11-20 人裁「单位由参数传入」收敛批） ——
// 表格卡「技术要求/检测结果」两列列头按单位动态加后缀：tech-req 行 unit 优先
// （标准真源），参数字典 unit 兜底（覆盖零限值行参数如比表面积）；两侧都无单位
// 退纯标签。config 不写死单位后缀（标准升版改单位零种子改动）。
const UNIT_TABLE_CONFIG = {
  fields: [
    {
      field: "resultTable",
      type: "table",
      label: "检测结果",
      rows: 1,
      showLabel: false,
      columns: [
        { field: "req", label: "技术要求", mode: "req_select" },
        { field: "values", label: "检测结果", mode: "input" },
      ],
    },
  ],
};
const thTexts = (container: HTMLElement): string[] =>
  Array.from(container.querySelectorAll("thead th")).map((th) => th.textContent);

describe("列头单位注入（收敛批：默认卡+单位动态注入）", () => {
  it("tech-req 行带 unit → 技术要求/检测结果 列头加后缀", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ config: UNIT_TABLE_CONFIG, techReqs: [{ ...REQ, unit: "%" }] })}
      />,
    );
    const ths = thTexts(container);
    expect(ths).toContain("技术要求 (%)");
    expect(ths).toContain("检测结果 (%)");
  });

  it("tech-req 行无 unit、参数字典有 → 参数 unit 兜底（比表面积 m²/kg 形）", () => {
    const p = { ...param("IP-0548", "细度（比表面积）"), unit: "m²/kg" };
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          parameter: p as InspectionParameter,
          config: UNIT_TABLE_CONFIG,
          techReqs: [{ ...REQ, unit: "" }],
        })}
      />,
    );
    const ths = thTexts(container);
    expect(ths).toContain("技术要求 (m²/kg)");
    expect(ths).toContain("检测结果 (m²/kg)");
  });

  it("tech-req unit 优先于参数 unit（标准真源优先）", () => {
    const p = { ...param("IP-0556"), unit: "MPa" };
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          parameter: p as InspectionParameter,
          config: UNIT_TABLE_CONFIG,
          techReqs: [{ ...REQ, unit: "%" }],
        })}
      />,
    );
    const ths = thTexts(container);
    expect(ths).toContain("技术要求 (%)");
    expect(ths).not.toContain("技术要求 (MPa)");
  });

  it("两侧都无单位 → 纯「技术要求/检测结果」", () => {
    const p = { ...param("IP-Y"), unit: "" };
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({
          parameter: p as InspectionParameter,
          config: UNIT_TABLE_CONFIG,
          techReqs: [],
        })}
      />,
    );
    const ths = thTexts(container);
    expect(ths).toContain("技术要求");
    expect(ths).toContain("检测结果");
    expect(ths.every((t) => !t!.includes("("))).toBe(true);
  });

  it("非技术要求/检测结果列头不注入（专用卡既有单位后缀零变化）", () => {
    const cfg = {
      fields: [
        {
          field: "t",
          type: "table",
          label: "凝结时间",
          rows: 1,
          showLabel: false,
          columns: [
            { field: "a", label: "初凝 (min)", mode: "input" },
            { field: "b", label: "标准要求 (min)", mode: "req_select" },
          ],
        },
      ],
    };
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ config: cfg, techReqs: [{ ...REQ, unit: "h" }] })}
      />,
    );
    const ths = thTexts(container);
    expect(ths).toContain("初凝 (min)");
    expect(ths).toContain("标准要求 (min)");
  });
});
