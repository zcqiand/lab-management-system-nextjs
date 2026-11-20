// 标准推导生成管线 · 卡模板骨架（批 A，钢筋域六族）。
// C 档工程键（field 键名/组件类型/列组装/showLabel）在此固化，生成器不猜（spec §9）；
// A/B 档以槽位承载。验收锚 = 模板+现行槽位值 deep-equal 现行种子卡 config
//（tests/lib/standard-gen/card-templates.test.ts 回归锚）。
// Phase 3 注（2026-11-17）：calc 行 specimen_count 列已删——行数/试件数由
// rows/count 槽位语料锚直读承载（specimen_count 来源值退役）。

type BaseSlots = {
  /** B 档语义词干（如「抗拉强度」「断后伸长率」），派生表头/列头/均值 label */
  label: string;
};

export type SteelTensileSlots = BaseSlots & {
  /** B 档：采集列 label（最大力 / 屈服荷载），不可从词干推导 */
  loadsLabel: string;
  /** A 档：越限高亮阈值（技术要求限值） */
  highlightMin: number;
  /** A 档：表格行数（语料锚直读；retest 翻倍策略由抽取端展开成显式 rows） */
  rows: number;
};

export function steelTensileCard(slots: SteelTensileSlots): unknown {
  const { label, loadsLabel, highlightMin, rows } = slots;
  return {
    fields: [
      {
        field: "strengthTable",
        type: "table",
        label: `${label}测定`,
        rows,
        columns: [
          { field: "loads", label: `${loadsLabel} (kN)`, mode: "input" },
          {
            field: "diameters",
            label: "公称直径 (mm)",
            mode: "readonly",
            source: "sample.specification",
          },
          {
            field: "strengths",
            label: `${label} (MPa)`,
            mode: "computed",
            algorithm: "steel_tensile",
            decimals: 0,
          },
          { field: "req", label: "标准要求", mode: "req_select" },
        ],
        highlight: {
          column: "strengths",
          rule: { op: "lt", value: highlightMin },
        },
        showLabel: false,
      },
    ],
    computed: [
      {
        field: "mean",
        algorithm: "steel_tensile",
        from: ["loads"],
        label: `${label}均值 (MPa)`,
        showDisplay: false,
      },
    ],
  };
}

export type ElongationSlots = BaseSlots & {
  /** 变体形态：agt = 最大力总伸长率（表键 agtTable + variant agt） */
  variant?: "agt";
  /** A 档：越限高亮阈值；现行人工卡无 highlight，缺省不落键（人工产物为准） */
  highlightMin?: number;
  /** A 档：表格行数（终审 finding 1 开槽，spec §9 rows 属 A 档标准可推导） */
  rows: number;
};

export function elongationCard(slots: ElongationSlots): unknown {
  const { label, variant, highlightMin, rows } = slots;
  const table: Record<string, unknown> = {
    field: variant === "agt" ? "agtTable" : "elongationTable",
    type: "table",
    label: `${label}测定`,
    rows,
    columns: [
      { field: "gaugeLengths", label: "原始标距 (mm)", mode: "input" },
      { field: "fractureLengths", label: "断后标距 (mm)", mode: "input" },
      {
        field: "strengths",
        label: `${label} (%)`,
        mode: "computed",
        algorithm: "elongation",
        ...(variant === "agt" ? { variant } : {}),
        decimals: 1,
      },
      { field: "req", label: "标准要求", mode: "req_select" },
    ],
    showLabel: false,
  };
  if (highlightMin !== undefined) {
    table.highlight = { column: "strengths", rule: { op: "lt", value: highlightMin } };
  }
  return {
    fields: [table],
    computed: [
      {
        field: "mean",
        algorithm: "elongation",
        from: ["gaugeLengths", "ratios"],
        label: `${label}均值 (%)`,
        ...(variant === "agt" ? { variant } : {}),
        showDisplay: false,
      },
    ],
    params: {},
  };
}

export type RatioSlots = BaseSlots & {
  /** A 档：表格行数（终审 finding 1 开槽） */
  rows: number;
};

