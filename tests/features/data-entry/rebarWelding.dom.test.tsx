import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import {
  tensileStrength,
  recomputeStrengths,
  meanOfSpecimen,
  parseTensileRecord,
  parseBendRecord,
  TRIAL_COUNT,
  EMPTY_TENSILE,
  type TensileSpecimen,
} from "@/features/data-entry/models/rebar-welding";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import type { ParamModelProps } from "@/features/data-entry/models/types";
import type { InspectionParameter } from "@/api/endpoints/model";
import type { TechnicalRequirementRow as InspectionTechnicalRequirement } from "@/features/data-entry/models/types";

/**
 * REQ-2026-015 / ADR-0056：钢筋焊接接头（抗拉 3 试件 / 弯曲 3 试件）——纯算法
 * 留在 models/rebar-welding.ts，渲染由 schema 驱动的 DynamicFormRenderer 承接
 * （variant welding_tensile / welding_bend）。schema 与
 * src/seeds/inspection_param_interfaces.json 同构。
 */

const PARAM: InspectionParameter = {
  code: "IP-0087",
  name: "抗拉强度",
  rawName: "抗拉强度",
  canonicalName: "抗拉强度",
  aliases: [],
  sourceType: "official",
  sortOrder: 0,
  unit: "MPa",
  createdAt: "2026-07-26",
  updatedAt: "2026-07-26",
};

const REQ: InspectionTechnicalRequirement = {
  id: "req-540",
  inspectionObjectCode: "OBJ-SP99",
  inspectionParameterCode: "IP-0087",
  judgmentStandardCode: "JGJ/T 27-2014",
  comparison: "≥",
  minValue: 540,
  valueType: "numeric",
  judgmentMode: "automatic",
  verificationStatus: "verified",
  sortOrder: 0,
  remark: "HRB400 闪光对焊抗拉强度 ≥ 540 MPa",
  createdAt: "2026-07-26",
  updatedAt: "2026-07-26",
};

const BEND_PARAM: InspectionParameter = {
  ...PARAM,
  code: "IP-0155",
  name: "弯曲性能",
  canonicalName: "弯曲性能",
};

function makeProps(over: Partial<ParamModelProps> = {}): ParamModelProps {
  return {
    parameter: PARAM,
    record: undefined,
    sampleId: "s-1",
    standards: [],
    stdParams: [],
    techReqs: [REQ],
    config: undefined,
    onChange: () => {},
    readOnly: false,
    ...over,
  };
}

describe("tensileStrength（JGJ/T 27-2014 Rm=4000·F/(π·d²)）", () => {
  it("d=25mm, F=270kN → 550 MPa（HRB400 实测典型值）", () => {
    expect(tensileStrength(270, 25)).toBe(550);
  });
  it("d=20mm, F=160kN → 509 MPa（2026-11-12 用户裁定：JGJ/T 27 引 GB/T 228.1，修约至 1 MPa 整数位）", () => {
    // 509.30 → 509（旧 round1 得 509.3，数值巧合相同；整数位下不再带小数）
    expect(tensileStrength(160, 20)).toBe(509);
  });
  it("d=32mm, F=440kN → 547 MPa（整数修约）", () => {
    // 547.06 → 547
    expect(tensileStrength(440, 32)).toBe(547);
  });
  it("F=0 或 d=0 → 0（按未填）", () => {
    expect(tensileStrength(0, 25)).toBe(0);
    expect(tensileStrength(270, 0)).toBe(0);
  });
  it("非有限数 → 0", () => {
    expect(tensileStrength(NaN, 25)).toBe(0);
    expect(tensileStrength(270, NaN)).toBe(0);
  });
});

describe("recomputeStrengths + meanOfSpecimen", () => {
  it("3 试件用硬编码 Φ22 后 strengths 跟着重算（整数修约）", () => {
    // Φ22 (d=22mm): Rm = 4000·F/(π·22²) → 1 MPa 整数位（2026-11-12 用户裁定）
    // F=270 → 4000*270/(π*484) = 710.3 → 710
    // F=268 → 4000*268/(π*484) = 705.0 → 705
    // F=272 → 4000*272/(π*484) = 715.5 → 716
    const spec: TensileSpecimen = {
      ...EMPTY_TENSILE,
      loads: [270, 268, 272],
    };
    const out = recomputeStrengths(spec);
    expect(out.strengths[0]).toBe(710);
    expect(out.strengths[1]).toBe(705);
    expect(out.strengths[2]).toBe(716);
  });
  it("meanOfSpecimen 取有效 strength 的算术均值（无剔除，JGJ/T 27 无 ±10% 规则；均值整数随行）", () => {
    const spec: TensileSpecimen = {
      ...EMPTY_TENSILE,
      loads: [270, 268, 272],
      strengths: [710.3, 705, 715.6],
    };
    // (710.3+705+715.6)/3 = 710.3 → 710
    expect(meanOfSpecimen(spec)).toBe(710);
  });
  it("部分荷载缺失 → mean 仅算存在的", () => {
    const spec: TensileSpecimen = {
      ...EMPTY_TENSILE,
      loads: [270, 0, 272],
      strengths: [710.3, 0, 715.6],
    };
    expect(meanOfSpecimen(spec)).toBe(713);
  });
  it("全空 → undefined", () => {
    expect(meanOfSpecimen(EMPTY_TENSILE)).toBeUndefined();
  });
});

