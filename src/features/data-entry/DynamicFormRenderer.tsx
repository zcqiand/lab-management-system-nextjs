// ADR-0056：schema 驱动动态表单渲染器——component_path 退役后的唯一渲染路径。
// 渲染层零业务计算：schema.computed 按 variant ?? algorithm 派发到 models/algorithms.ts
// 算法注册表；无 schema（config 缺失/解析失败）回退通用四格采集卡（算法域 requirement.ts
// 出技术要求文本，契约不再收 requirementCode）。
// R3（2026-11-23 人裁「都转给 rules」）：formula / auto_calc_ratio / yield_ratio /
// super_ratio 计算面改由 useCalcEvaluate（POST /api/calc/evaluate → rules）驱动，
// 本地注册表同键算法仅保留给纯 node 测试路径；formulaInput 缺位（无 calc 行）
// 时回退本地算法（数据面降级，不静默）。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/use-i18n";
import { dictVerdict } from "@/i18n/dict-verdict";
import type { TestRecord } from "@/api/endpoints/model";
import type {
  TechnicalRequirementRow as InspectionTechnicalRequirement,
  ParamModelProps,
} from "./models/types";
import {
  parseFormSchema,
  type FormSchema,
  type SchemaComputed,
  type SchemaField,
  type SchemaTableHighlight,
} from "./models/schema";
import {
  initValuesFromSchema,
  runAlgorithm,
  type AlgorithmContext,
  type AlgorithmOutput,
  type TableRowState,
} from "./models/algorithms";
import {
  requirementEchoLabel,
  requirementLabel,
  requirementOptionLabel,
} from "./models/requirement";
import { mergeFormulaCrossValues } from "./models/formula-sources";
import { useCalcEvaluate } from "./useCalcEvaluate";
import { sieveColumns } from "./models/gradation";

/** 只读灰化样式（与退役卡一致：read-only/disabled 双形态）。 */
const numCls =
  "w-28 border rounded px-2 py-1 text-sm read-only:bg-gray-50 read-only:text-gray-500";
const txtCls =
  "w-full border rounded px-2 py-1 text-sm read-only:bg-gray-50 read-only:text-gray-500";
const selCls =
  "border rounded px-2 py-1 text-sm disabled:bg-gray-50 disabled:text-gray-500";

function numToInput(v: number): string | number {
  return v === 0 ? "" : v;
}

/** 比值卡数组 storage 真键 = 表内首个非 formula computed 列 field（终审 I-1）：
 * 真实种子比值卡（rebar-mech-yield-ratio/super-ratio）表列 field（strengths/
 * superRatios）≠ 顶层 computed 项 field（mean）——格回填/auto-emit/emit 消费全按
 * 列 field 取，顶层项 field 是灰盒 mean 键。无形状卡返回 ""（调用方兜底）。 */
function ratioArrayKeyOf(schema: FormSchema): string {
  for (const f of schema.fields) {
    if (!Array.isArray(f.columns)) continue;
    for (const col of f.columns) {
      if (col.mode === "computed" && (col.variant ?? col.algorithm) !== "formula") {
        return col.field;
      }
    }
  }
  return "";
}

/** 结构化表格列袋提升（2026-11-11 未评定修复）：机械表格卡（rebar-mech-*）数据按
 * 列袋存 values["strengthTable"]={loads:[...],diameters:[...]}，而算法域读顶层键
 * （ctx.values["loads"]）。派发 schema.computed 前提升为顶层视图——只影响派发
 * 入参，持久化形状不变（emitWith 落库仍从原 values 出发，算法产物另行合并）。 */
function hoistTableBags(
  values: Record<string, unknown>,
  fields: SchemaField[],
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...values };
  for (const f of fields) {
    if (f.type !== "table" || !Array.isArray(f.columns)) continue;
    const bag = out[f.field];
    if (typeof bag !== "object" || bag === null || Array.isArray(bag)) continue;
    for (const [k, arr] of Object.entries(bag as Record<string, unknown>)) {
      if (Array.isArray(arr)) out[k] = arr;
    }
  }
  return out;
}

// —— 通用采集卡（无 schema 回退；DefaultParamCard 的契约正确版） ——

function GenericParamCard({
  parameter: p,
  record: rec,
  techReqs,
  onChange,
  readOnly = false,
}: ParamModelProps) {
  const { t, locale } = useI18n();
  // 检测依据下拉已除（2026-11-11 用户裁定）——依据选择留在接样单/详情面，
  // 记录侧 standardCode 不再由采集卡设置（schema 卡此前也不设置，口径一致）。
  const reqOptions = techReqs.filter((r) => r.inspectionParameterCode === p.code);
  const inputVal = rec?.result ?? "";
  const reqVal = rec?.requirement ?? "";
  const passLabel = () => {
    if (!rec) return <span className="text-gray-400">{t("dynamicForm.notEntered")}</span>;
    if (rec.verdict === "合格" || rec.verdict === "符合")
      return <span className="text-green-600">{dictVerdict(rec.verdict, locale)}</span>;
    if (rec.verdict === "不合格" || rec.verdict === "不符合")
      return <span className="text-red-600">{dictVerdict(rec.verdict, locale)}</span>;
    return <span className="text-gray-400">{t("dynamicForm.unrated")}</span>;
  };
  return (
    <div className="border rounded p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          {p.name}
          {p.unit ? `（${p.unit}）` : ""}
        </span>
        <span className="text-xs">{passLabel()}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <div>
          {/* 技术要求标签带单位和冒号（2026-11-18 用户裁定③④：「技术要求 (MPa)：」；
              无单位参数退「技术要求：」。表格内既有「标准要求」列头不在此列） */}
          <label className="block text-gray-500 mb-0.5">
            {t("dynamicForm.techReqLabel", {
              unit: p.unit ? ` (${p.unit})` : "",
            })}
          </label>
          <select
            aria-label={t("dynamicForm.techReqAria")}
            value={reqVal}
            onChange={(e) => onChange({ requirement: e.target.value })}
            disabled={readOnly}
            className={`w-full ${selCls}`}
          >
            <option value="">{reqVal || "—"}</option>
            {reqOptions.map((r) => (
              <option key={r.id} value={requirementLabel(r)}>
                {/* 显示拼维度注记（批57/账 57①）；value 仍存纯限值文本 */}
                {requirementOptionLabel(r)}
              </option>
            ))}
          </select>
        </div>
        <div>
          {/* 检测结果与技术要求同单位口径（2026-11-20 收敛批人裁） */}
          <label className="block text-gray-500 mb-0.5">
            {t("dynamicForm.resultLabel", {
              unit: p.unit ? ` (${p.unit})` : "",
            })}
          </label>
          <input
            value={inputVal}
            onChange={(e) => onChange({ result: e.target.value })}
            placeholder={t("dynamicForm.resultPlaceholder")}
            readOnly={readOnly}
            className={txtCls}
          />
        </div>
        {/* 单项评定手选已全线退役（2026-11-11 用户裁定「都不要」）——通用卡同样
            不出手选，评定保持算法域/既有落库值。 */}
      </div>
    </div>
  );
}

// —— schema 表单体 ——

interface SchemaFormProps extends ParamModelProps {
  schema: FormSchema;
}