export function yieldRatioCard(slots: RatioSlots): unknown {
  const { label, rows } = slots;
  return {
    fields: [
      {
        field: "ratioTable",
        type: "table",
        label: `${label}测定`,
        rows,
        columns: [
          {
            field: "strengths",
            label,
            mode: "computed",
            algorithm: "yield_ratio",
            decimals: 2,
          },
          { field: "req", label: "标准要求", mode: "req_select" },
        ],
        showLabel: false,
      },
    ],
    computed: [
      {
        field: "mean",
        algorithm: "yield_ratio",
        from: ["gaugeLengths", "ratios"],
        label: `${label}均值`,
        showDisplay: false,
      },
    ],
    params: {},
  };
}

export function superRatioCard(slots: RatioSlots): unknown {
  const { label, rows } = slots;
  return {
    fields: [
      {
        field: "superRatioTable",
        type: "table",
        label: `${label}测定`,
        rows,
        columns: [
          {
            field: "superRatios",
            label,
            mode: "computed",
            algorithm: "auto_calc_ratio",
            variant: "super_ratio",
            decimals: 2,
          },
          { field: "req", label: "标准要求", mode: "req_select" },
        ],
        showLabel: false,
      },
    ],
    computed: [
      {
        field: "mean",
        algorithm: "auto_calc_ratio",
        from: ["gaugeLengths", "ratios"],
        label: `${label}均值`,
        variant: "super_ratio",
        showDisplay: false,
      },
    ],
    params: {},
  };
}

export type RebarBendSlots = {
  /** 表头 label（如「弯曲性能」）；评定 label 派生为 `${label}评定` */
  label: string;
  /** B 档：结果 select 候选（如 无裂纹/裂纹） */
  options: string[];
  /** A 档：表格行数（终审 finding 1 开槽；同 variant 的 reverse-bend 卡 rows=1 已证非恒值） */
  rows: number;
};

export function rebarBendCard(slots: RebarBendSlots): unknown {
  const { label, options, rows } = slots;
  return {
    fields: [
      {
        field: "bendTable",
        type: "table",
        label,
        showLabel: false,
        rows,
        columns: [
          { field: "bendDiameters", label: "弯心直径 (mm)", mode: "input" },
          { field: "results", label: "弯曲结果", mode: "select", options },
        ],
      },
    ],
    computed: [
      {
        field: "bendVerdict",
        algorithm: "manual",
        variant: "rebar_bend",
        from: ["results"],
        label: `${label}评定`,
        showDisplay: false,
      },
    ],
    params: {},
  };
}

export type WeightDeviationSlots = {
  /** 表头 label（现行卡为「重量偏差 (%)」）；均值 label 同值 */
  label: string;
  /** A 档：表格行数（终审 finding 1 开槽） */
  rows: number;
};