describe("parseTensileRecord 反解析（扁平结构：1 样品 = 3 试件，techReqId 顶层；diameter 字段忽略）", () => {
  it("空 → EMPTY_TENSILE", () => {
    const r = parseTensileRecord(undefined);
    expect(r.loads).toEqual([0, 0, 0]);
    expect(r.techReqId).toBe("");
  });
  it("解析失败 → EMPTY_TENSILE", () => {
    const r = parseTensileRecord("{not json}");
    expect(r.loads).toEqual([0, 0, 0]);
  });
  it("合法 JSON → 字段逐一读出（diameter 字段被忽略）", () => {
    const raw = JSON.stringify({
      diameter: 25, // 历史数据遗留，应被忽略
      techReqId: "req-540",
      techReqLabel: "≥ 540 MPa",
      loads: [270, 268, 272],
      strengths: [550, 546, 554.1],
      fractureDistances: [50, 55, 45],
      fractureCharacteristics: ["母材断裂", "母材断裂", "焊缝断裂"],
    });
    const r = parseTensileRecord(raw);
    expect(r.loads).toEqual([270, 268, 272]);
    expect(r.fractureCharacteristics).toEqual(["母材断裂", "母材断裂", "焊缝断裂"]);
  });
});

describe("parseBendRecord 反解析（扁平结构：1 样品 = 3 试件）", () => {
  it("默认 → EMPTY_BEND", () => {
    const r = parseBendRecord(undefined);
    expect(r.angles).toEqual([90, 90, 90]);
    expect(r.results).toEqual(["合格", "合格", "合格"]);
  });
  it("合法 JSON → 字段读出", () => {
    const raw = JSON.stringify({
      angles: [90, 180, 90],
      results: ["合格", "不合格", "合格"],
    });
    const r = parseBendRecord(raw);
    expect(r.results[1]).toBe("不合格");
  });
  it("旧 specimens[] 数组回退 → 取 specimens[0]", () => {
    const raw = JSON.stringify({
      specimens: [{ angles: [90, 180, 90], results: ["合格", "不合格", "合格"] }],
    });
    const r = parseBendRecord(raw);
    expect(r.angles).toEqual([90, 180, 90]);
    expect(r.results[1]).toBe("不合格");
  });
});

