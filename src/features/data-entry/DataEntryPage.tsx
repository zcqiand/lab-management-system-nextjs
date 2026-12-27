import { useCallback, useEffect, useMemo, useState } from "react";
import { FlowStagePage } from "../flow-pipeline/FlowStagePage";
import { ReportPreviewModal } from "./ReportPreviewModal";
import { ConfirmModal } from "@/components/ConfirmModal";
import type {
  InspectionParameter,
  InspectionStandard,
  ParamInterface as ParamInterfaceRow,
  ParamInterfaceLink,
  Sample,
  SampleReceipt,
  TestRecord,
  TestRecordsListTestRecordsParams,
} from "@/api/endpoints/model";
import {
  inspectionDictionaryListParameters,
  inspectionDictionaryListStandardParameterLinks,
  inspectionDictionaryListStandards,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import {
  paramInterfacesListParamInterfaceLinks,
  paramInterfacesListParamInterfaces,
} from "@/api/endpoints/param-interfaces/param-interfaces";
import { receiptsUpdateReceipt } from "@/api/endpoints/receipts/receipts";
import { samplesDeleteSample, samplesListSamples } from "@/api/endpoints/samples/samples";
import { technicalRequirementsListTechnicalRequirements } from "@/api/endpoints/technical-requirements/technical-requirements";
import {
  testRecordsCreateTestRecord,
  testRecordsListTestRecords,
  testRecordsUpdateTestRecord,
} from "@/api/endpoints/test-records/test-records";
import type {
  InspectionStandardParameter,
  TechnicalRequirementRow as InspectionTechnicalRequirement,
} from "./models/types";
import type { CalculationMethod } from "@/api/endpoints/model/calculationMethod";
import { DynamicFormRenderer } from "./DynamicFormRenderer";
import { resolveInterfaceByParam } from "./models/resolveInterfaceByParam";
import { strengthsFromRecordResult } from "./models/rebar-mechanics";
import { paramLabel, standardLabels } from "../receipts/detailLabels";
import { useReportNameInterfaces } from "./models/reportNameInterface";
import { parseFormSchema } from "./models/schema";
import { calculationMethodsListCalculationMethods } from "@/api/endpoints/calculation-methods/calculation-methods";
import { buildFormulaCrossValues, type CardConfig } from "./models/formula-sources";
import type { FormulaInput } from "./models/types";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";

/** 数据录入——流程线第三环节（flowStatus='data_entry'）。
 * 列表用 FlowStagePage；点「录入结果」打开双栏弹窗：左样品 / 右该样品全部检测参数平铺。
 * 录入检测结果 + 人工单项评定（verdict），POST/PUT /test-records。 */
function EntryRowAction({
  receipt,
  onEntry,
}: {
  receipt: SampleReceipt;
  onEntry: (r: SampleReceipt) => void;
}) {
  const { t } = useI18n();
  return (
    <button
      onClick={() => onEntry(receipt)}
      data-fn="M03.F03.I03"
      className="px-2 py-1 text-blue-600 hover:underline"
    >
      {t("dataEntry.entryResult")}
    </button>
  );
}

type Verdict = "合格" | "不合格" | "符合" | "不符合";

export function EntryModal({
  receipt,
  onClose,
}: {
  receipt: SampleReceipt;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [records, setRecords] = useState<TestRecord[]>([]);
  const [parameters, setParameters] = useState<InspectionParameter[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Sample | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("");
  // dirty 缓冲必须按 (sampleId, parameterCode) 联合键存——否则切换样品时
  // 前一样品的输入会被错误归到当前样品的 saveAll，导致跨样品数据串台。
  const [inputs, setInputs] = useState<Record<string, string>>({}); // key=`${sid}#${code}` -> 输入
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({}); // key=`${sid}#${code}` -> 改判
  const [bases, setBases] = useState<Record<string, string>>({}); // key=`${sid}#${code}` -> 检测依据 standardCode
  // ADR-0056：requirementCode 已随契约退役——渲染器直接上报 requirement 文本与 data 原值
  const [reqTexts, setReqTexts] = useState<Record<string, string>>({}); // key=`${sid}#${code}` -> 技术要求文本
  const [dataBufs, setDataBufs] = useState<Record<string, Record<string, unknown>>>({}); // key=`${sid}#${code}` -> 动态表单采集原值
  const [calcMethods, setCalcMethods] = useState<CalculationMethod[]>([]);
  const [standards, setStandards] = useState<InspectionStandard[]>([]);
  const [stdParams, setStdParams] = useState<InspectionStandardParameter[]>([]);
  const [techReqs, setTechReqs] = useState<InspectionTechnicalRequirement[]>([]);
  const [interfaces, setInterfaces] = useState<ParamInterfaceRow[]>([]);
  const [links, setLinks] = useState<ParamInterfaceLink[]>([]);
  const [info, setInfo] = useState({
    testEnvironment: receipt.testEnvironment ?? "",
    mainEquipment: receipt.mainEquipment ?? "",
    testOperator: receipt.testOperator ?? "",
    originalRecordNo: receipt.originalRecordNo ?? "",
    testStartDate: receipt.testStartDate ?? "",
    testEndDate: receipt.testEndDate ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 首屏加载门（2026-11-10 用户反馈）：打开弹窗先显示加载动画，
  // 全部数据（样品/记录/参数/依据/界面）拉完才渲染内容。
  const [loading, setLoading] = useState(true);
  // 最大化/恢复（2026-11-27 用户需求：所有对话框标题栏加最大化钮）；
  // 拖拽（2026-11-27 用户需求：录入检测结果弹窗补拖动）——dragStyle 进
  // useDialogMaximize，最大化时位移被丢弃
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      // test-records 契约参数集无 receiptId（spec gap，后端 /api/test-records 支持），
      // 用交叉类型变量透传，避免 TS 多余属性检查。
      const testRecordParams: TestRecordsListTestRecordsParams & { receiptId?: string } =
        {
          receiptId: receipt.id,
          page: 1,
          pageSize: 200,
        };
      const [
        sampRes,
        recRes,
        paramRes,
        stdRes,
        stdParamRes,
        reqList,
        piRes,
        piLinkRes,
        calcRes,
      ] = await Promise.all([
        samplesListSamples({ receiptId: receipt.id, page: 1, pageSize: 100 }),
        testRecordsListTestRecords(testRecordParams),
        // 全部参数一次拉齐（>500 条），否则接样单选中的高位编码参数(IP-0548..)被分页截断，录入卡缺失。
        inspectionDictionaryListParameters({ page: 1, pageSize: 1000 }),
        inspectionDictionaryListStandards({ page: 1, pageSize: 500 }),
        inspectionDictionaryListStandardParameterLinks(),
        technicalRequirementsListTechnicalRequirements(),
        paramInterfacesListParamInterfaces({ page: 1, pageSize: 500 }),
        paramInterfacesListParamInterfaceLinks(),
        calculationMethodsListCalculationMethods(),
      ]);
      const sampList = sampRes.items ?? [];
      const recList = recRes.items ?? [];
      let paramList = paramRes.items ?? [];
      if (receipt.testParameters && receipt.testParameters.length > 0) {
        const allowed = new Set(receipt.testParameters);
        paramList = paramList.filter((p) => allowed.has(p.code));
      }
      // 钢筋力学家族录入卡展示序（2026-11-11 用户裁定）：屈服→抗拉→Agt→断后伸长率
      // →强屈比→超强比→弯曲性能→反向弯曲→重量偏差。字典全局 sort_order 段位不连续
      // （86/87/97/150/152/153/155/559/560，148-155 已被其他参数占满），整段重排会
      // 扰动全局字典序——展示序在录入面局部承载，族外参数保持字典序（稳定排序）。
      const REBAR_ENTRY_ORDER = [
        "IP-0086",
        "IP-0087",
        "IP-0151",
        "IP-0150",
        "IP-0559",
        "IP-0560",
        "IP-0155",
        "IP-0152",
        "IP-0153",
      ];
      const entryRank = (code: string) => {
        const i = REBAR_ENTRY_ORDER.indexOf(code);
        return i === -1 ? REBAR_ENTRY_ORDER.length + 1000 : i;
      };
      paramList = [...paramList].sort((a, b) => entryRank(a.code) - entryRank(b.code));
      setSamples(sampList);
      setRecords(recList);
      setParameters(paramList);
      setStandards(stdRes.items ?? []);
      setStdParams(stdParamRes.items ?? []);
      // technical-requirements list 按 SSOT 是裸数组（不分页）；
      // 后端在响应上附加派生 id（契约镜像见 models/types TechnicalRequirementRow）。
      setTechReqs((reqList ?? []) as InspectionTechnicalRequirement[]);
      setInterfaces(piRes.items ?? []);
      setLinks(piLinkRes.items ?? []);
      setCalcMethods(calcRes);
      setSelectedId((prev) => prev || (sampList[0]?.id ?? ""));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "common.loadFailed");
    } finally {
      setLoading(false);
    }
  }, [receipt.id, receipt.testParameters]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedSample = samples.find((s) => s.id === selectedId) ?? null;

  // 样品扩展属性界面（2026-11-10）：按报告名称挂 inspection_report_name_interfaces
  const rnInterfaceBundle = useReportNameInterfaces();
  const rnInterfaceFields = useMemo(
    () =>
      parseFormSchema(rnInterfaceBundle.configFor(receipt.categoryCode))?.fields ?? [],
    [rnInterfaceBundle, receipt.categoryCode],
  );

  // 当前样品的检测记录：parameterCode -> record
  const recordByParam = new Map<string, TestRecord>();
  records
    .filter((r) => r.sampleId === selectedId)
    .forEach((r) => recordByParam.set(r.parameterCode, r));

  // 检测依据候选的查表索引
  const standardByCode = new Map(standards.map((s) => [s.code, s]));

  // 强屈比(IP-0559)/超强比(IP-0560) 跨记录联立：同样品 IP-0087 抗拉 + IP-0086 屈服 + 标准屈服值。
  // ADR-0056：优先读 rec.ext.strengths（新记录），旧记录回退 result JSON 反解析。
  const strengthsOf = (r: TestRecord | undefined): number[] => {
    const fromData = r?.ext?.["strengths"];
    if (Array.isArray(fromData)) {
      return fromData.filter(
        (v): v is number => typeof v === "number" && Number.isFinite(v),
      );
    }
    return strengthsFromRecordResult(r?.result);
  };
  const crossRecord = {
    tensileStrengths: strengthsOf(recordByParam.get("IP-0087")),
    yieldStrengths: strengthsOf(recordByParam.get("IP-0086")),
    specStandardYield: techReqs.find(
      (r) =>
        r.inspectionParameterCode === "IP-0086" &&
        r.verificationStatus === "verified" &&
        r.minValue != null,
    )?.minValue,
  };
  const RATIO_PARAMS = new Set(["IP-0559", "IP-0560"]);

  // formula 合成卡（挂账 58，2026-11-19 人裁三决定）：calc 行 formula 型参数的
  // 跨参数求值入参。ident 键=IP 码（①），formula 串 SSOT=calc 行；被引用参数
  // 的实测值取「当前 dirty 输入 > 已存记录 result」（通用采集卡 result=裸数字串，
  // 1596 三化学参数 IP-0621/0622/0623 无卡即此形状）；缺失=undefined 禁兜 0。
  const calcByParam = new Map(
    calcMethods
      .filter((m) => m.algorithmType === "formula" && m.formula)
      .map((m) => [m.inspectionParameterCode, m]),
  );
  const paramResultValue = (code: string): number | undefined => {
    const k = `${selectedId}#${code}`;
    const raw = (inputs[k] ?? recordByParam.get(code)?.result ?? "").toString().trim();
    if (raw === "") return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  };
  const formulaInputFor = (sid: string, code: string): FormulaInput | undefined => {
    const row = calcByParam.get(code);
    if (row?.formula) {
      // 批F3 双源合并：卡输入列吃 ext 平袋（dataBufs[k] = renderer onChange 回传，
      // 落档后回退 record.ext）→ 跨参数记录兜底；IP 形吃跨参数记录。
      // 都缺 → undefined 禁兜 0（警告面在算法层）。击键面滞后由 renderer
      // mergeFormulaCrossValues 在本地 values 上覆盖消化。
      const crossValues = buildFormulaCrossValues({
        formula: row.formula,
        cardConfig: interfaceByParam[code]?.config as CardConfig | undefined,
        extBag: (dataBufs[`${sid}#${code}`] ?? recordByParam.get(code)?.ext) as Record<
          string,
          unknown
        > | null,
        paramResultValue,
      });
      return { formula: row.formula, crossValues };
    }
    // R3（2026-11-23 人裁「都转给 rules」）：强屈比/超强比也走 I01——比值键面
    // （Rm/ReH/ReH_spec）由 crossRecord 数组逐组展开（renderer/组装器承担），
    // formulaInput 只驮种子公式串；本地 super_ratio/yield_ratio 渲染面退役。
    if (RATIO_PARAMS.has(code)) {
      const ratioRow = calcMethods.find(
        (m) => m.inspectionParameterCode === code && m.formula,
      );
      if (ratioRow?.formula) return { formula: ratioRow.formula, crossValues: {} };
    }
    // manual 直录卡（2026-11-25 人裁 A 批）：manual calc 行（formula 空）→ 空公式
    // FormulaInput 作直录信号（renderer 据此进直录分支：单输入列值发 evaluate，
    // 徽章映射响应 verdict）。无 calc 行参数仍 undefined（无行不判定）。
    const manualRow = calcMethods.find(
      (m) => m.inspectionParameterCode === code && !m.formula,
    );
    if (manualRow) return { formula: "", crossValues: {} };
    return undefined;
  };

  // 参数 → 界面 schema 派发表（ADR-0056）：未绑定的参数由 DynamicFormRenderer 走通用采集卡回退。
  // retest_mode=double 时解析器对命中界面 config 深拷贝翻倍（rows/count ×2，2026-11-20 收敛批）。
  const interfaceByParam = useMemo(
    () =>
      resolveInterfaceByParam(
        interfaces,
        links,
        receipt.categoryCode,
        undefined,
        receipt.retestMode,
      ),
    [interfaces, links, receipt.categoryCode, receipt.retestMode],
  );

  // 落库单个检测参数（依据 + 技术要求 + data 原值 + 结果 + 单项评定）。无既有记录且无任何输入时跳过，避免空记录。
  const persistParam = async (sid: string, paramCode: string) => {
    if (!selectedSample || selectedSample.id !== sid) return;
    const k = `${sid}#${paramCode}`;
    const existing = recordByParam.get(paramCode);
    const input = inputs[k] ?? existing?.result ?? "";
    const v = verdicts[k];
    const basisSel = bases[k];
    const dataSel = dataBufs[k] ?? existing?.ext ?? {};
    const reqText = reqTexts[k] ?? existing?.requirement ?? "";
    if (
      !existing &&
      input === "" &&
      !v &&
      !basisSel &&
      !reqText &&
      Object.keys(dataSel).length === 0
    )
      return;
    // 契约 CreateTestRecordRequest.requirement 必填；requirementCode 已退役（ADR-0056），
    // 技术要求只落显示文本。
    const payload = {
      sampleId: sid,
      parameterCode: paramCode,
      result: input,
      ext: dataSel,
      requirement: reqText,
      ...(v ? { verdict: v } : {}),
      ...(basisSel ? { standardCode: basisSel } : {}),
    };
    let saved: TestRecord;
    if (existing) {
      saved = await testRecordsUpdateTestRecord(existing.id, payload);
    } else {
      saved = await testRecordsCreateTestRecord(payload);
    }
    setRecords((prev) => {
      const others = prev.filter(
        (r) =>
          !(r.sampleId === saved.sampleId && r.parameterCode === saved.parameterCode),
      );
      return [...others, saved];
    });
    // 落库后清掉该 (sampleId, paramCode) 的 dirty 缓冲；其他样品保留。
    setInputs((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
    setVerdicts((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
    setBases((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
    setReqTexts((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
    setDataBufs((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
  };

  // 渲染器上报的改动分派到 (sampleId, paramCode) 联合键 dirty 缓冲：
  // result / verdict / standardCode / requirement（文本）/ data（采集原值）。
  // 联合键是必需的——单按 paramCode 会在切换样品时把上一份输入错误归到当前样品的 saveAll。
  // 关联参数镜像（IP-0150→IP-0097 整卡同步）已随 2026-11-10 界面拆分退役：
  // 最大力总伸长率有独立卡（rebar-mech-agt），两口径各自录各自落库。
  const applyPatch = (sid: string, paramCode: string, patch: Partial<TestRecord>) => {
    const k = `${sid}#${paramCode}`;
    if (patch.result !== undefined) {
      const v = patch.result;
      setInputs((prev) => ({ ...prev, [k]: v }));
    }
    if (patch.verdict !== undefined) {
      const v = patch.verdict as Verdict;
      setVerdicts((prev) => ({ ...prev, [k]: v }));
    }
    if (patch.standardCode !== undefined) {
      const v = patch.standardCode;
      setBases((prev) => ({ ...prev, [k]: v }));
    }
    if (patch.requirement !== undefined) {
      const v = patch.requirement;
      setReqTexts((prev) => ({ ...prev, [k]: v }));
    }
    if (patch.ext !== undefined) {
      const v = patch.ext;
      setDataBufs((prev) => ({ ...prev, [k]: v }));
    }
  };

  // 统一保存：检测信息（接样单）+ 当前样品下所有改动的检测项。供底部「保存」按钮调用。
  // 关键：dirty 判定只算「当前 selectedId」的复合键——其他样品的输入保留不被串台。
  const saveAll = async () => {
    if (!selectedSample) return;
    const sid = selectedSample.id;
    setSaving(true);
    setError(null);
    try {
      await receiptsUpdateReceipt(receipt.id, info);
      const dirty = parameters.filter((p) => {
        const k = `${sid}#${p.code}`;
        return (
          inputs[k] !== undefined ||
          verdicts[k] !== undefined ||
          bases[k] !== undefined ||
          reqTexts[k] !== undefined ||
          dataBufs[k] !== undefined
        );
      });
      await Promise.all(dirty.map((p) => persistParam(sid, p.code)));
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      setError(msg ?? (e instanceof Error ? e.message : "common.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  // I04 检测项删除：DELETE /samples/:id → 删本地 samples + 级联删 records + 清 dirty
  const handleDeleteSample = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await samplesDeleteSample(deleteTarget.id);
      setSamples((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setRecords((prev) => prev.filter((r) => r.sampleId !== deleteTarget.id));
      // 清空与该样品相关的 dirty 缓冲
      const prefix = `${deleteTarget.id}#`;
      setInputs((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(prefix))),
      );
      setVerdicts((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(prefix))),
      );
      setBases((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(prefix))),
      );
      setReqTexts((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(prefix))),
      );
      setDataBufs((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(prefix))),
      );
      if (selectedId === deleteTarget.id) setSelectedId("");
      setDeleteTarget(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "common.deleteFailed");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-40 p-4">
        <div
          style={panelStyle}
          className={`bg-white shadow-xl w-full flex flex-col ${
            maximized
              ? "h-full max-h-full max-w-none rounded-none"
              : "rounded-lg max-w-7xl max-h-[94vh]"
          }`}
        >
          <header
            onPointerDown={onHeaderPointerDown}
            className="flex items-center justify-between px-5 py-3 border-b cursor-move"
          >
            <h2 className="text-base font-semibold">
              {t("dataEntry.modalTitle", { code: receipt.commissionCode })}
            </h2>
            {/* 统一对话框头按钮组（2026-11-27）：刷新（沿用 WS-2026-F0003
                load() 九端点周期、加载中禁用防连点）+ 最大化/恢复 + 关闭 */}
            <DialogHeaderActions
              onClose={onClose}
              maximized={maximized}
              onToggleMaximize={toggleMaximize}
              onRefresh={() => void load()}
              refreshDisabled={loading}
              refreshFnId="M03.F03.I06"
            />
          </header>

          {error && (
            <div className="px-5 py-2 text-sm text-red-600 bg-red-50">{t(error)}</div>
          )}

          {loading ? (
            // 2026-11-10 用户反馈：打开弹窗先显示加载动画，数据全部就绪再呈现内容
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-16">
              <div
                role="status"
                aria-label={t("dataEntry.loadingAria")}
                className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"
              />
              <p className="text-sm text-gray-500">{t("dataEntry.loadingText")}</p>
            </div>
          ) : (
            <>
              <div className="flex flex-1 overflow-hidden">
                {/* 左栏：样品列表 */}
                <div className="w-44 border-r overflow-y-auto p-2 space-y-1">
                  {samples.length === 0 && (
                    <p className="text-xs text-gray-400 p-2">
                      {t("dataEntry.noSamples")}
                    </p>
                  )}
                  {samples.map((s) => {
                    const hasEntry = records.some((r) => r.sampleId === s.id);
                    const selected = s.id === selectedId;
                    return (
                      <div key={s.id} className="relative group">
                        <button
                          onClick={() => setSelectedId(s.id)}
                          className={`w-full text-left px-2 py-1.5 rounded text-xs border ${
                            selected
                              ? "bg-blue-600 text-white border-blue-600"
                              : hasEntry
                                ? "bg-green-50 border-green-200"
                                : "bg-orange-50 border-orange-200"
                          }`}
                        >
                          <div className="font-medium truncate">
                            {s.sampleCode ?? t("dataEntry.unnumbered")}
                          </div>
                          {!hasEntry && !selected && (
                            <span className="text-orange-500">
                              {t("dataEntry.notEntered")}
                            </span>
                          )}
                        </button>
                        <button
                          // @entry M03.F03.I10 检测项删除（侧栏样品卡右上角「×」按钮 → DELETE /samples/:id）
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(s);
                          }}
                          data-fn="M03.F03.I10"
                          title={t("dataEntry.deleteSampleTitle", {
                            code: s.sampleCode ?? s.id,
                          })}
                          className="absolute top-0.5 right-0.5 px-1 text-red-500 hover:text-red-700 opacity-0 group-hover:opacity-100"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* 右栏：选中样品的全部检测参数平铺 */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {!selectedSample && (
                    <p className="text-sm text-gray-400">{t("dataEntry.selectSample")}</p>
                  )}
                  {selectedSample && (
                    <>
                      {/* 接样单依据信息（2026-11-11 用户裁定）：判定依据按 code+标准名称
                          显示；检测依据不出现在录入面（留在接样单详情页）；复验方式
                          也不显示（2026-11-11 追加裁定——详情页已可查） */}
                      <div className="text-xs text-gray-500 leading-relaxed">
                        {t("dataEntry.judgmentBasis")}
                        {standardLabels(receipt.judgmentBasis, standards)}
                      </div>
                      <div className="text-xs text-gray-500 leading-relaxed">
                        {t("dataEntry.testParameters")}
                        {parameters
                          .map((p) => paramLabel(p.code, parameters))
                          .join(t("list.separator")) || "—"}
                      </div>
                      <div className="text-xs text-gray-500 leading-relaxed">
                        {t("dataEntry.currentSample")}
                        <b>{selectedSample.sampleCode ?? "—"}</b>
                        {selectedSample.sampleName &&
                          t("dataEntry.sampleField.sampleName", {
                            value: selectedSample.sampleName,
                          })}
                        {selectedSample.brand &&
                          t("dataEntry.sampleField.brand", {
                            value: selectedSample.brand,
                          })}
                        {selectedSample.model &&
                          t("dataEntry.sampleField.model", {
                            value: selectedSample.model,
                          })}
                        {selectedSample.specification &&
                          t("dataEntry.sampleField.specification", {
                            value: selectedSample.specification,
                          })}
                        {selectedSample.grade &&
                          t("dataEntry.sampleField.grade", {
                            value: selectedSample.grade,
                          })}
                        {selectedSample.manufacturer &&
                          t("dataEntry.sampleField.manufacturer", {
                            value: selectedSample.manufacturer,
                          })}
                        {selectedSample.structuralPart &&
                          t("dataEntry.sampleField.structuralPart", {
                            value: selectedSample.structuralPart,
                          })}
                        {selectedSample.representQuantity &&
                          t("dataEntry.sampleField.representQuantity", {
                            value: selectedSample.representQuantity,
                          })}
                        {selectedSample.sampleQuantity &&
                          t("dataEntry.sampleField.sampleQuantity", {
                            value: selectedSample.sampleQuantity,
                          })}
                        {selectedSample.batchNumber &&
                          t("dataEntry.sampleField.batchNumber", {
                            value: selectedSample.batchNumber,
                          })}
                        {selectedSample.supplyUnit &&
                          t("dataEntry.sampleField.supplyUnit", {
                            value: selectedSample.supplyUnit,
                          })}
                        {selectedSample.arrivalDate &&
                          t("dataEntry.sampleField.arrivalDate", {
                            value: selectedSample.arrivalDate,
                          })}
                        {selectedSample.samplingDate &&
                          t("dataEntry.sampleField.samplingDate", {
                            value: selectedSample.samplingDate,
                          })}
                        {selectedSample.remark &&
                          t("dataEntry.sampleField.remark", {
                            value: selectedSample.remark,
                          })}
                        {/* 扩展属性（按报告名称界面 schema 顺序显示；ext_fields 已退役） */}
                        {rnInterfaceFields.map((f) => {
                          const v = selectedSample.ext?.[f.field];
                          if (v === undefined || v === null || v === "") return null;
                          return t("dataEntry.extField", {
                            label: f.label,
                            value: String(v),
                          });
                        })}
                      </div>
                      {parameters.length === 0 && (
                        <p className="text-sm text-gray-400">{t("dataEntry.noParams")}</p>
                      )}
                      {parameters.map((p) => {
                        const rec = recordByParam.get(p.code);
                        const ifce = interfaceByParam[p.code];
                        const basisOptions = stdParams
                          .filter((sp) => sp.inspectionParameterCode === p.code)
                          .map((sp) => standardByCode.get(sp.inspectionStandardCode))
                          .filter((s): s is InspectionStandard => !!s);
                        // 2026-11-11 用户裁定：技术要求候选按 标准/牌号/等级/规格/型号 过滤。
                        // 2026-11-25 人裁双标准解耦：判定依据取接样单 judgment_basis 数组
                        // （jsonb 数组）∩ 参数挂链标准集优先（有技术要求行的依据才判得了），
                        // 无交集退数组首元素，再退记录两职键 standardCode（旧记录）；
                        // 检测依据取 testing_basis 数组 ∩ 本参数计算方法行标准集
                        // （发一个无 calc 行的标准码会吃 404），无交集键省略——服务端
                        // 按参数兜底选行（obj 升序首个）。
                        const paramStdCodes = new Set(
                          stdParams
                            .filter((sp) => sp.inspectionParameterCode === p.code)
                            .map((sp) => sp.inspectionStandardCode),
                        );
                        const judgmentBasisArr = Array.isArray(receipt.judgmentBasis)
                          ? receipt.judgmentBasis
                          : [];
                        const judgmentStd =
                          judgmentBasisArr.find((c) => paramStdCodes.has(c)) ??
                          judgmentBasisArr.find((c) => c !== "") ??
                          rec?.standardCode ??
                          // 2026-11-11 裁定保留：无判据时回退该参数唯一挂链依据
                          // （多条挂链=歧义不过滤，空串⇒标准维度不筛）
                          (paramStdCodes.size === 1 ? [...paramStdCodes][0]! : "");
                        const calcStdCodes = new Set(
                          calcMethods
                            .filter((cm) => cm.inspectionParameterCode === p.code)
                            .map((cm) => cm.testingStandardCode)
                            .filter((c): c is string => !!c),
                        );
                        const testingBasisArr = Array.isArray(receipt.testingBasis)
                          ? receipt.testingBasis
                          : [];
                        const testingStd =
                          testingBasisArr.find((c) => calcStdCodes.has(c)) ?? "";
                        // evaluate 查找式目标（2026-11-24 spec 裁定 1/2/3 + 2026-11-25
                        // 双标准解耦）：判定依据（必带）+检测依据（可空）+样品属性上下文
                        // 下传——公式/守卫旗标/判定参照全服务端按行读
                        //（specification→spec 映射在此装配）。
                        const reqOptions = techReqs.filter((r) => {
                          if (r.inspectionParameterCode !== p.code) return false;
                          if (judgmentStd && r.judgmentStandardCode !== judgmentStd)
                            return false;
                          if (r.brand && r.brand !== selectedSample.brand) return false;
                          if (r.grade && r.grade !== selectedSample.grade) return false;
                          if (r.spec && r.spec !== selectedSample.specification)
                            return false;
                          if (r.model && r.model !== selectedSample.model) return false;
                          return true;
                        });
                        return (
                          <div key={p.code}>
                            <DynamicFormRenderer
                              parameter={p}
                              record={rec}
                              sampleId={selectedSample.id}
                              sampleSpecification={selectedSample.specification}
                              standards={basisOptions}
                              stdParams={stdParams}
                              techReqs={reqOptions}
                              config={ifce?.config}
                              crossRecord={
                                RATIO_PARAMS.has(p.code) ? crossRecord : undefined
                              }
                              formulaInput={formulaInputFor(selectedSample.id, p.code)}
                              evaluateTarget={{
                                judgmentStandardCode: judgmentStd,
                                testingStandardCode: testingStd || undefined,
                                sample: {
                                  brand: selectedSample.brand,
                                  grade: selectedSample.grade,
                                  spec: selectedSample.specification,
                                  model: selectedSample.model,
                                },
                              }}
                              onChange={(patch) =>
                                applyPatch(selectedSample.id, p.code, patch)
                              }
                            />
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              </div>

              <footer className="border-t bg-gray-50">
                <div className="px-5 py-3 grid grid-cols-3 gap-3 text-xs border-b">
                  {(
                    [
                      {
                        k: "testEnvironment",
                        label: t("dataEntry.info.testEnvironment"),
                      },
                      { k: "mainEquipment", label: t("dataEntry.info.mainEquipment") },
                      { k: "testOperator", label: t("dataEntry.info.testOperator") },
                      {
                        k: "originalRecordNo",
                        label: t("dataEntry.info.originalRecordNo"),
                      },
                      { k: "testStartDate", label: t("dataEntry.info.testStartDate") },
                      { k: "testEndDate", label: t("dataEntry.info.testEndDate") },
                    ] as const
                  ).map(({ k, label }) => (
                    <div key={k}>
                      <label className="block text-gray-600 mb-0.5">{label}</label>
                      <input
                        value={info[k]}
                        onChange={(e) =>
                          setInfo((prev) => ({ ...prev, [k]: e.target.value }))
                        }
                        className="w-full border rounded px-2 py-1 text-sm"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <span className="text-xs text-gray-500">
                    {t("dataEntry.enteredCount", { count: records.length })}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      // @entry M03.F09.I03 报告预览（EntryModal footer，与 ReceiptDetailPage 标题栏按钮同 ID）
                      onClick={() => setPreviewOpen(true)}
                      data-fn="M03.F09.I03"
                      className="px-4 py-1.5 text-sm border rounded hover:bg-gray-100"
                    >
                      {t("dataEntry.reportPreview")}
                    </button>
                    <button
                      // @entry M03.F03.I02 检测数据保存（footer「保存」按钮 → saveAll → sampleStore.createSample/updateSample）
                      onClick={saveAll}
                      disabled={saving}
                      data-fn="M03.F03.I02"
                      className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-60"
                    >
                      {saving ? t("dataEntry.saveProgress") : t("common.save")}
                    </button>
                    <button
                      onClick={onClose}
                      className="px-4 py-1.5 text-sm border rounded hover:bg-gray-100"
                    >
                      {t("common.close")}
                    </button>
                  </div>
                </div>
              </footer>
            </>
          )}
        </div>
      </div>
      {previewOpen && (
        <ReportPreviewModal
          open
          receipt={receipt}
          onClose={() => setPreviewOpen(false)}
        />
      )}
      <ConfirmModal
        open={deleteTarget !== null}
        title={t("dataEntry.deleteConfirmTitle", {
          code: deleteTarget?.sampleCode ?? "",
        })}
        danger
        message={
          <div className="text-sm">
            <p>{t("dataEntry.deleteConfirmQuestion")}</p>
            <p className="text-xs text-gray-500 mt-2">
              {t("dataEntry.deleteConfirmCascade", {
                count: records.filter((r) => r.sampleId === deleteTarget?.id).length,
              })}
            </p>
          </div>
        }
        confirmText={t("common.delete")}
        loading={deleting}
        onConfirm={handleDeleteSample}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

export function DataEntryPage() {
  const { t } = useI18n();
  const [entryTarget, setEntryTarget] = useState<SampleReceipt | null>(null);

  const rowAction = useCallback(
    (r: SampleReceipt) => <EntryRowAction receipt={r} onEntry={setEntryTarget} />,
    [],
  );

  return (
    // @entry M03.F03.I01
    // @entry M03.F03.I07
    <>
      <FlowStagePage
        title={t("dataEntry.title")}
        stage="data_entry"
        submitLabel={t("dataEntry.submit")}
        canReturn
        dataFn="M03.F03.I01"
        filterDataFn="M03.F03.I07"
        rowActions={rowAction}
      />
      {entryTarget && (
        <EntryModal receipt={entryTarget} onClose={() => setEntryTarget(null)} />
      )}
    </>
  );
}

export default DataEntryPage;