export function weightDeviationCard(slots: WeightDeviationSlots): unknown {
  const { label, rows } = slots;
  return {
    fields: [
      {
        field: "weightTable",
        type: "table",
        label,
        showLabel: false,
        rows,
        columns: [
          ...[1, 2, 3, 4, 5].map((i) => ({
            field: `lengths${i}`,
            label: `试样长度${i} (mm)`,
            mode: "input",
          })),
          { field: "actualWeights", label: "试样实际总重量 (g)", mode: "input" },
          { field: "theoryWeights", label: "理论重量 (g/mm)", mode: "input" },
          { field: "req", label: "技术要求", mode: "req_select" },
          {
            field: "weightDeviation",
            // 纯标签——单位由渲染端按参数/技术要求行注入（2026-11-20 收敛批）
            label: "检测结果",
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
        label,
        showDisplay: false,
      },
    ],
    params: {},
  };
}

// 焊接两形态扩族（批C Task 2 → 2026-11-18 表格化批换表格形）：
// 断裂特征 input_text 列 / 标准要求 req_select 列（connection-tensile v4 同款）；
// 顶层 config.computed 原样保留（引擎/verdict/record JSON 形状不变），per-row
// 强度做 computed 列。

export type WeldingTensileSlots = {
  /** B 档语义词干（如「抗拉强度」），computed 列 label 派生 `${label} (MPa)` */
  label: string;
  /** B 档：荷重采集列 label 词干（最大荷重 / 最大力） */
  loadsLabel: string;
  /** 试件数（table rows） */
  count: number;
  /** C 档工程参数：母材公称直径（params.diameter，steel_tensile 计算输入） */
  diameter: number;
};

export function weldingTensileCard(slots: WeldingTensileSlots): unknown {
  const { label, loadsLabel, count, diameter } = slots;
  return {
    fields: [
      {
        field: "strengthTable",
        type: "table",
        label: `${label}测定`,
        rows: count,
        columns: [
          { field: "loads", label: `${loadsLabel} (kN)`, mode: "input" },
          { field: "fractureDistances", label: "断口距 (mm)", mode: "input" },
          { field: "fractureFeatures", label: "断裂特征", mode: "input_text" },
          {
            field: "strengths",
            label: `${label} (MPa)`,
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
        label: `${label} (MPa)`,
      },
    ],
    params: { diameter },
  };
}

export type WeldingBendSlots = {
  /** B 档：弯曲结果 select 候选（如 合格/不合格） */
  options: string[];
  /** 试件数（table rows） */
  count: number;
  /** C 档工程键：弯曲角度缺省（现行卡 90） */
  angleDefault: number;
  /** C 档工程键：弯曲结果缺省（现行卡 合格） */
  resultDefault: string;
};

export function weldingBendCard(slots: WeldingBendSlots): unknown {
  const { options, count, angleDefault, resultDefault } = slots;
  return {
    fields: [
      {
        field: "bendTable",
        type: "table",
        label: "弯曲性能测定",
        rows: count,
        columns: [
          {
            field: "angles",
            label: "弯曲角度 (°)",
            mode: "input",
            defaultValue: angleDefault,
          },
          {
            field: "results",
            label: "弯曲结果",
            mode: "select",
            options,
            defaultValue: resultDefault,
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
}

// 水泥两形态（批F Task 1 → 2026-11-18 表格化批换表格形）：GB/T 17671-2021 胶砂强度卡。
// 裁定 FT-2：rows 6/3、采集列 label「破坏荷载 (kN)」、params（area 1600 /
// span 100 / width 40）均为 GB/T 17671-2021 协议常数 → 模板固化不设槽。
// 顶层 config.computed 原样保留（±10% 剔除均值/评定在表下），per-row 强度做 computed 列。
export type CementStrengthSlots = {
  /** B 档：语义词干（抗压强度 / 抗折强度），派生 computed label `${label} (MPa)` */
  label: string;
};

export function cementCompressCard(slots: CementStrengthSlots): unknown {
  const { label } = slots;
  return {
    fields: [
      {
        field: "strengthTable",
        type: "table",
        label: `${label}测定`,
        rows: 6,
        columns: [
          { field: "loads", label: "破坏荷载 (kN)", mode: "input" },
          {
            field: "strengths",
            label: `${label} (MPa)`,
            mode: "computed",
            algorithm: "compressive_strength",
            variant: "gb17671_compress",
            decimals: 1,
          },
        ],
        showLabel: false,
      },
    ],
    computed: [
      {
        field: "strengths",
        algorithm: "compressive_strength",
        variant: "gb17671_compress",
        from: ["loads"],
        label: `${label} (MPa)`,
      },
    ],
    params: { area: 1600 },
  };
}

export function cementFlexuralCard(slots: CementStrengthSlots): unknown {
  const { label } = slots;
  return {
    fields: [
      {
        field: "strengthTable",
        type: "table",
        label: `${label}测定`,
        rows: 3,
        columns: [
          { field: "loads", label: "破坏荷载 (kN)", mode: "input" },
          {
            field: "strengths",
            label: `${label} (MPa)`,
            mode: "computed",
            algorithm: "flexural_strength",
            variant: "gb17671_flexural",
            decimals: 1,
          },
        ],
        showLabel: false,
      },
    ],
    computed: [
      {
        field: "strengths",
        algorithm: "flexural_strength",
        variant: "gb17671_flexural",
        from: ["loads"],
        label: `${label} (MPa)`,
      },
    ],
    params: { span: 100, width: 40 },
  };
}