const TENSILE_SCHEMA = {
  fields: [
    {
      field: "strengthTable",
      type: "table",
      label: "抗拉强度测定",
      rows: 3,
      columns: [
        { field: "loads", label: "最大荷重 (kN)", mode: "input" },
        { field: "fractureDistances", label: "断口距 (mm)", mode: "input" },
        { field: "fractureFeatures", label: "断裂特征", mode: "input_text" },
        {
          field: "strengths",
          label: "抗拉强度 (MPa)",
          mode: "computed",
          algorithm: "steel_tensile",
          variant: "welding_tensile",
          decimals: 0,
        },
        { field: "req", label: "标准要求", mode: "req_select" },
      ],
      showLabel: false,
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
};

const BEND_SCHEMA = {
  fields: [
    {
      field: "bendTable",
      type: "table",
      label: "弯曲性能测定",
      rows: 3,
      columns: [
        { field: "angles", label: "弯曲角度 (°)", mode: "input", defaultValue: 90 },
        {
          field: "results",
          label: "弯曲结果",
          mode: "select",
          options: ["合格", "不合格"],
          defaultValue: "合格",
        },
      ],
      showLabel: false,
    },
  ],
  computed: [
    {
      field: "verdictDraft",
      algorithm: "manual",
      variant: "welding_bend",
      from: ["results"],
      label: "弯曲性能评定",
    },
  ],
};

describe("焊接抗拉 UI（welding_tensile，1 样品 = 3 试件，规格 Φ22 进 params）", () => {
  beforeEach(() => cleanup()); // 防上一测试 DOM 残留干扰
  it("空 record → 3 行表格（荷重/断口距/断裂特征/逐行标准要求回显），底部技术要求下拉不重复渲染", () => {
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ config: TENSILE_SCHEMA })} />,
    );
    // 卡内 req_select 列承接技术要求 → 底部下拉不渲染（2026-11-11 hasReqSelectColumn 裁定）
    expect(screen.queryAllByLabelText("技术要求", { selector: "select" })).toHaveLength(
      0,
    );
    expect(screen.getAllByLabelText(/最大荷重/)).toHaveLength(TRIAL_COUNT);
    expect(screen.getAllByLabelText(/断口距/)).toHaveLength(TRIAL_COUNT);
    expect(screen.getAllByLabelText(/断裂特征/)).toHaveLength(TRIAL_COUNT);
    // req_select 列只读回显判定参照（2026-11-25 人裁：不再「—」硬编码占位）
    // ——3 行回显 REQ 首行（makeProps techReqs 单行；无 unit → 文本无后缀）
    const refCells = [...container.querySelectorAll("td")].filter(
      (td) => td.textContent === "≥ 540",
    );
    expect(refCells).toHaveLength(TRIAL_COUNT);
  });

  it("输入 F=270kN ×3（Φ22 硬编码在 params）→ 抗拉强度均值 710（整数）+ onChange 上报 strengths", () => {
    const onChange = vi.fn();
    const { container } = render(
      <DynamicFormRenderer {...makeProps({ config: TENSILE_SCHEMA, onChange })} />,
    );
    const loadInputs = screen.getAllByLabelText(/最大荷重/);
    loadInputs.forEach((el) => fireEvent.change(el, { target: { value: "270" } }));
    // d=22, F=270 → Rm = 710（1 MPa 整数位）；均值同值；显示行「{label}：{display}」分跨两节点，取容器文本断言
    const disp = container.querySelector("div.text-xs.text-gray-600");
    expect(disp?.textContent).toContain("抗拉强度 (MPa)：710");
    const last = onChange.mock.calls.at(-1)![0] as {
      ext: { strengths?: number[]; mean?: number };
    };
    expect(last.ext.strengths).toEqual([710, 710, 710]);
    expect(last.ext.mean).toBe(710);
  });

  it("技术要求候选在位（查找式：attrReq 首行兜底）均值 ≥ 要求 → 自动判 合格", () => {
    render(<DynamicFormRenderer {...makeProps({ config: TENSILE_SCHEMA })} />);
    // 2026-11-24 查找式改形：行内 req_select 退役——判定参照首行兜底，录入即自动评定
    const loadInputs = screen.getAllByLabelText(/最大荷重/);
    // d=22, F=270 → Rm≈710 MPa；技术要求 ≥540 → 合格
    loadInputs.forEach((el) => fireEvent.change(el, { target: { value: "270" } }));
    expect(screen.getAllByText("合格").length).toBeGreaterThan(0);
  });

  it("readOnly → onChange 不被调用（输入吞掉）", () => {
    const onChange = vi.fn();
    render(
      <DynamicFormRenderer
        {...makeProps({ config: TENSILE_SCHEMA, readOnly: true, onChange })}
      />,
    );
    fireEvent.change(screen.getAllByLabelText(/最大荷重/)[0]!, {
      target: { value: "270" },
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("焊接弯曲 UI（welding_bend，1 样品 = 3 试件）", () => {
  beforeEach(() => cleanup());
  it("空 record → 3 行（每行 1 角度 + 1 结果，角度/结果取 defaultValue）", () => {
    render(
      <DynamicFormRenderer
        {...makeProps({ parameter: BEND_PARAM, config: BEND_SCHEMA })}
      />,
    );
    expect(screen.getAllByLabelText(/弯曲角度/)).toHaveLength(TRIAL_COUNT);
    expect(screen.getAllByLabelText(/弯曲结果/)).toHaveLength(TRIAL_COUNT);
    const angles = screen.getAllByLabelText(/弯曲角度/) as HTMLInputElement[];
    expect(angles.every((el) => el.value === "90")).toBe(true);
    const results = screen.getAllByLabelText(/弯曲结果/) as HTMLSelectElement[];
    expect(results.every((el) => el.value === "合格")).toBe(true);
  });

  it("3 件全合格 → 整体 合格", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ parameter: BEND_PARAM, config: BEND_SCHEMA })}
      />,
    );
    const disp = container.querySelector("div.text-xs.text-gray-600");
    expect(disp?.textContent).toContain("弯曲性能评定：合格");
  });

  it("任一件不合格 → 整体 不合格", () => {
    const { container } = render(
      <DynamicFormRenderer
        {...makeProps({ parameter: BEND_PARAM, config: BEND_SCHEMA })}
      />,
    );
    const selects = screen.getAllByLabelText(/弯曲结果/) as HTMLSelectElement[];
    fireEvent.change(selects[1]!, { target: { value: "不合格" } });
    const disp = container.querySelector("div.text-xs.text-gray-600");
    expect(disp?.textContent).toContain("弯曲性能评定：不合格");
  });
});
