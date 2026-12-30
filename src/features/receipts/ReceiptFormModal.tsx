import { useEffect, useState, type FormEvent } from "react";
import { InlineLoading } from "@/components/app/inline-loading";
import { useAuthStore } from "@/state/authStore";
import { useI18n } from "@/i18n/use-i18n";
import { SampleManagerModal } from "@/features/samples/SampleManagerModal";
import type {
  Contract,
  InspectionParameter,
  InspectionReportName,
  InspectionStandard,
  InspectionStandardRole,
  RetestMode,
  SampleReceipt,
  StandardParameterLink,
} from "@/api/endpoints/model";
import {
  inspectionDictionaryListParameters,
  inspectionDictionaryListStandardParameterLinks,
  inspectionDictionaryListStandards,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import {
  reportNamesListReportNameParameterLinks,
  reportNamesListReportNameStandardLinks,
  reportNamesListReportNames,
} from "@/api/endpoints/report-names/report-names";
import { RETEST_MODE_LABELS, retestModeLabel } from "./retestMode";
import { pickI18n } from "@/i18n/pick-i18n";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";

/** 接样表单提交值。categoryCode = 报告名称 code（FK→InspectionReportName.code）。 */
export interface ReceiptFormValues {
  id?: string;
  contractId: string;
  categoryCode: string;
  commissionCode: string;
  commissionDate: string;
  projectName: string;
  clientUnit: string;
  buildingUnit?: string;
  supervisorUnit?: string;
  constructionUnit?: string;
  witnessUnit?: string;
  samplingLocation?: string;
  witness?: string;
  witnessPhone?: string;
  inspector?: string;
  inspectorPhone?: string;
  receivedBy: string;
  sampleSource: string;
  testCategory: string;
  judgmentBasis?: string[];
  testingBasis?: string[];
  testParameters?: string[];
  retestMode?: RetestMode;
  remark?: string;
}

interface ReceiptFormModalProps {
  open: boolean;
  mode: "create" | "edit";
  initialValues?: Partial<SampleReceipt>;
  contracts: Contract[];
  /** 合同来源（store）加载中——所属合同下拉区显示行内「加载中...」（REQ-2026-040 T5） */
  contractsLoading?: boolean;
  onSubmit: (values: ReceiptFormValues) => void;
  onCancel: () => void;
  loading?: boolean;
}

const SAMPLE_SOURCES = ["施工送检", "现场抽样", "监督抽查"];
const TEST_CATEGORIES = ["委托检验", "见证取样", "监督抽查"];
// 取值（落库中文）保持不变，仅显示标签走六语目录。
const SAMPLE_SOURCE_LABEL_KEYS: Record<string, string> = {
  施工送检: "receipts.sampleSource.construction",
  现场抽样: "receipts.sampleSource.site",
  监督抽查: "receipts.sampleSource.supervision",
};
const TEST_CATEGORY_LABEL_KEYS: Record<string, string> = {
  委托检验: "receipts.testCategory.entrust",
  见证取样: "receipts.testCategory.witness",
  监督抽查: "receipts.testCategory.supervision",
};

/** 接样表单（全量字段）——参考 v2.0-006，类型映射到现行 inspection 模型。
 * 报告名称 = InspectionReportName；判定/检测依据按 role=JUDGMENT/TESTING 从报告名称关联取；
 * 检测参数按选中标准的并集过滤。样品子表复用 SampleManagerModal。 */
export function ReceiptFormModal({
  open,
  mode,
  initialValues,
  contracts,
  contractsLoading = false,
  onSubmit,
  onCancel,
  loading = false,
}: ReceiptFormModalProps) {
  const { t, locale } = useI18n();
  const currentUser = useAuthStore((s) => s.user);
  // REQ-2026-040 T5：弹窗体数据区来源（报告名称/标准/参数）加载中——初始 true，
  // 三源落定（含各自 catch→空数组）才 false；标题与关闭/取消按钮不受门控。
  const [sourcesLoading, setSourcesLoading] = useState(true);
  // 最大化/恢复（2026-11-27 用户需求：所有对话框标题栏加最大化钮）
  const { maximized, toggleMaximize } = useDialogMaximize();
  const [contractId, setContractId] = useState("");
  const [categoryCode, setCategoryCode] = useState("");
  const [commissionCode, setCommissionCode] = useState("");
  const [commissionDate, setCommissionDate] = useState(
    new Date().toISOString().split("T")[0] ?? "",
  );
  const [samplingLocation, setSamplingLocation] = useState("");
  const [witness, setWitness] = useState("");
  const [witnessPhone, setWitnessPhone] = useState("");
  const [inspector, setInspector] = useState("");
  const [inspectorPhone, setInspectorPhone] = useState("");
  const [sampleSource, setSampleSource] = useState("施工送检");
  const [testCategory, setTestCategory] = useState("委托检验");
  const [retestMode, setRetestMode] = useState<RetestMode>("none");
  const [judgmentBasis, setJudgmentBasis] = useState<string[]>([]);
  const [testingBasis, setTestingBasis] = useState<string[]>([]);
  const [testParameters, setTestParameters] = useState<string[]>([]);
  const [remark, setRemark] = useState("");

  const [reportNames, setReportNames] = useState<InspectionReportName[]>([]);
  const [allStandards, setAllStandards] = useState<InspectionStandard[]>([]);
  const [allParameters, setAllParameters] = useState<InspectionParameter[]>([]);
  /** 报告名称关联的标准 code（按 role 拆） */
  const [judgmentStandardCodes, setJudgmentStandardCodes] = useState<Set<string>>(
    new Set(),
  );
  const [testingStandardCodes, setTestingStandardCodes] = useState<Set<string>>(
    new Set(),
  );
  /** 选中标准并集对应的参数 code */
  const [selectedParamCodes, setSelectedParamCodes] = useState<Set<string>>(new Set());
  /** 报告名称关联的参数 code（未选标准时用它兜底，而非展示全部参数） */
  const [reportParamCodes, setReportParamCodes] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<{
    contractId?: string;
    categoryCode?: string;
    commissionCode?: string;
  }>({});

  // 报告名称 / 全部标准 / 全部参数（启动加载一次；三源到齐才解除数据区门控）
  // REQ-2026-040 T7 R5：三源任一失败置合并错误态——role=alert 错误条提示来源缺失，
  // 表单仍可用（错误不阻塞表单，也不停在加载态）
  const [sourcesError, setSourcesError] = useState(false);
  // 刷新钮（2026-11-27 统一对话框头三钮全量覆盖）：bump 重拉三源字典。
  // 字段值全在 React state，重拉只回填下拉选项不冲掉编辑中输入。
  const [sourcesTick, setSourcesTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setSourcesLoading(true);
    setSourcesError(false);
    let failed = false;
    const markFail = () => {
      failed = true;
    };
    // 各源自带 catch→空数组（错误不阻塞其余来源，也保证 Promise.all 必落定——
    // 规约 5：错误终态不停在永久加载）
    Promise.all([
      reportNamesListReportNames({ page: 1, pageSize: 200 })
        .then((r) => (Array.isArray(r?.items) ? r.items : []))
        .catch(markFail),
      inspectionDictionaryListStandards({ page: 1, pageSize: 200 })
        .then((r) => (Array.isArray(r?.items) ? r.items : []))
        .catch(markFail),
      inspectionDictionaryListParameters({
        // 全部参数（>500 条）一次拉齐，否则报告关联的高位编码参数(如 IP-0548..)被分页截断，勾不到。
        page: 1,
        pageSize: 1000,
      })
        .then((r) => (Array.isArray(r?.items) ? r.items : []))
        .catch(markFail),
    ]).then(([reportNameRows, standardRows, parameterRows]) => {
      if (!alive) return;
      setReportNames((reportNameRows ?? []) as InspectionReportName[]);
      setAllStandards((standardRows ?? []) as InspectionStandard[]);
      setAllParameters((parameterRows ?? []) as InspectionParameter[]);
      if (failed) setSourcesError(true);
      setSourcesLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [sourcesTick]);

  // 按报告名称加载关联标准（role=JUDGMENT / TESTING）
  useEffect(() => {
    if (!categoryCode) {
      setJudgmentStandardCodes(new Set());
      setTestingStandardCodes(new Set());
      return;
    }
    const load = async (role: InspectionStandardRole) => {
      try {
        const res = await reportNamesListReportNameStandardLinks({
          reportNameCode: categoryCode,
          role,
        });
        return new Set(res.items.map((i) => i.inspectionStandardCode));
      } catch {
        return new Set<string>();
      }
    };
    Promise.all([load("JUDGMENT"), load("TESTING")]).then(([j, t]) => {
      setJudgmentStandardCodes(j);
      setTestingStandardCodes(t);
    });
  }, [categoryCode]);

  // 按报告名称加载关联参数（未选标准时的默认可选集，避免展示全部参数）
  useEffect(() => {
    if (!categoryCode) {
      setReportParamCodes(new Set());
      return;
    }
    reportNamesListReportNameParameterLinks({ reportNameCode: categoryCode })
      .then((r) =>
        setReportParamCodes(new Set(r.items.map((i) => i.inspectionParameterCode))),
      )
      .catch(() => setReportParamCodes(new Set()));
  }, [categoryCode]);

  // 按选中标准加载关联参数
  useEffect(() => {
    const selected = [...judgmentBasis, ...testingBasis];
    if (selected.length === 0) {
      setSelectedParamCodes(new Set());
      return;
    }
    Promise.all(
      selected.map((code) =>
        inspectionDictionaryListStandardParameterLinks({ inspectionStandardCode: code })
          .then((r) => r.items)
          .catch(() => [] as StandardParameterLink[]),
      ),
    ).then((results) => {
      const set = new Set<string>();
      results.forEach((items) =>
        items.forEach((i) => set.add(i.inspectionParameterCode)),
      );
      setSelectedParamCodes(set);
    });
  }, [judgmentBasis, testingBasis]);

  // 打开时初始化
  useEffect(() => {
    if (!open) return;
    setContractId(initialValues?.contractId ?? "");
    setCategoryCode(initialValues?.categoryCode ?? "");
    setCommissionCode(initialValues?.commissionCode ?? "");
    setCommissionDate(
      initialValues?.commissionDate ?? new Date().toISOString().slice(0, 10),
    );
    setSamplingLocation(initialValues?.samplingLocation ?? "");
    setWitness(initialValues?.witness ?? "");
    setWitnessPhone(initialValues?.witnessPhone ?? "");
    setInspector(initialValues?.inspector ?? "");
    setInspectorPhone(initialValues?.inspectorPhone ?? "");
    setSampleSource(initialValues?.sampleSource ?? "施工送检");
    setTestCategory(initialValues?.testCategory ?? "委托检验");
    setRetestMode(initialValues?.retestMode ?? "none");
    setJudgmentBasis(initialValues?.judgmentBasis ?? []);
    setTestingBasis(initialValues?.testingBasis ?? []);
    setTestParameters(initialValues?.testParameters ?? []);
    setRemark(initialValues?.remark ?? "");
    setErrors({});
  }, [open, initialValues]);

  const judgmentCandidates = allStandards.filter((s) =>
    judgmentStandardCodes.has(s.code),
  );
  const testingCandidates = allStandards.filter((s) => testingStandardCodes.has(s.code));
  // 参数可选集优先级：选中标准的并集 > 报告名称关联参数 > 全部参数（都为空时兜底）
  const filteredParameters =
    selectedParamCodes.size > 0
      ? allParameters.filter((p) => selectedParamCodes.has(p.code))
      : reportParamCodes.size > 0
        ? allParameters.filter((p) => reportParamCodes.has(p.code))
        : allParameters;

  const toggleInList = (list: string[], value: string) =>
    list.includes(value) ? list.filter((c) => c !== value) : [...list, value];

  if (!open) return null;

  const contract = contracts.find((c) => c.id === contractId);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (!contractId) nextErrors.contractId = "receipts.form.errContract";
    if (!categoryCode) nextErrors.categoryCode = "receipts.form.errReportName";
    if (!commissionCode.trim())
      nextErrors.commissionCode = "receipts.form.errCommissionCode";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    onSubmit({
      id: initialValues?.id,
      contractId,
      categoryCode,
      commissionCode: commissionCode.trim(),
      commissionDate,
      projectName: contract?.projectName ?? "",
      clientUnit: contract?.clientUnit ?? "",
      buildingUnit: contract?.buildingUnit,
      supervisorUnit: contract?.supervisorUnit,
      constructionUnit: contract?.constructionUnit,
      witnessUnit: contract?.witnessUnit,
      samplingLocation: samplingLocation.trim() || undefined,
      witness: witness.trim() || undefined,
      witnessPhone: witnessPhone.trim() || undefined,
      inspector: inspector.trim() || undefined,
      inspectorPhone: inspectorPhone.trim() || undefined,
      // || 而非 ??：displayName 空串（saas 无显示名，aspnetcore SSO 落地如此）时
      // 必须回退 username——?? 兜不住空串，会把 "" 写进收样单（2026-09-23）
      receivedBy: currentUser?.displayName || currentUser?.username || "",
      sampleSource,
      testCategory,
      retestMode,
      judgmentBasis: judgmentBasis.length > 0 ? judgmentBasis : undefined,
      testingBasis: testingBasis.length > 0 ? testingBasis : undefined,
      testParameters: testParameters.length > 0 ? testParameters : undefined,
      remark: remark.trim() || undefined,
    });
  };

  const standardCheckboxGrid = (
    list: string[],
    setter: (v: string[]) => void,
    candidates: InspectionStandard[],
  ) => (
    <div className="grid grid-cols-2 gap-1 max-h-32 overflow-y-auto border rounded p-2 bg-gray-50">
      {candidates.length === 0 && (
        <span className="text-xs text-gray-400">
          {t("receipts.form.noLinkedStandards")}
        </span>
      )}
      {candidates.map((s) => (
        <label key={s.code} className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            value={s.code}
            checked={list.includes(s.code)}
            onChange={(e) => setter(toggleInList(list, e.target.value))}
          />
          <span>
            {s.code} {s.name}
          </span>
        </label>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-40 p-4">
      <div
        className={`bg-white shadow-xl w-full flex flex-col ${
          maximized
            ? "h-full max-h-full max-w-none rounded-none"
            : "rounded-lg max-w-3xl max-h-[94vh]"
        }`}
      >
        <header className="flex items-center justify-between px-5 py-3 border-b">
          <h2 className="text-base font-semibold">
            {mode === "create"
              ? t("receipts.form.createTitle")
              : t("receipts.form.editTitle")}
          </h2>
          {/* 刷新钮：重拉报告名称/标准/参数三源字典（只回填下拉选项，
              表单输入值全在 state 不受影响；加载期间禁用防连点） */}
          <DialogHeaderActions
            onClose={onCancel}
            maximized={maximized}
            onToggleMaximize={toggleMaximize}
            onRefresh={() => setSourcesTick((t) => t + 1)}
            refreshDisabled={sourcesLoading}
          />
        </header>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto">
            {/* REQ-2026-040 T7 R5：三源任一失败错误条（先于加载门控渲染，不阻塞表单可用） */}
            {sourcesError && (
              <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
                {t("receipts.form.sourcesError")}
              </div>
            )}
            {/* REQ-2026-040 T5：来源加载期间弹窗体数据区行内加载中；
                标题/关闭/取消按钮在门控之外保持可交互 */}
            {sourcesLoading ? (
              <p className="py-8 text-center">
                <InlineLoading />
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.contract")}
                    </label>
                    {/* 合同来源（store）加载期间下拉区行内加载中（REQ-2026-040 T5） */}
                    {contractsLoading ? (
                      <p className="py-1.5">
                        <InlineLoading />
                      </p>
                    ) : (
                      <select
                        aria-label={t("receipts.form.contract")}
                        value={contractId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setContractId(id);
                          // 2026-12-12 用户裁定：选合同后见证人/见证人电话/送检人/
                          // 送检人电话按合同内容预填（仍可手改）
                          const c = contracts.find((x) => x.id === id);
                          if (c) {
                            setWitness(c.witness ?? "");
                            setWitnessPhone(c.witnessPhone ?? "");
                            setInspector(c.inspectionPerson ?? "");
                            setInspectorPhone(c.inspectionPhone ?? "");
                          }
                        }}
                        disabled={mode === "edit"}
                        className="w-full border rounded px-2 py-1.5 text-sm disabled:bg-gray-100"
                      >
                        <option value="">{t("receipts.form.selectContract")}</option>
                        {contracts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.contractCode}
                            {pickI18n(c.projectName, c.projectNameI18n, locale)}
                          </option>
                        ))}
                      </select>
                    )}
                    {errors.contractId && (
                      <p className="text-xs text-red-500 mt-0.5">
                        {t(errors.contractId)}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.reportName")}
                    </label>
                    <select
                      aria-label={t("receipts.form.reportName")}
                      value={categoryCode}
                      onChange={(e) => {
                        setCategoryCode(e.target.value);
                        setJudgmentBasis([]);
                        setTestingBasis([]);
                        setTestParameters([]);
                      }}
                      disabled={mode === "edit"}
                      className="w-full border rounded px-2 py-1.5 text-sm disabled:bg-gray-100"
                    >
                      <option value="">{t("receipts.form.selectReportName")}</option>
                      {reportNames.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    {errors.categoryCode && (
                      <p className="text-xs text-red-500 mt-0.5">
                        {t(errors.categoryCode)}
                      </p>
                    )}
                  </div>
                </div>

                {contract && (
                  <div className="grid grid-cols-2 gap-3 text-xs text-gray-600 bg-gray-50 border rounded p-3">
                    <div>
                      {t("receipts.form.projectName")}
                      {pickI18n(contract.projectName, contract.projectNameI18n, locale)}
                    </div>
                    <div>
                      {t("receipts.form.clientUnit")}
                      {pickI18n(contract.clientUnit, contract.clientUnitI18n, locale) ??
                        "—"}
                    </div>
                    <div>
                      {t("receipts.form.buildingUnit")}
                      {pickI18n(
                        contract.buildingUnit,
                        contract.buildingUnitI18n,
                        locale,
                      ) ?? "—"}
                    </div>
                    <div>
                      {t("receipts.form.supervisorUnit")}
                      {pickI18n(
                        contract.supervisorUnit,
                        contract.supervisorUnitI18n,
                        locale,
                      ) ?? "—"}
                    </div>
                    <div>
                      {t("receipts.form.constructionUnit")}
                      {pickI18n(
                        contract.constructionUnit,
                        contract.constructionUnitI18n,
                        locale,
                      ) ?? "—"}
                    </div>
                    <div>
                      {t("receipts.form.witnessUnit")}
                      {pickI18n(contract.witnessUnit, contract.witnessUnitI18n, locale) ??
                        "—"}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.commissionCode")}
                    </label>
                    <input
                      value={commissionCode}
                      onChange={(e) => setCommissionCode(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                      placeholder={t("receipts.form.commissionCodePlaceholder")}
                    />
                    {errors.commissionCode && (
                      <p className="text-xs text-red-500 mt-0.5">
                        {t(errors.commissionCode)}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.commissionDate")}
                    </label>
                    <input
                      type="date"
                      value={commissionDate}
                      onChange={(e) => setCommissionDate(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.sampleSource")}
                    </label>
                    <select
                      value={sampleSource}
                      onChange={(e) => setSampleSource(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    >
                      {SAMPLE_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {t(SAMPLE_SOURCE_LABEL_KEYS[s] ?? s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.testCategory")}
                    </label>
                    <select
                      value={testCategory}
                      onChange={(e) => setTestCategory(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    >
                      {TEST_CATEGORIES.map((s) => (
                        <option key={s} value={s}>
                          {t(TEST_CATEGORY_LABEL_KEYS[s] ?? s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    {/* 复验方式（2026-11-11 用户裁定「增加复验」）：值域=RetestMode 契约枚举，
                    double 时录入/详情侧界面 config 翻倍（rows/count ×2，2026-11-20 收敛批） */}
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.retestMode")}
                    </label>
                    <select
                      aria-label={t("receipts.form.retestMode")}
                      value={retestMode}
                      onChange={(e) => setRetestMode(e.target.value as RetestMode)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    >
                      {Object.keys(RETEST_MODE_LABELS).map((v) => (
                        <option key={v} value={v}>
                          {retestModeLabel(v, t)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    {/* 取样地点（2026-12-12 用户裁定：与复验方式同行，即本栅格第 4 格 */}
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.samplingLocation")}
                    </label>
                    <input
                      aria-label={t("receipts.form.samplingLocation")}
                      value={samplingLocation}
                      onChange={(e) => setSamplingLocation(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.witness")}
                    </label>
                    <input
                      aria-label={t("receipts.form.witness")}
                      value={witness}
                      onChange={(e) => setWitness(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.witnessPhone")}
                    </label>
                    <input
                      aria-label={t("receipts.form.witnessPhone")}
                      value={witnessPhone}
                      onChange={(e) => setWitnessPhone(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.inspector")}
                    </label>
                    <input
                      aria-label={t("receipts.form.inspector")}
                      value={inspector}
                      onChange={(e) => setInspector(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("receipts.form.inspectorPhone")}
                    </label>
                    <input
                      aria-label={t("receipts.form.inspectorPhone")}
                      value={inspectorPhone}
                      onChange={(e) => setInspectorPhone(e.target.value)}
                      className="w-full border rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    {t("receipts.form.judgmentBasis")}
                  </label>
                  {standardCheckboxGrid(
                    judgmentBasis,
                    setJudgmentBasis,
                    judgmentCandidates,
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    {t("receipts.form.testingBasis")}
                  </label>
                  {standardCheckboxGrid(testingBasis, setTestingBasis, testingCandidates)}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    {t("receipts.form.testParameters")}
                    {selectedParamCodes.size === 0
                      ? reportParamCodes.size > 0
                        ? t("receipts.form.paramHintReport")
                        : t("receipts.form.paramHintAll")
                      : ""}
                  </label>
                  <div className="grid grid-cols-2 gap-1 max-h-32 overflow-y-auto border rounded p-2 bg-gray-50">
                    {filteredParameters.length === 0 && (
                      <span className="text-xs text-gray-400">
                        {t("receipts.form.noParams")}
                      </span>
                    )}
                    {filteredParameters.map((p) => (
                      <label key={p.code} className="flex items-center gap-1 text-xs">
                        <input
                          type="checkbox"
                          value={p.code}
                          checked={testParameters.includes(p.code)}
                          onChange={(e) =>
                            setTestParameters(
                              toggleInList(testParameters, e.target.value),
                            )
                          }
                        />
                        <span>
                          {p.name}
                          {p.unit ? `（${p.unit}）` : ""}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    {t("receipts.form.remark")}
                  </label>
                  <input
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    className="w-full border rounded px-2 py-1.5 text-sm"
                  />
                </div>

                {mode === "edit" && initialValues?.id && (
                  <div className="border-t pt-3">
                    <SampleManagerModal
                      inline
                      receipt={initialValues as SampleReceipt}
                      onClose={() => {}}
                    />
                  </div>
                )}
              </>
            )}
          </div>
          <footer className="flex items-center justify-end gap-2 px-5 py-3 border-t bg-gray-50">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-1.5 text-sm border rounded hover:bg-gray-100"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? t("receipts.form.saving") : t("receipts.form.save")}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}

export default ReceiptFormModal;