function SchemaForm({
  parameter: p,
  record,
  sampleId,
  sampleSpecification,
  standards: _standards,
  stdParams: _stdParams,
  techReqs,
  schema,
  crossRecord,
  formulaInput,
  evaluateTarget,
  onChange,
  readOnly = false,
}: SchemaFormProps) {
  const { t } = useI18n();
  void _standards;
  void _stdParams;
  const init = useMemo(
    () => initValuesFromSchema(schema, record?.ext, record?.result),
    [schema, record?.ext, record?.result],
  );
  const [values, setValues] = useState<Record<string, unknown>>(init);
  // 同 commit emit 陈旧闭包修复（批3 根因 2）：evaluate 响应同 commit 里 R3
  // effect 先写格（setValues 排队），后行的 auto-emit effect（attrReq/autoKey/
  // formulaAutoKey）若读 values 闭包拿到的是刷新前值——存档 totalTable.total
  // 恒 [0] 即此形状（DB TR-mwvzm6at）。ref 由 R3/reset effect 先行同步，emit
  // 统一读 ref；渲染体同步保证用户击键路径（updateValue→commit→渲染）亦新鲜。
  const valuesRef = useRef(values);
  valuesRef.current = values;

  // 样品切换 / 落库回写 → 重置本地值（防跨样品串台）；keystroke 不重置。
  const resetKey = `${sampleId}|${JSON.stringify(record?.ext)}|${JSON.stringify(record?.result)}`;
  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (lastReset.current === resetKey) return;
    lastReset.current = resetKey;
    valuesRef.current = init; // 同 commit 的 R3 effect 读 ref 拿到重置后值（防跨样品串台）
    setValues(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅 resetKey 变化时重置
  }, [resetKey]);

  // 技术要求候选按当前参数过滤（通用卡同款口径；此前未过滤会把屈服 ≥400 喂给
  // 伸长率卡造成错误自动判定——2026-11-11 随「单项评定全线退役」一并修正）
  const reqOptions = useMemo(
    () =>
      techReqs.filter(
        (r) =>
          r.verificationStatus === "verified" && r.inspectionParameterCode === p.code,
      ),
    [techReqs, p.code],
  );
  // 候选集跨多标准 → option 文本拼标准号（2026-11-23）：氯离子同限值行
  // 有 3 个标准给出，不带标准号不可辨；单标准卡零视觉变化。
  const reqMultiStd = useMemo(
    () => new Set(reqOptions.map((r) => r.judgmentStandardCode)).size > 1,
    [reqOptions],
  );
  // 列头单位注入（2026-11-20 人裁收敛批「单位由参数传入」）：tech-req 行 unit
  // 优先（标准真源），参数字典 unit 兜底（覆盖零限值行参数如比表面积）。
  // 仅「技术要求/检测结果」两列注入——专用卡既有单位后缀（初凝 (min) 等）零变化。
  const reqUnit = useMemo(
    () =>
      reqOptions.map((r) => r.unit).find((u) => typeof u === "string" && u) ??
      p.unit ??
      "",
    [reqOptions, p.unit],
  );
  const colHeaderLabel = (label: string) =>
    (label === "技术要求" || label === "检测结果") && reqUnit
      ? `${label} (${reqUnit})`
      : label;
  const dataTechReqId =
    typeof record?.ext?.["techReqId"] === "string"
      ? (record.ext["techReqId"] as string)
      : "";
  // 2026-11-24 evaluate 查找式改形（spec 裁定 3）：卡内 techReq 下拉退役——判定
  // 全服务端（param+std 选行 + sample 属性过滤）。此行仅剩**落库 attribution 镜像**
  // 用途：存档 techReqId（ext）优先回载，无存档时 reqOptions（DataEntryPage 已
  // 按样品过滤、仅 verified）sortOrder 升序首行兜底——镜像 rules I02 选取口径。
  const attrReq: InspectionTechnicalRequirement | undefined =
    reqOptions.find((r) => r.id === dataTechReqId) ??
    [...reqOptions].sort((a, b) => a.sortOrder - b.sortOrder)[0];

  // 跨记录联立的 computed-only 表格（强屈比/超强比，2026-11-10 人裁）：crossRecord
  // 到位即预填计算列——这些表没有 input 列，onChange 路径永远不会触发，
  // 不预填就永远显示 0.00。只回填 0 值格，不覆盖已有/存档值。
  // R3 服务驱动列集合（formula + 比值三键，variant ?? algorithm 口径）——声明在
  // 机械预填 effect 之前（该 effect 跳过服务列，exhaustive-deps 要求列入）。
  // formulaInput 缺位（无 calc 行）不驱动——回退本地算法，数据面降级可见（禁静默）。
  const isServerDriven = useCallback(
    (c: { algorithm?: string; variant?: string }) =>
      formulaInput !== undefined &&
      ["formula", "auto_calc_ratio", "yield_ratio", "super_ratio"].includes(
        c.variant ?? c.algorithm ?? "",
      ),
    [formulaInput],
  );
  useEffect(() => {
    if (!crossRecord) return;
    setValues((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const f of schema.fields) {
        if (f.type !== "table" || !Array.isArray(f.columns)) continue;
        if (
          !f.columns.some(
            (c) =>
              c.mode === "computed" &&
              ["yield_ratio", "auto_calc_ratio", "super_ratio"].includes(
                c.algorithm ?? "",
              ),
          )
        )
          continue;
        const rows = f.rows ?? 2;
        const cur =
          typeof prev[f.field] === "object" && prev[f.field] !== null
            ? ({ ...(prev[f.field] as Record<string, number[]>) } as Record<
                string,
                number[]
              >)
            : ({} as Record<string, number[]>);
        for (const c of f.columns.filter((x) => x.mode === "computed")) {
          if (isServerDriven(c)) continue; // R3：服务驱动列由响应回填
          const arr = Array.isArray(cur[c.field])
            ? [...cur[c.field]!]
            : Array<number>(rows).fill(0);
          for (let ri = 0; ri < rows; ri++) {
            if (arr[ri] !== 0) continue;
            const rowVals: Record<string, unknown> = {};
            for (const ic of f.columns) {
              if (ic.mode === "input" || ic.mode === "readonly")
                rowVals[ic.field] = [cur[ic.field]?.[ri] ?? 0];
            }
            const out = runAlgorithm(
              {
                field: c.field,
                algorithm: c.algorithm ?? "manual",
                variant: (c as { variant?: string }).variant,
                from: [],
                label: c.label,
              },
              {
                values: rowVals,
                params: {},
                techReq: undefined,
                techReqId: "",
                techReqLabel: "",
                crossRecord,
                formulaInput,
              },
            );
            const rv = out.data[c.field];
            const v = Array.isArray(rv) ? rv[ri] : rv;
            if (typeof v === "number" && Number.isFinite(v) && v > 0) {
              arr[ri] = v;
              changed = true;
            }
          }
          cur[c.field] = arr;
        }
        next[f.field] = cur;
      }
      return changed ? next : prev;
    });
  }, [crossRecord, formulaInput, schema, isServerDriven]);

  // 批F3 双源合并（击键面）：卡输入列取本地 values（消「onChange 回传 ext 再触发
  // 页面重算」的一拍滞后），页面 crossValues（跨参数记录兜底）保持原位。
  const liveFormulaInput = useMemo(() => {
    if (!formulaInput) return formulaInput;
    return {
      ...formulaInput,
      crossValues: mergeFormulaCrossValues({
        formula: formulaInput.formula,
        cardConfig: schema,
        liveValues: values,
        fallback: formulaInput.crossValues,
      }),
    };
  }, [formulaInput, schema, values]);

  // R3 服务端求值（2026-11-23 人裁）→ 2026-11-24 查找式改形（spec 裁定 1/2/3）
  // → 2026-11-25 人裁双标准解耦：请求 = {parameterCode, judgmentStandardCode,
  // testingStandardCode?, contexts, sample?}——formula 只用于 contexts 组装不进体；
  // 判定参照/守卫旗标全服务端按行读。judgmentStandardCode 空 ⇒ 不发请求
  // （无判据⇒无判定）；testingStandardCode 可空（空 ⇒ 键省略，服务端按参数
  // 兜底选行）；formulaInput 缺位回退本地算法（数据面降级）。
  // manual 直录卡（2026-11-25 人裁 A 批）：formulaInput.formula==="" 即直录信号
  // （DataEntryPage.formulaInputFor 对 manual calc 行发空公式 FormulaInput）。
  const isDirectCard = formulaInput !== undefined && formulaInput.formula === "";
  // 直录输入值：遍历 table field——恰 1 个 input 列时取 column-bag 该列 [0]；
  // 跨 field 出现第二个 input 列 → undefined（多输入直录卡聚合面挂账另批，
  // 安全退化不发请求）。0 = 未录入（袋初值 fill(0) 同约定，hasAuto/numAt 同口径）。
  const directInputValue = useMemo<number | undefined>(() => {
    if (!isDirectCard) return undefined;
    let found: number | undefined;
    let inputColCount = 0;
    for (const f of schema.fields) {
      if (f.type !== "table" || !Array.isArray(f.columns)) continue;
      const inputCols = f.columns.filter(
        (c) => typeof c === "object" && c !== null && c.mode === "input",
      );
      if (inputCols.length !== 1) continue;
      inputColCount += 1;
      const bag = values[f.field];
      const cell =
        bag && typeof bag === "object"
          ? (bag as Record<string, unknown>)[inputCols[0]!.field]
          : undefined;
      const v = Array.isArray(cell) ? cell[0] : undefined;
      if (typeof v === "number" && Number.isFinite(v) && v !== 0) found = v;
    }
    return inputColCount === 1 ? found : undefined;
  }, [isDirectCard, schema, values]);
  const evalInput = useMemo(() => {
    if (!formulaInput) return undefined;
    // 直录卡未录入（0=袋初值）不发请求——不空烧 POST（红测试 3 实证缺口）
    if (isDirectCard && directInputValue === undefined) return undefined;
    const judgmentStandardCode = evaluateTarget?.judgmentStandardCode;
    if (!judgmentStandardCode) return undefined;
    return {
      parameterCode: p.code,
      judgmentStandardCode,
      testingStandardCode: evaluateTarget?.testingStandardCode,
      formula: formulaInput.formula,
      directValue: isDirectCard ? directInputValue : undefined,
      cardConfig: schema,
      crossValues: liveFormulaInput?.crossValues ?? formulaInput.crossValues,
      crossRecord,
      sample: evaluateTarget?.sample,
    };
  }, [
    formulaInput,
    liveFormulaInput,
    schema,
    crossRecord,
    p.code,
    evaluateTarget,
    isDirectCard,
    directInputValue,
  ]);
  const calcResult = useCalcEvaluate(evalInput);

  // rules 响应 → AlgorithmOutput 映射：formula 列 data.total（合成格消费面不变）；
  // 比值列 data[c.field]=strengths（逐行回显）+ mean/jz（模板两口径，存储形状与
  // 本地算法产物对齐）。errors/不可达 → "—" + 警示（禁兜 0，缺失语义可诊断）。
  const serverOutput = useCallback(
    (c: SchemaComputed): AlgorithmOutput => {
      const isFormulaCol = (c.variant ?? c.algorithm) === "formula";
      if (!calcResult.data) {
        return {
          data: {},
          display: "—",
          ...(calcResult.error ? { warning: calcResult.error } : {}),
        };
      }
      const { strengths, mean, errors, verdict } = calcResult.data;
      if (errors.length > 0 || mean === null) {
        const msg = errors[0]?.message ?? t("dynamicForm.evalFailed");
        const warning =
          errors[0]?.code === "CONTEXT_KEY_MISSING"
            ? t("dynamicForm.pendingDeps", { msg })
            : msg;
        return { data: {}, display: "—", warning };
      }
      const verdictOut = verdict === "合格" || verdict === "不合格" ? verdict : undefined;
      if (isFormulaCol) {
        return {
          data: { total: mean },
          display: String(mean),
          ...(verdictOut ? { verdict: verdictOut } : {}),
        };
      }
      // 终审 I-1：比值数组键 = 表内 computed 列 field（storage 真键——格回填/
      // auto-emit/emit 消费全按列 field 取；本地算法旧形状同键 strengths/
      // superRatios）。c.field 是灰盒 mean 键不是数组键——按 c.field 键 strengths
      // 再被 mean spread 覆盖，data["strengths"] 恒 undefined → auto-emit 永不发、
      // 计算值不落库（真实种子 rebar-mech-yield-ratio/super-ratio 均此形状）。
      // 终审 I-2：techReqId/techReqLabel/needsTechReq 随本地算法旧形状带上——
      // 回载 selection（dataTechReqId）与 requirement 落库两处消费，缺=新存档
      // 回载回退 reqOptions[0] + requirement 文本缺失。
      const ratioArrayKey = ratioArrayKeyOf(schema) || c.field;
      return {
        data: {
          [ratioArrayKey]: strengths.map((v) => (typeof v === "number" ? v : 0)),
          ...(mean !== null ? { mean, jz: mean } : {}),
          techReqId: attrReq?.id ?? "",
          techReqLabel: attrReq ? requirementLabel(attrReq) : "",
        },
        display: String(mean),
        ...(verdictOut ? { verdict: verdictOut } : {}),
        needsTechReq: true,
      };
    },
    [calcResult, schema, attrReq, t],
  );

  // R3 服务端求值回填（挂账 58 预填语义升级；2026-11-24 用户裁定修订）：成功响应
  // 到位即全量刷新 formula/比值格——computed 只读列无用户数据可保护，「存档非零格
  // 不覆盖」（原人裁 ③）对服务驱动列退役（滞留旧值=「检测结果没有反应」缺陷）；
  // 求值中不动格；失败 → 服务本会话写过的格归零 + warning（禁兜 0 语义：失败面
  // 可诊断，存档值不经本 effect 触碰）。
  const serverOwnedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!formulaInput) return;
    // 批3：从 valuesRef.current 出发（非 setValues 函数式）——同 commit 后续
    // auto-emit effect 要读刷新后值（valuesRef 先行同步），函数式 updater 拿不到。
    const prev = valuesRef.current;
    let changed = false;
    const next = { ...prev };
    for (const f of schema.fields) {
      if (f.type !== "table" || !Array.isArray(f.columns)) continue;
      const rows = f.rows ?? 1;
      const cur =
        typeof prev[f.field] === "object" && prev[f.field] !== null
          ? ({ ...(prev[f.field] as Record<string, number[]>) } as Record<
              string,
              number[]
            >)
          : ({} as Record<string, number[]>);
      for (const c of f.columns.filter((x) => x.mode === "computed")) {
        if (!isServerDriven(c)) continue;
        const owned = serverOwnedRef.current.has(`${f.field}|${c.field}`);
        const arr = Array.isArray(cur[c.field])
          ? [...cur[c.field]!]
          : Array<number>(rows).fill(0);
        const isFormulaCol = (c.variant ?? c.algorithm) === "formula";
        const failed =
          calcResult.error != null ||
          (calcResult.data != null &&
            (calcResult.data.errors.length > 0 || calcResult.data.mean === null));
        // undefined=求值中不动格；null=失败（服务本会话写过的格归零，存档值不触碰）；
        // 数组=成功回填源（全量刷新，见上方裁定注记）
        const list = calcResult.error
          ? null
          : calcResult.data
            ? failed
              ? null
              : isFormulaCol
                ? [calcResult.data.mean]
                : calcResult.data.strengths
            : undefined;
        if (list === undefined) {
          cur[c.field] = arr;
          continue;
        }
        for (let i = 0; i < rows; i++) {
          const v =
            list === null || typeof list[i] !== "number" ? 0 : (list[i] as number);
          if (list !== null) {
            // 成功面：全量刷新（存档旧值一并覆盖）
            if (arr[i] !== v) {
              arr[i] = v;
              changed = true;
            }
          } else if (owned && arr[i] !== v) {
            arr[i] = v;
            changed = true;
          }
        }
        if (list !== null) {
          serverOwnedRef.current.add(`${f.field}|${c.field}`);
        }
        cur[c.field] = arr;
      }
      next[f.field] = cur;
    }
    if (changed) {
      valuesRef.current = next; // 同 commit 的 auto-emit effect 由此拿到刷新后值
      setValues(next);
    }
  }, [calcResult.data, calcResult.error, schema, formulaInput, isServerDriven]);

  // 算法派发（渲染层唯一计算入口；R3：服务驱动列走 rules 响应映射）
  const outputs = useMemo(
    () =>
      schema.computed.map((c) =>
        isServerDriven(c)
          ? serverOutput(c)
          : runAlgorithm(c, {
              values: hoistTableBags(values, schema.fields),
              params: schema.params,
              techReq: attrReq,
              techReqId: attrReq?.id ?? "",
              techReqLabel: attrReq ? requirementLabel(attrReq) : "",
              crossRecord,
              formulaInput: liveFormulaInput,
            } satisfies AlgorithmContext),
      ),
    [
      schema,
      values,
      attrReq,
      crossRecord,
      liveFormulaInput,
      isServerDriven,
      serverOutput,
    ],
  );

  // 直录卡 verdict（A 批）：直录卡无 computed 列（outputs 空）→ 徽章直取响应
  // verdict；非合格/不合格响应（含空 verdict）→ undefined = 未评定。
  const directVerdict =
    isDirectCard && calcResult.data
      ? calcResult.data.verdict === "合格" || calcResult.data.verdict === "不合格"
        ? calcResult.data.verdict
        : undefined
      : undefined;
  const autoVerdict =
    outputs.find((o) => o.verdict === "合格" || o.verdict === "不合格")?.verdict ??
    directVerdict;
  const needsTechReq = outputs.some((o) => o.needsTechReq);
  const lockInputs = outputs.some((o) => o.lockInputs);
  const warning = outputs.find((o) => o.warning)?.warning;
  // 卡内已有逐行「标准要求」列（req_select）→ 底部技术要求下拉不重复渲染
  const hasReqSelectColumn = schema.fields.some(
    (f) =>
      Array.isArray(f.columns) &&
      f.columns.some(
        (c) => typeof c === "object" && c !== null && c.mode === "req_select",
      ),
  );

  const emitWith = useCallback(
    (nextValues: Record<string, unknown>, extra?: Partial<TestRecord>) => {
      if (readOnly) return;
      // 与 emit 相同的合并逻辑，但基于 nextValues 计算（keystroke 同步，不用 stale closure）
      const nextFormulaInput = formulaInput
        ? {
            ...formulaInput,
            crossValues: mergeFormulaCrossValues({
              formula: formulaInput.formula,
              cardConfig: schema,
              liveValues: nextValues,
              fallback: formulaInput.crossValues,
            }),
          }
        : formulaInput;
      const nextOutputs = schema.computed.map((c) =>
        isServerDriven(c)
          ? serverOutput(c)
          : runAlgorithm(c, {
              values: hoistTableBags(nextValues, schema.fields),
              params: schema.params,
              techReq: attrReq,
              techReqId: attrReq?.id ?? "",
              techReqLabel: attrReq ? requirementLabel(attrReq) : "",
              crossRecord,
              formulaInput: nextFormulaInput,
            } satisfies AlgorithmContext),
      );
      const nextData: Record<string, unknown> = { ...nextValues };
      for (const o of nextOutputs) Object.assign(nextData, o.data);
      const v = nextOutputs.find(
        (o) => o.verdict === "合格" || o.verdict === "不合格",
      )?.verdict;
      const needReq = nextOutputs.some((o) => o.needsTechReq);
      onChange({
        ext: nextData,
        result: JSON.stringify(nextData),
        ...(v ? { verdict: v } : {}),
        ...(needReq && attrReq ? { requirement: requirementLabel(attrReq) } : {}),
        ...extra,
      });
    },
    [
      schema,
      attrReq,
      crossRecord,
      formulaInput,
      readOnly,
      onChange,
      isServerDriven,
      serverOutput,
    ],
  );

  const updateValue = (field: string, v: unknown) => {
    if (readOnly) return;
    const next = { ...values, [field]: v };
    setValues(next);
    emitWith(next);
  };

  // attribution 镜像行就绪（存档回载/首行兜底命中）→ 立即重算并落 dirty
  const attrReqKeyId = attrReq?.id ?? "";
  const lastReqId = useRef(attrReqKeyId);
  useEffect(() => {
    if (lastReqId.current === attrReqKeyId) return;
    lastReqId.current = attrReqKeyId;
    if (!attrReqKeyId) return;
    emitWith(valuesRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅镜像行变化时同步一次
  }, [attrReqKeyId]);

  const updateSeries = (field: string, i: number, v: number | string) => {
    if (readOnly) return;
    const arr = Array.isArray(values[field]) ? [...(values[field] as unknown[])] : [];
    arr[i] = v;
    updateValue(field, arr);
  };

  const updateTableRow = (field: string, ri: number, next: TableRowState) => {
    if (readOnly) return;
    const rows = Array.isArray(values[field])
      ? [...(values[field] as TableRowState[])]
      : [];
    rows[ri] = next;
    updateValue(field, rows);
  };

  // 联立自动（比值卡）：跨记录数据就绪/变化时同步一次落 dirty（序列化 dep 防重复触发）。
  // 终审 I-1 补口：isRatio 按 variant ?? algorithm 三键判定——真实种子卡
  // rebar-mech-yield-ratio 是 algorithm="yield_ratio" 无 variant（旧判定只认
  // variant==="yield_ratio" || algorithm==="auto_calc_ratio"，真卡恒 false，
  // auto-emit 从未触发）；super-ratio（variant super_ratio）同批入列。
  const firstComputed = schema.computed[0];
  const ratioVariant = firstComputed?.variant ?? firstComputed?.algorithm;
  const isRatio =
    ratioVariant === "yield_ratio" ||
    ratioVariant === "super_ratio" ||
    ratioVariant === "auto_calc_ratio";
  // 数组键 = 表内 computed 列 field（ratioArrayKeyOf）——super-ratio 列是
  // superRatios，旧硬编码 "strengths" 对它永 miss（本地算法时代同 miss，
  // 本次一并收口）。
  const ratioArrKey = ratioArrayKeyOf(schema);
  const autoKey = isRatio ? JSON.stringify(outputs[0]?.data[ratioArrKey] ?? []) : "";
  const lastAuto = useRef("");
  useEffect(() => {
    if (readOnly || !isRatio) return;
    const strengths = outputs[0]?.data[ratioArrKey];
    const hasAuto =
      Array.isArray(strengths) && strengths.some((v) => typeof v === "number" && v > 0);
    if (!hasAuto) return;
    if (lastAuto.current === autoKey) return;
    lastAuto.current = autoKey;
    emitWith(valuesRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅联立结果变化时同步一次
  }, [autoKey, isRatio, readOnly]);

  // formula 合成卡（挂账 58）：求值产物/技术要求变化时同步一次落 dirty——
  // verdict/result 随依赖参数录入联动（合成格只读，人裁 ③）。
  const isFormulaCard = schema.computed[0]?.algorithm === "formula";
  const formulaAutoKey = isFormulaCard
    ? JSON.stringify([outputs[0]?.data["total"], attrReqKeyId])
    : "";
  const lastFormulaAuto = useRef("");
  useEffect(() => {
    if (readOnly || !isFormulaCard) return;
    const v = outputs[0]?.data["total"];
    if (typeof v !== "number" || !Number.isFinite(v)) return;
    if (lastFormulaAuto.current === formulaAutoKey) return;
    lastFormulaAuto.current = formulaAutoKey;
    emitWith(valuesRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅合成结果/技术要求变化时同步一次
  }, [formulaAutoKey, isFormulaCard, readOnly]);

  // 直录卡 auto-emit（A 批）：响应 verdict 到位即落 dirty——extra spread 最后
  // 覆盖（verdict/requirement 直写，emitWith 的 outputs 合并对直录卡恒空）。
  const directAutoKey = isDirectCard
    ? JSON.stringify([calcResult.data?.verdict ?? "", attrReqKeyId])
    : "";
  const lastDirectAuto = useRef("");
  useEffect(() => {
    if (readOnly || !isDirectCard) return;
    const v = calcResult.data?.verdict;
    if (v !== "合格" && v !== "不合格") return;
    if (lastDirectAuto.current === directAutoKey) return;
    lastDirectAuto.current = directAutoKey;
    emitWith(valuesRef.current, {
      verdict: v,
      ...(attrReq ? { requirement: requirementLabel(attrReq) } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅响应 verdict 变化时同步一次
  }, [directAutoKey, isDirectCard, readOnly]);

  // 2026-11-24 查找式判定语义（spec 裁定 3）：判定面全服务端——参照派生卡
  // （formula / needsTechReq）徽章只映射响应 verdict，空 = 不评定 = 「——」，
  // 存档旧 verdict 不回显（服务端空集/无依据接棒「未选⇒不评定」语义）；
  // 观察直映型（welding_bend/rebar_bend，标准原文语义）不受门约束，存档回显保持旧样。
  const referenceBased = isFormulaCard || needsTechReq;
  const verdictShown = referenceBased
    ? (autoVerdict ?? "")
    : (autoVerdict ?? record?.verdict ?? "");
  const verdictClass =
    verdictShown === "合格"
      ? "text-green-600"
      : verdictShown === "不合格"
        ? "text-red-600"
        : "text-gray-400";

  const renderField = (f: SchemaField) => {
    const raw = values[f.field];
    switch (f.type) {
      case "number_series": {
        const n = f.count ?? 2;
        const arr = numSeriesOf(raw, n);
        return (
          <div key={f.field} className="text-xs">
            <div className="text-gray-500 mb-1">{f.label}</div>
            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: n }, (_, i) => (
                <input
                  key={i}
                  type="number"
                  step="0.01"
                  placeholder={f.label}
                  aria-label={t("dynamicForm.specimenAria", {
                    index: i + 1,
                    label: f.label,
                  })}
                  value={numToInput(arr[i] ?? 0)}
                  onChange={(e) =>
                    updateSeries(
                      f.field,
                      i,
                      e.target.value === "" ? 0 : Number(e.target.value),
                    )
                  }
                  readOnly={readOnly || lockInputs}
                  className={numCls}
                />
              ))}
            </div>
          </div>
        );
      }
      case "number": {
        return (
          <div key={f.field} className="text-xs">
            <label className="block text-gray-500 mb-0.5">{f.label}</label>
            <input
              type="number"
              step="0.001"
              aria-label={f.label}
              value={numToInput(typeof raw === "number" ? raw : 0)}
              onChange={(e) =>
                updateValue(f.field, e.target.value === "" ? 0 : Number(e.target.value))
              }
              readOnly={readOnly}
              className={numCls}
            />
          </div>
        );
      }
      case "input_series": {
        const n = f.count ?? 2;
        const arr = strSeriesOf(raw, n);
        return (
          <div key={f.field} className="text-xs">
            <div className="text-gray-500 mb-1">{f.label}</div>
            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: n }, (_, i) => (
                <input
                  key={i}
                  type="text"
                  placeholder={f.label}
                  aria-label={t("dynamicForm.specimenAria", {
                    index: i + 1,
                    label: f.label,
                  })}
                  value={arr[i] ?? ""}
                  onChange={(e) => updateSeries(f.field, i, e.target.value)}
                  readOnly={readOnly}
                  className={numCls}
                />
              ))}
            </div>
          </div>
        );
      }
      case "select_series": {
        const n = f.count ?? 2;
        const arr = strSeriesOf(raw, n);
        const opts = f.options ?? [];
        return (
          <div key={f.field} className="text-xs">
            <div className="text-gray-500 mb-1">{f.label}</div>
            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: n }, (_, i) => (
                <select
                  key={i}
                  aria-label={t("dynamicForm.specimenAria", {
                    index: i + 1,
                    label: f.label,
                  })}
                  value={arr[i] ?? opts[0] ?? ""}
                  onChange={(e) => updateSeries(f.field, i, e.target.value)}
                  disabled={readOnly}
                  className={selCls}
                >
                  {opts.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ))}
            </div>
          </div>
        );
      }
      case "select": {
        const opts = f.options ?? [];
        return (
          <div key={f.field} className="text-xs">
            <label className="block text-gray-500 mb-0.5">{f.label}</label>
            <select
              aria-label={f.label}
              value={typeof raw === "string" ? raw : ""}
              onChange={(e) => updateValue(f.field, e.target.value)}
              disabled={readOnly}
              className={selCls}
            >
              <option value="">—</option>
              {opts.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        );
      }
      case "textarea": {
        return (
          <div key={f.field} className="text-xs">
            <label className="block text-gray-500 mb-0.5">{f.label}</label>
            <textarea
              aria-label={f.label}
              rows={2}
              value={typeof raw === "string" ? raw : ""}
              onChange={(e) => updateValue(f.field, e.target.value)}
              readOnly={readOnly}
              className={txtCls}
            />
          </div>
        );
      }
      case "input": {
        return (
          <div key={f.field} className="text-xs">
            <label className="block text-gray-500 mb-0.5">{f.label}</label>
            <input
              type="text"
              aria-label={f.label}
              value={typeof raw === "string" ? raw : ""}
              onChange={(e) => updateValue(f.field, e.target.value)}
              readOnly={readOnly}
              className={txtCls}
            />
          </div>
        );
      }
      case "table": {
        // 结构化列形态（SchemaTableColumn[]）：手输列 + 逐行计算列 + 静态列
        // + select 列（string，2026-11-11 弯曲卡）+ 越限红显
        if (Array.isArray(f.columns)) {
          const sCols = f.columns;
          const rows = f.rows ?? 2;
          const bag = (
            typeof values[f.field] === "object" && values[f.field] !== null
              ? { ...(values[f.field] as Record<string, (number | string)[]>) }
              : {}
          ) as Record<string, (number | string)[]>;
          // readonly 列预填（2026-11-10 人裁）：source "sample.specification" →
          // 从样品规格原文解析数值（Φ8 / φ8 / 8 / HRB400E Φ8 等写法），逐行同值。
          const specNum = parseSpecNumber(sampleSpecification);
          for (const c of sCols) {
            if (c.mode === "static") continue;
            const arr = Array.isArray(bag[c.field]) ? [...bag[c.field]!] : [];
            while (arr.length < rows) {
              // 列级 defaultValue 优先（2026-11-18 表格化批：焊接弯曲卡
              // 角度90/合格 新记录预填语义与 series 字段 defaultValue 对齐；
              // 数值 0=未填约定，defaultValue=0 视同无默认）
              const hasDefault =
                c.defaultValue !== undefined &&
                !(typeof c.defaultValue === "number" && c.defaultValue === 0);
              arr.push(
                hasDefault
                  ? c.defaultValue!
                  : c.mode === "select" || c.mode === "input_text"
                    ? ""
                    : c.mode === "readonly" && c.source === "sample.specification"
                      ? specNum
                      : 0,
              );
            }
            // initValuesFromSchema 对所有列先零填充到 rows，上面的 while 分支对新纪录
            // 永不触发——readonly 规格列存档值 0 时以样品规格覆盖，否则预填是死的
            // （2026-11-10 dom 测试抓出）。
            if (c.mode === "readonly" && c.source === "sample.specification") {
              for (let i = 0; i < arr.length; i++) {
                if (arr[i] === 0 && specNum > 0) arr[i] = specNum;
              }
            }
            bag[c.field] = arr;
          }
          const hl = f.highlight;
          // 越限红显阈值：取 attribution 镜像行（存档优先/首行兜底），缺省回配置静态 rule。
          const dynRule: SchemaTableHighlight["rule"] | null = (() => {
            if (!attrReq) return null;
            if (attrReq.comparison === "≥" && attrReq.minValue != null)
              return { op: "lt", value: attrReq.minValue };
            if (attrReq.comparison === "≤" && attrReq.maxValue != null)
              return { op: "gt", value: attrReq.maxValue };
            return null;
          })();
          const hlFail = (colField: string, v: number): boolean => {
            const rule = dynRule ?? hl?.rule;
            const column = hl?.column ?? sCols.find((c) => c.mode === "computed")?.field;
            if (!rule || column !== colField || !(v > 0)) return false;
            switch (rule.op) {
              case "lt":
                return v < rule.value;
              case "gt":
                return v > rule.value;
              case "lte":
                return v <= rule.value;
              case "gte":
                return v >= rule.value;
              case "eq":
                return v === rule.value;
              default:
                return false;
            }
          };
          const setStructuredCell = (colField: string, ri: number, v: number) => {
            const nextBag: Record<string, (number | string)[]> = {
              ...bag,
              [colField]: (bag[colField] ?? Array(rows).fill(0)).map((x, i) =>
                i === ri ? v : x,
              ),
            };
            // computed 列逐行重算：把该行各 input/readonly 列值喂给算法注册表（单元素序列）
            for (const cc of sCols) {
              if (cc.mode !== "computed") continue;
              if (isServerDriven(cc)) continue; // R3：服务驱动列由响应回填
              const rowVals: Record<string, unknown> = {};
              for (const ic of sCols) {
                if (ic.mode === "input" || ic.mode === "readonly")
                  rowVals[ic.field] = [nextBag[ic.field]?.[ri] ?? 0];
              }
              // formula 列：用在飞 nextBag 合并 crossValues（镜像 emitWith/outputs 的
              // live 合并形状）——原始 prop 是页面级闭包旧值，改采集值后格滞旧
              // （终审 BLOCK 修，2026-11-22）。机械算法不吃 formulaInput，不受影响。
              const cellFormulaInput =
                cc.algorithm === "formula" && formulaInput
                  ? {
                      ...formulaInput,
                      crossValues: mergeFormulaCrossValues({
                        formula: formulaInput.formula,
                        cardConfig: schema,
                        liveValues: nextBag,
                        fallback: formulaInput.crossValues,
                      }),
                    }
                  : formulaInput;
              const out = runAlgorithm(
                {
                  field: cc.field,
                  algorithm: cc.algorithm ?? "manual",
                  variant: cc.variant,
                  from: sCols
                    .filter((c) => c.mode === "input" || c.mode === "readonly")
                    .map((c) => c.field),
                  label: cc.label,
                },
                {
                  values: rowVals,
                  params: schema.params,
                  techReq: attrReq,
                  techReqId: attrReq?.id ?? "",
                  techReqLabel: attrReq ? requirementLabel(attrReq) : "",
                  crossRecord,
                  formulaInput: cellFormulaInput,
                },
              );
              const rv = out.data[cc.field];
              const arr = Array.isArray(nextBag[cc.field])
                ? [...nextBag[cc.field]!]
                : Array<number>(rows).fill(0);
              // 逐行调用返回单元素序列（rv[0]）或标量；不能用 rv[ri]——
              // ri>0 时单元素数组越界（2026-11-10 修复：第 2 根起强度恒 "-"）。
              arr[ri] = Array.isArray(rv)
                ? typeof rv[0] === "number"
                  ? rv[0]
                  : 0
                : typeof rv === "number"
                  ? rv
                  : 0;
              nextBag[cc.field] = arr;
            }
            updateValue(f.field, nextBag);
          };
          // select 列（string）：改选不触发列内重算——评定走顶层 computed 派发
          const setStructuredCellStr = (colField: string, ri: number, v: string) => {
            updateValue(f.field, {
              ...bag,
              [colField]: (bag[colField] ?? Array(rows).fill("")).map((x, i) =>
                i === ri ? v : x,
              ),
            });
          };
          // 数值列取值（袋被 select 列加宽成 number|string，input/computed 列恒数值）
          const numAt = (colField: string, ri: number): number => {
            const v = bag[colField]?.[ri];
            return typeof v === "number" ? v : 0;
          };
          return (
            <div key={f.field} className="text-xs space-y-2">
              {f.showLabel !== false && (
                <div className="text-gray-500">
                  {f.label}
                  {f.required ? <span className="text-red-500"> *</span> : null}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="text-gray-500">
                    <tr>
                      <th className="border border-gray-300 px-2 py-1 text-center">
                        {t("dynamicForm.seq")}
                      </th>
                      {sCols.map((c) => (
                        <th
                          key={c.field}
                          className="border border-gray-300 px-2 py-1 text-center max-w-[10rem]"
                        >
                          {colHeaderLabel(c.label)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: rows }, (_, ri) => (
                      <tr key={ri}>
                        <td className="border border-gray-300 px-2 py-1 text-center font-medium">
                          {ri + 1}
                        </td>
                        {sCols.map((c) => {
                          if (c.mode === "static")
                            return (
                              <td
                                key={c.field}
                                className="border border-gray-300 px-2 py-1 text-center text-gray-700"
                              >
                                {c.text ?? ""}
                              </td>
                            );
                          if (c.mode === "readonly")
                            return (
                              <td
                                key={c.field}
                                className="border border-gray-300 px-1 py-1 text-center"
                              >
                                <input
                                  type="number"
                                  step="0.1"
                                  aria-label={t("dynamicForm.rowColAria", {
                                    row: ri + 1,
                                    col: c.label,
                                  })}
                                  value={numToInput(numAt(c.field, ri))}
                                  readOnly
                                  className="w-20 border rounded px-1 py-0.5 text-center read-only:bg-gray-50 read-only:text-gray-500"
                                />
                              </td>
                            );
                          // input_text 列（2026-11-18 表格化批）：行内文本输入，
                          // 值存 string[]；mode 命名天然排除 computed 逐行喂入
                          if (c.mode === "input_text")
                            return (
                              <td
                                key={c.field}
                                className="border border-gray-300 px-1 py-1 text-center"
                              >
                                <input
                                  type="text"
                                  aria-label={t("dynamicForm.rowColAria", {
                                    row: ri + 1,
                                    col: c.label,
                                  })}
                                  value={
                                    typeof bag[c.field]?.[ri] === "string"
                                      ? (bag[c.field]?.[ri] as string)
                                      : ""
                                  }
                                  onChange={(e) => {
                                    if (readOnly) return;
                                    setStructuredCellStr(c.field, ri, e.target.value);
                                  }}
                                  disabled={readOnly}
                                  className="w-24 border rounded px-1 py-0.5 text-center disabled:bg-gray-50 disabled:text-gray-500"
                                />
                              </td>
                            );
                          // select 列（2026-11-11 弯曲卡）：行内 select，值存 string[]
                          if (c.mode === "select")
                            return (
                              <td
                                key={c.field}
                                className="border border-gray-300 px-1 py-1 text-center"
                              >
                                <select
                                  aria-label={t("dynamicForm.rowColAria", {
                                    row: ri + 1,
                                    col: c.label,
                                  })}
                                  value={
                                    typeof bag[c.field]?.[ri] === "string"
                                      ? (bag[c.field]?.[ri] as string)
                                      : ""
                                  }
                                  onChange={(e) => {
                                    if (readOnly) return;
                                    setStructuredCellStr(c.field, ri, e.target.value);
                                  }}
                                  disabled={readOnly}
                                  className="w-24 border rounded px-1 py-0.5 text-center disabled:bg-gray-50 disabled:text-gray-500"
                                >
                                  <option value="">——</option>
                                  {(c.options ?? []).map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            );
                          if (c.mode === "req_select")
                            // 下拉退役（2026-11-24 查找式裁定 3）：判定参照全服务端
                            // 选行——格内只读回显 attribution 镜像行（2026-11-25 人裁：
                            // 硬编码「—」占位把判定参照藏掉 = 「要求 — 但评定不合格」
                            // 观感矛盾）；真无参照行时「—」（评定同帧亦「——」不评定）
                            return (
                              <td
                                key={c.field}
                                className={`border border-gray-300 px-1 py-1 text-center ${
                                  attrReq ? "text-gray-700" : "text-gray-400"
                                }`}
                              >
                                {attrReq
                                  ? requirementEchoLabel(attrReq, reqMultiStd)
                                  : "—"}
                              </td>
                            );
                          if (c.mode === "computed") {
                            const v = numAt(c.field, ri);
                            return (
                              <td
                                key={c.field}
                                className={`border border-gray-300 px-2 py-1 text-center ${
                                  hlFail(c.field, v)
                                    ? "text-red-600 font-medium"
                                    : "text-gray-700"
                                }`}
                              >
                                {v > 0 ? v.toFixed(c.decimals ?? 1) : "-"}
                              </td>
                            );
                          }
                          return (
                            <td
                              key={c.field}
                              className="border border-gray-300 px-1 py-1 text-center"
                            >
                              <input
                                type="number"
                                step="0.1"
                                aria-label={t("dynamicForm.rowColAria", {
                                  row: ri + 1,
                                  col: c.label,
                                })}
                                value={numToInput(numAt(c.field, ri))}
                                onChange={(e) =>
                                  setStructuredCell(
                                    c.field,
                                    ri,
                                    e.target.value === "" ? 0 : Number(e.target.value),
                                  )
                                }
                                readOnly={readOnly}
                                className="w-20 border rounded px-1 py-0.5 text-center read-only:bg-gray-50 read-only:text-gray-500"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }
        const cols = f.columnOptions ?? sieveColumns(schema.params);
        const rows = tableRowsOf(raw, f.rows ?? 2, cols.length);
        const extras = f.rowExtras ?? [];
        return (
          <div key={f.field} className="text-xs space-y-2">
            <div className="text-gray-500">{f.label}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="text-gray-500">
                  <tr>
                    <th className="border border-gray-300 px-2 py-1 text-left">
                      {t("dynamicForm.seq")}
                    </th>
                    {cols.map((c) => (
                      <th
                        key={c}
                        className="border border-gray-300 px-2 py-1 text-center max-w-[10rem]"
                      >
                        {c}
                      </th>
                    ))}
                    {extras.map((ex) => (
                      <th
                        key={ex.field}
                        className="border border-gray-300 px-2 py-1 text-left max-w-[10rem]"
                      >
                        {ex.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, ri) => (
                    <tr key={ri}>
                      <td className="border border-gray-300 px-2 py-1 text-center font-medium">
                        {ri + 1}
                      </td>
                      {cols.map((c, ci) => (
                        <td
                          key={c}
                          className="border border-gray-300 px-1 py-1 text-center"
                        >
                          <input
                            type="number"
                            step="0.1"
                            aria-label={t("dynamicForm.rowColAria", {
                              row: ri + 1,
                              col: c,
                            })}
                            value={numToInput(row.cells[ci] ?? 0)}
                            onChange={(e) => {
                              const cells = [...row.cells];
                              cells[ci] =
                                e.target.value === "" ? 0 : Number(e.target.value);
                              updateTableRow(f.field, ri, { ...row, cells });
                            }}
                            onBlur={() => emitWith(valuesRef.current)}
                            readOnly={readOnly}
                            className="w-16 border rounded px-1 py-0.5 text-center read-only:bg-gray-50 read-only:text-gray-500"
                          />
                        </td>
                      ))}
                      {extras.map((ex) => (
                        <td
                          key={ex.field}
                          className="border border-gray-300 px-1 py-1 text-center"
                        >
                          <input
                            type="number"
                            step="1"
                            aria-label={t("dynamicForm.rowColAria", {
                              row: ri + 1,
                              col: ex.label,
                            })}
                            value={numToInput(row.extras[ex.field] ?? 0)}
                            onChange={(e) => {
                              const nextExtras = {
                                ...row.extras,
                                [ex.field]:
                                  e.target.value === "" ? 0 : Number(e.target.value),
                              };
                              updateTableRow(f.field, ri, { ...row, extras: nextExtras });
                            }}
                            onBlur={() => emitWith(valuesRef.current)}
                            readOnly={readOnly}
                            className="w-20 border rounded px-1 py-0.5 text-center read-only:bg-gray-50 read-only:text-gray-500"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      }
      default:
        return null;
    }
  };

  // computed 单行显示并入底部技术要求同一行（2026-11-18 用户裁定：「抗压强度
  // (MPa)：—」与下拉同排）；displayLines 多行面、以及无下拉卡（req_select 列
  // 在卡内）保持独立成行旧位。
  const showReqRow = needsTechReq && !hasReqSelectColumn;
  // 批F3 验收人裁（2026-11-22）：formula 卡（cement-chem-*）顶层 computed 与
  // 表内 computed 列同 field 时，同一公式同一单值两处表达（且两路显示取整口径
  // 不同：格 toFixed(decimals??1) vs 盒 round2）→ 显示面去重。限定 algorithm
  // === "formula"：机械卡（compressive/flexural/tensile）同形状但盒显多试件
  // 均值、格显逐试件值，语义不同不去重。只压显示：outputs 派发不动（缺依赖
  // 警告/自动判定/auto-emit 都吃 outputs）。
  const tableComputedFields = new Set<string>();
  for (const f of schema.fields) {
    if (Array.isArray(f.columns)) {
      for (const c of f.columns) {
        if (c.mode === "computed") tableComputedFields.add(c.field);
      }
    }
  }
  const inlineComputed: Array<{ key: string; label: string; display: string | number }> =
    [];
  const blockComputed: Array<[SchemaComputed, AlgorithmOutput]> = [];
  schema.computed.forEach((c, i) => {
    const o = outputs[i];
    if (!o) return;
    if (c.algorithm === "formula" && tableComputedFields.has(c.field)) return;
    if (
      showReqRow &&
      o.display !== undefined &&
      c.showDisplay !== false &&
      !(o.displayLines ?? []).length
    ) {
      inlineComputed.push({ key: c.field, label: c.label, display: o.display });
    } else {
      blockComputed.push([c, o]);
    }
  });

  return (
    <div className="border rounded p-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          {p.name}
          {p.unit ? `（${p.unit}）` : ""}
        </span>
        {/* 参照派生卡判定未出（含服务端空集）⇒ 显「——」不评定（2026-11-24
            查找式裁定 3）；观察直映型判定未出 ⇒ 显「未评定」（旧样）。 */}
        <span className={`text-xs ${verdictClass}`}>
          {verdictShown || (referenceBased ? "——" : t("dynamicForm.unrated"))}
        </span>
      </div>

      {schema.fields.map(renderField)}

      {/* 底部技术要求行：下拉退役（2026-11-24 查找式裁定 3）——判定参照全服务端
          选行；行保留为 computed 单行显示 + warning 的同排容器（2026-11-18 用户裁定
          布局不变），参照文本按 attribution 镜像行（存档优先/首行兜底）只读展示 */}
      {needsTechReq && !hasReqSelectColumn && (
        <div className="text-xs flex items-center gap-3 bg-gray-50 rounded p-2">
          <span className="text-gray-500">
            {/* 同通用卡：标签带单位和冒号（2026-11-18 用户裁定③④） */}
            {t("dynamicForm.techReqLabel", {
              unit: p.unit ? ` (${p.unit})` : "",
            })}
            <span className="text-gray-700">
              {attrReq ? requirementEchoLabel(attrReq, reqMultiStd) : "——"}
            </span>
          </span>
          {/* computed 单行显示同排（2026-11-18 用户裁定） */}
          {inlineComputed.map(({ key, label, display }) => (
            <span key={key} className="text-gray-600">
              {label}：<span className="font-medium text-gray-900">{display}</span>
            </span>
          ))}
          {warning && (
            <span className="text-red-500">
              {t("dynamicForm.warningWrap", { warning: t(warning) })}
            </span>
          )}
        </div>
      )}
      {warning && !needsTechReq && (
        <div className="text-xs text-red-500">
          {t("dynamicForm.warningWrap", { warning: t(warning) })}
        </div>
      )}

      {blockComputed.map(([c, o]) => {
        const showDisplay = o.display !== undefined && c.showDisplay !== false;
        const lines = o.displayLines ?? [];
        // 空内容不出灰底盒（有显示或有 displayLines 才渲染，否则是空 padding 块）
        if (!showDisplay && !lines.length) return null;
        return (
          // 独立 display 行与技术要求行同款背景/边距（2026-11-18 用户裁定）
          <div
            key={c.field}
            className="text-xs text-gray-600 space-y-1 bg-gray-50 rounded p-2"
          >
            {showDisplay && (
              <div>
                {c.label}：<span className="font-medium text-gray-900">{o.display}</span>
              </div>
            )}
            {lines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        );
      })}

      {/* 单项评定手选已全线退役（2026-11-11 用户裁定「都不要」）：评定只走
          算法域自动判定（右上角评定位），判不了保持「未评定」。 */}
    </div>
  );
}

// —— 序列取值小工具 ——

/** 从样品规格原文解析数值（readonly 列 source "sample.specification" 用）：
 * 优先 Φ/φ/⌀ 前缀（"HRB400E Φ8" → 8），否则取首个数字；解析失败 → 0。 */
export function parseSpecNumber(spec: string | undefined): number {
  if (!spec) return 0;
  const prefixed = spec.match(/[Φφ⌀]\s*(\d+(?:\.\d+)?)/);
  if (prefixed) return Number(prefixed[1]);
  const anyNum = spec.match(/\d+(?:\.\d+)?/);
  return anyNum ? Number(anyNum[0]) : 0;
}

function numSeriesOf(raw: unknown, n: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const x = Array.isArray(raw) ? raw[i] : undefined;
    return typeof x === "number" && Number.isFinite(x) ? x : 0;
  });
}

function strSeriesOf(raw: unknown, n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const x = Array.isArray(raw) ? raw[i] : undefined;
    return typeof x === "string" ? x : "";
  });
}

function tableRowsOf(raw: unknown, rowCount: number, colCount: number): TableRowState[] {
  const arr = Array.isArray(raw) ? raw : [];
  return Array.from({ length: Math.max(rowCount, arr.length) }, (_, ri) => {
    const r = (arr[ri] ?? {}) as Partial<TableRowState>;
    const cells = Array.isArray(r.cells)
      ? r.cells.map((x) => (typeof x === "number" && Number.isFinite(x) ? x : 0))
      : [];
    while (cells.length < colCount) cells.push(0);
    const extras: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.extras ?? {})) {
      extras[k] = typeof v === "number" && Number.isFinite(v) ? v : 0;
    }
    return { cells, extras };
  });
}

// —— 顶层派发 ——

export function DynamicFormRenderer(props: ParamModelProps) {
  const schema = useMemo(() => parseFormSchema(props.config), [props.config]);
  if (!schema) return <GenericParamCard {...props} />;
  return <SchemaForm {...props} schema={schema} />;
}

export default DynamicFormRenderer;
