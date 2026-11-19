// 挂账 58 formula 型运行时求值接线（2026-11-19 人裁 AskUserQuestion 三决定：
// ①ident 键=IP 码直做 ②REGISTRY 加 formula 项（走 computed 派发链）③合成格只读自动算）。
// 驱动行 IP-0568 总量 = IP-0621(SiO2)+IP-0622(Fe2O3)+IP-0623(Al2O3)
// （GB/T 1596-2017 7.3 三输入合成；现行 calc 行 manual+公式在 remark，录入员手算）。
// 本守卫钉三面：calc 行 formula 型 / IP-0568 卡 v2 接线 / REGISTRY.formula 运行时行为。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { checkFormulaEngine } from "../../src/lib/standard-gen/calc-method-gate";
import { formulaIdents } from "../../src/lib/calc-engine/parser";
import {
  REGISTRY,
  runAlgorithm,
  type AlgorithmContext,
} from "../../src/features/data-entry/models/algorithms";
import type { FormulaInput } from "../../src/features/data-entry/models/types";
import type { TechnicalRequirement } from "../../src/api/endpoints/model/technicalRequirement";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);

type Row = Record<string, unknown>;

const readSeed = (name: string) =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${name}`), "utf8"),
  ) as Row[];

const calcRows = readSeed("inspection_calculation_methods.json");
const interfaces = readSeed("inspection_param_interfaces.json");
const parameters = readSeed("inspection_parameters.json");

const FORMULA = "IP-0621 + IP-0622 + IP-0623";
const REFS = ["IP-0621", "IP-0622", "IP-0623"];

const techReq = () =>
  ({
    comparison: "≥",
    minValue: 70.0,
    maxValue: null,
    valueType: "number",
    verificationStatus: "verified",
  }) as unknown as TechnicalRequirement;

const baseCtx = (formulaInput: FormulaInput | undefined): AlgorithmContext => ({
  values: {},
  params: {},
  techReq: techReq(),
  techReqId: "tr-x",
  techReqLabel: "≥70.0",
  crossRecord: undefined,
  formulaInput,
});

const computedEntry = {
  field: "total",
  algorithm: "formula",
  from: REFS,
  label: "总量合成 (%)",
};

describe("挂账 58 formula 接线——calc 行 formula 型", () => {
  it("IP-0568 calc 行 algorithm_type=formula + formula 串钉值 + 引擎门过", () => {
    const row = calcRows.find(
      (r) =>
        r.inspection_parameter_code === "IP-0568" &&
        r.inspection_object_code === "OBJ-SP01-P7",
    );
    expect(row, "IP-0568 calc 行（OBJ-SP01-P7）").toBeDefined();
    expect(row!.algorithm_type, "algorithm_type 翻 formula").toBe("formula");
    expect(row!.formula, "formula 串=IP 码 ident 相加").toBe(FORMULA);
    expect(
      checkFormulaEngine(row!.formula as string, REFS),
      "引擎门白名单（ident 键=三依赖 IP 码）",
    ).toBeNull();
  });

  it("三依赖参数在册 + formula idents 与依赖集全等", () => {
    const codes = new Set(parameters.map((p) => p.code));
    for (const c of REFS) expect(codes.has(c), `${c} 在册`).toBe(true);
    expect(formulaIdents(FORMULA), "idents 抽取（DataEntryPage 跨参数取数同源）").toEqual(
      REFS,
    );
  });
});

describe("挂账 58 formula 接线——IP-0568 卡 v2（只读自动算）", () => {
  it("flyash-total-silica-alumina-iron v2：values 列转 computed formula + computed 接线", () => {
    const card = interfaces.find((r) => r.code === "flyash-total-silica-alumina-iron");
    expect(card, "卡在册").toBeDefined();
    expect(card!.version, "真实换版 v1→v2").toBe(2);
    const fields = card!.config as { fields: Row[]; computed?: Row[] };
    const cols = fields.fields[0]!.columns as Row[];
    const totalCol = cols.find((c) => c.field === "total");
    expect(
      totalCol,
      "合成列 field=total（data 键与 computed 同名，ratio 先例）",
    ).toBeDefined();
    expect(totalCol!.mode, "合成格只读自动算（人裁 ③）").toBe("computed");
    expect(totalCol!.algorithm).toBe("formula");
    expect(cols.find((c) => c.field === "req")?.mode, "技术要求列保留 req_select").toBe(
      "req_select",
    );
    expect(
      cols.some((c) => c.mode === "input"),
      "不再有手输列（总量=合成值非手录）",
    ).toBe(false);
    expect(
      fields.computed,
      "config.computed 接线（outputs→verdict→emit）",
    ).toContainEqual(expect.objectContaining(computedEntry));
  });
});

describe("REGISTRY formula 派发（挂账 58 运行时面）", () => {
  it("REGISTRY 注册 formula 键（不再 passthrough）", () => {
    expect(REGISTRY["formula"]).toBeDefined();
  });

  it("三输入到位 → 求值 + autoVerdict 对照限值行", () => {
    const out = runAlgorithm(
      computedEntry,
      baseCtx({
        formula: FORMULA,
        crossValues: { "IP-0621": 70.5, "IP-0622": 5.2, "IP-0623": 12.1 },
      }),
    );
    expect(out.data["total"], "70.5+5.2+12.1").toBe(87.8);
    expect(out.verdict, "87.8 ≥ 70.0 → 合格").toBe("合格");
  });

  it("依赖缺失 → 无值 + 指名警告（禁兜 0，硬规则 §3）", () => {
    const out = runAlgorithm(
      computedEntry,
      baseCtx({
        formula: FORMULA,
        crossValues: { "IP-0621": 70.5, "IP-0622": undefined, "IP-0623": 12.1 },
      }),
    );
    expect(out.data["total"]).toBeUndefined();
    expect(out.verdict).toBeUndefined();
    expect(out.warning, "警告指名缺失依赖").toContain("IP-0622");
  });

  it("未接线卡（formulaInput 缺）→ 纯透传零产物（manual 面回退）", () => {
    const out = runAlgorithm(computedEntry, baseCtx(undefined));
    expect(out.data["total"]).toBeUndefined();
    expect(out.verdict).toBeUndefined();
  });

  it("不合格面：62.0 < 70.0 → 不合格（C 类限值行换挂同理）", () => {
    const out = runAlgorithm(
      computedEntry,
      baseCtx({
        formula: FORMULA,
        crossValues: { "IP-0621": 50.2, "IP-0622": 6.1, "IP-0623": 5.7 },
      }),
    );
    expect(out.data["total"]).toBe(62);
    expect(out.verdict).toBe("不合格");
  });
});
