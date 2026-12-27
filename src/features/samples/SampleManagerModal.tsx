import { useCallback, useEffect, useState } from "react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { InlineLoading } from "@/components/app/inline-loading";
import type { InspectionReportName, Sample, SampleReceipt } from "@/api/endpoints/model";
import {
  catalogListBrands,
  catalogListGrades,
  catalogListModels,
  catalogListSpecs,
} from "@/api/endpoints/inspection-catalog/inspection-catalog";
import {
  reportNamesListObjectReportNameLinks,
  reportNamesListReportNames,
} from "@/api/endpoints/report-names/report-names";
import {
  samplesCreateSample,
  samplesDeleteSample,
  samplesListSamples,
  samplesUpdateSample,
} from "@/api/endpoints/samples/samples";
import { useReportNameInterfaces } from "@/features/data-entry/models/reportNameInterface";
import { parseFormSchema } from "@/features/data-entry/models/schema";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";

interface Props {
  receipt: SampleReceipt;
  onClose: () => void;
  /** 只读模式（非接样阶段查看） */
  readOnly?: boolean;
  /** 内嵌模式：不渲染外层全屏遮罩，直接作为区块嵌入（如编辑接样单）。 */
  inline?: boolean;
}

interface DictOptions {
  models: string[];
  specifications: string[];
  grades: string[];
  brands: string[];
}

/**
 * 型号/规格/等级/牌号：select 下拉（2026-11-14 用户裁定「都用下拉框选择」）。
 * 渲染层空占位「——」首项（value=""，2026-11-15 人裁：——不入字典/种子）；
 * 既有样品值不在码表时追加「当前值」项显示（不静默清值）。
 */
function DictSelect({
  label,
  value,
  options,
  loading = false,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  /** 码表来源加载中——下拉区显示行内「加载中...」（REQ-2026-040 T5） */
  loading?: boolean;
  onChange: (v: string) => void;
}) {
  const known = options.includes(value);
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {loading ? (
        <InlineLoading />
      ) : (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full border rounded px-2 py-1.5"
        >
          <option value="">——</option>
          {!known && value !== "" && <option value={value}>{value}</option>}
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
    </label>
  );
}

const emptyForm = {
  sampleCode: "",
  sampleName: "",
  model: "",
  specification: "",
  grade: "",
  brand: "",
  manufacturer: "",
  structuralPart: "",
  representQuantity: "",
  sampleQuantity: "",
  batchNumber: "",
  supplyUnit: "",
  arrivalDate: "",
  samplingDate: "",
  remark: "",
};

/** 样品管理（归属接样单）——新建/编辑样品时体现报告类别的扩展属性，
 * 型号/规格/等级/牌号可输入可选择（选项来自对应码表，按报告类别过滤）。
 */
export function SampleManagerModal({ receipt, onClose, readOnly, inline }: Props) {
  const { t } = useI18n();
  const [category, setCategory] = useState<InspectionReportName | null>(null);
  // 标题栏拖拽（2026-11-18 用户需求）——外层主弹窗 + 内层新建/编辑样品弹窗各一份；
  // inline 嵌入形态不参与拖拽。最大化/恢复（2026-11-27 用户需求）两弹窗独立状态。
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);
  const { panelStyle: formDragStyle, onHeaderPointerDown: formHeaderPointerDown } =
    useDialogDrag();
  const {
    maximized: formMaximized,
    toggleMaximize: toggleFormMaximize,
    panelStyle: formPanelStyle,
  } = useDialogMaximize(formDragStyle);
  const [dicts, setDicts] = useState<DictOptions>({
    models: [],
    specifications: [],
    grades: [],
    brands: [],
  });
  const [samples, setSamples] = useState<Sample[]>([]);
  // REQ-2026-040 T5：加载态初始 true（fetch 开始前不闪「暂无样品」空态）；
  // 表体按 loading 真值门控（refetch 期间旧样品行不可见）。
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // 码表来源（型号/规格/等级/牌号四字典）加载中——字典下拉区行内加载中
  const [dictsLoading, setDictsLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Sample | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [ext, setExt] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Sample | null>(null);
  const [deleting, setDeleting] = useState(false);
  // 刷新钮（2026-11-27 统一对话框头三钮全量覆盖）：主弹窗 bump 重拉样品+类别+四码表；
  // 内层表单刷新=按当前 openCreate/openEdit 重新初始化（重置表单值）
  const [mainReloadTick, setMainReloadTick] = useState(0);

  const fetchSamples = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await samplesListSamples({
        receiptId: receipt.id,
        page: 1,
        pageSize: 100,
      });
      setSamples(res.items);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "loadFailed");
    } finally {
      setLoading(false);
    }
  }, [receipt.id]);

  useEffect(() => {
    let alive = true;
    fetchSamples();
    // REQ-2026-040 T5 fix round 1：换类别 refetch 开头先回加载态——门控写 loading
    // 真值，refetch 期间上一类别旧字典选项不可见（REQ §3-2）
    setDictsLoading(true);
    // 报告类别（决定扩展属性）+ 四个码表（供组合框选项）
    reportNamesListReportNames({ page: 1, pageSize: 200 })
      .then((res) => {
        if (!alive) return;
        setCategory(res.items?.find((r) => r.code === receipt.categoryCode) ?? null);
      })
      .catch(() => {
        if (!alive) return;
        setCategory(null);
      });
    // 旧实现按 categoryCode 过滤码表是后端忽略的 no-op（契约参数是 inspectionObjectCode，
    // 语义也不同），迁移后不过滤、拉全量码表；跨对象重名去重保序。
    const toNames = (items: { name?: string }[]): string[] => {
      const seen = new Set<string>();
      for (const i of items) {
        if (i.name) seen.add(i.name);
      }
      return [...seen];
    };
    // 2026-12-12 用户裁定：四码表选项按检测报告过滤——报告→关联检测项目
    // （links/object）→ catalog 行 inspectionObjectCode ∈ 关联集（契约参数正统语义）。
    // links 拉取失败退化全量（null=不过滤）；成功但空集=空选项（该报告无关联项目，
    // 过滤语义如实呈现）。
    Promise.all([
      catalogListModels({ page: 1, pageSize: 200 }).catch(() => ({
        items: [] as never[],
      })),
      catalogListSpecs({ page: 1, pageSize: 200 }).catch(() => ({
        items: [] as never[],
      })),
      catalogListGrades({ page: 1, pageSize: 200 }).catch(() => ({
        items: [] as never[],
      })),
      catalogListBrands({ page: 1, pageSize: 200 }).catch(() => ({
        items: [] as never[],
      })),
      reportNamesListObjectReportNameLinks({
        reportNameCode: receipt.categoryCode,
      }).catch(() => null),
    ]).then(([models, specifications, grades, brands, links]) => {
      // alive guard：卸载/换类别后乱序 resolve 不得覆盖新一轮数据（fix round 1）
      if (!alive) return;
      const linked = links
        ? new Set(
            (links.items ?? [])
              .map((l) => l.inspectionObjectCode)
              .filter((c): c is string => !!c),
          )
        : null;
      const byLinks = <T extends { inspectionObjectCode?: string }>(
        items: T[] | undefined,
      ): T[] =>
        linked
          ? (items ?? []).filter(
              (i) => !!i.inspectionObjectCode && linked.has(i.inspectionObjectCode),
            )
          : (items ?? []);
      setDicts({
        models: toNames(byLinks(models.items)),
        specifications: toNames(byLinks(specifications.items)),
        grades: toNames(byLinks(grades.items)),
        brands: toNames(byLinks(brands.items)),
      });
      // 四码表落定即解除下拉区门控（错误也算落定——规约 5：不停在永久加载）
      setDictsLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [fetchSamples, receipt.categoryCode, mainReloadTick]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      sampleCode: `${receipt.commissionCode}-S${samples.length + 1}`,
    });
    // 扩展属性缺省值（schema defaultValue，如混凝土养护条件=自然养护）
    const extDefaults: Record<string, string> = {};
    for (const f of extDefs) {
      if (typeof f.defaultValue === "string") extDefaults[f.field] = f.defaultValue;
    }
    setExt(extDefaults);
    setFormOpen(true);
  };

  const openEdit = (s: Sample) => {
    setEditing(s);
    setForm({
      sampleCode: s.sampleCode,
      sampleName: s.sampleName ?? "",
      model: s.model ?? "",
      specification: s.specification ?? "",
      grade: s.grade ?? "",
      brand: s.brand ?? "",
      manufacturer: s.manufacturer ?? "",
      structuralPart: s.structuralPart ?? "",
      representQuantity: s.representQuantity ?? "",
      sampleQuantity: s.sampleQuantity ?? "",
      batchNumber: s.batchNumber ?? "",
      supplyUnit: s.supplyUnit ?? "",
      arrivalDate: s.arrivalDate ?? "",
      samplingDate: s.samplingDate ?? "",
      remark: s.remark ?? "",
    });
    setExt({ ...(s.ext ?? {}) });
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!form.sampleCode.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form, ext, receiptId: receipt.id };
      if (editing) {
        await samplesUpdateSample(editing.id, payload);
      } else {
        await samplesCreateSample(payload);
      }
      setFormOpen(false);
      await fetchSamples();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      setError(msg ?? "saveFailed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await samplesDeleteSample(deleteTarget.id);
      setDeleteTarget(null);
      await fetchSamples();
    } finally {
      setDeleting(false);
    }
  };

  // 样品扩展属性界面（2026-11-10）：ext_fields 退役，字段由报告名称界面 schema 承载
  const rnInterfaceBundle = useReportNameInterfaces();
  const extDefs =
    parseFormSchema(rnInterfaceBundle.configFor(receipt.categoryCode))?.fields ?? [];

  return (
    <div
      className={
        inline
          ? "border rounded bg-gray-50"
          : "fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      }
      role="dialog"
      aria-modal="true"
    >
      <div
        style={inline ? undefined : panelStyle}
        className={
          inline
            ? "w-full"
            : maximized
              ? "bg-white shadow-xl w-full h-full max-h-full max-w-none flex flex-col"
              : "bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col"
        }
      >
        <div
          onPointerDown={inline ? undefined : onHeaderPointerDown}
          className="flex items-center justify-between px-5 py-3 border-b cursor-move select-none shrink-0"
        >
          <div>
            <h3 className="text-base font-semibold">
              {t("samples.manager.title", { code: receipt.commissionCode })}
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {t("samples.manager.reportCategory", {
                name: category?.name ?? receipt.categoryCode,
              })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!readOnly && (
              <button
                type="button"
                onClick={openCreate}
                className="px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
              >
                {t("samples.manager.form.create")}
              </button>
            )}
            {!inline && (
              <DialogHeaderActions
                onClose={onClose}
                maximized={maximized}
                onToggleMaximize={toggleMaximize}
                onRefresh={() => setMainReloadTick((t) => t + 1)}
              />
            )}
          </div>
        </div>

        <div className="p-5 space-y-3 text-sm flex-1 min-h-0 overflow-y-auto">
          {error && (
            <div role="alert" className="text-red-600 bg-red-50 p-2 rounded">
              {error === "loadFailed"
                ? t("common.loadFailed")
                : error === "saveFailed"
                  ? t("samples.manager.saveFailed")
                  : error}
            </div>
          )}

          <table className="w-full text-sm border rounded overflow-hidden">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-3 py-2 text-left">{t("samples.col.code")}</th>
                <th className="px-3 py-2 text-left min-w-32">
                  {t("samples.col.specGroup")}
                </th>
                <th className="px-3 py-2 text-left min-w-28">
                  {t("samples.col.manufacturer")}
                </th>
                <th className="px-3 py-2 text-left min-w-24">
                  {t("samples.col.structuralPart")}
                </th>
                <th className="px-3 py-2 text-left min-w-20">
                  {t("samples.col.representQuantity")}
                </th>
                {!readOnly && (
                  <th className="px-3 py-2 text-right">{t("common.actions")}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {/* REQ-2026-040 T5：门控写 loading 真值——首载与 refetch 期间旧行不可见 */}
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center">
                    <InlineLoading />
                  </td>
                </tr>
              ) : samples.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-gray-400">
                    {t("samples.manager.empty")}
                  </td>
                </tr>
              ) : (
                samples.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="px-3 py-2">{s.sampleCode}</td>
                    <td className="px-3 py-2">
                      <div>
                        {[s.model, s.specification, s.grade, s.brand]
                          .filter(Boolean)
                          .join(" / ") || "—"}
                      </div>
                    </td>
                    <td className="px-3 py-2">{s.manufacturer ?? "—"}</td>
                    <td className="px-3 py-2">{s.structuralPart ?? "—"}</td>
                    <td className="px-3 py-2">{s.representQuantity ?? "—"}</td>
                    {!readOnly && (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="px-2 py-1 text-blue-600 hover:underline"
                        >
                          {t("common.edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="px-2 py-1 text-red-600 hover:underline"
                        >
                          {t("common.delete")}
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {formOpen && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div
              style={formPanelStyle}
              className={`bg-white shadow-xl w-full overflow-y-auto ${
                formMaximized
                  ? "h-full max-h-full max-w-none rounded-none"
                  : "rounded-lg max-w-2xl max-h-[90vh]"
              }`}
            >
              <div
                onPointerDown={formHeaderPointerDown}
                className="flex items-center justify-between px-5 py-3 border-b cursor-move select-none"
              >
                <h3 className="text-lg font-semibold">
                  {editing
                    ? t("samples.manager.form.edit")
                    : t("samples.manager.form.create")}
                </h3>
                <DialogHeaderActions
                  onClose={() => setFormOpen(false)}
                  maximized={formMaximized}
                  onToggleMaximize={toggleFormMaximize}
                  onRefresh={() => (editing ? openEdit(editing) : openCreate())}
                />
              </div>
              <div className="p-5 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.code")}
                    </label>
                    <input
                      value={form.sampleCode}
                      onChange={(e) => setForm({ ...form, sampleCode: e.target.value })}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.name")}
                    </label>
                    <input
                      value={form.sampleName}
                      onChange={(e) => setForm({ ...form, sampleName: e.target.value })}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {/* 2026-11-14 用户裁定：排版按 规格→型号→等级→牌号；
                      2026-12-12 用户裁定推翻换位：型号→规格→等级→牌号 */}
                  <DictSelect
                    label={t("sample.field.model")}
                    value={form.model}
                    options={dicts.models}
                    loading={dictsLoading}
                    onChange={(v) => setForm({ ...form, model: v })}
                  />
                  <DictSelect
                    label={t("sample.field.specification")}
                    value={form.specification}
                    options={dicts.specifications}
                    loading={dictsLoading}
                    onChange={(v) => setForm({ ...form, specification: v })}
                  />
                  <DictSelect
                    label={t("sample.field.grade")}
                    value={form.grade}
                    options={dicts.grades}
                    loading={dictsLoading}
                    onChange={(v) => setForm({ ...form, grade: v })}
                  />
                  <DictSelect
                    label={t("sample.field.brand")}
                    value={form.brand}
                    options={dicts.brands}
                    loading={dictsLoading}
                    onChange={(v) => setForm({ ...form, brand: v })}
                  />
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.manufacturer")}
                    </label>
                    <input
                      value={form.manufacturer}
                      onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                      placeholder={t("sample.field.manufacturerPlaceholder")}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.structuralPart")}
                    </label>
                    <input
                      value={form.structuralPart}
                      onChange={(e) =>
                        setForm({ ...form, structuralPart: e.target.value })
                      }
                      placeholder={t("sample.field.structuralPartPlaceholder")}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.representQuantity")}
                    </label>
                    <input
                      value={form.representQuantity}
                      onChange={(e) =>
                        setForm({ ...form, representQuantity: e.target.value })
                      }
                      placeholder={t("sample.field.representQuantityPlaceholder")}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.sampleQuantity")}
                    </label>
                    <input
                      value={form.sampleQuantity}
                      onChange={(e) =>
                        setForm({ ...form, sampleQuantity: e.target.value })
                      }
                      placeholder={t("sample.field.sampleQuantityPlaceholder")}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.batchNumber")}
                    </label>
                    <input
                      value={form.batchNumber}
                      onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                      placeholder={t("sample.field.batchNumberPlaceholder")}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.supplyUnit")}
                    </label>
                    <input
                      value={form.supplyUnit}
                      onChange={(e) => setForm({ ...form, supplyUnit: e.target.value })}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.arrivalDate")}
                    </label>
                    <input
                      type="date"
                      value={form.arrivalDate}
                      onChange={(e) => setForm({ ...form, arrivalDate: e.target.value })}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.samplingDate")}
                    </label>
                    <input
                      type="date"
                      value={form.samplingDate}
                      onChange={(e) => setForm({ ...form, samplingDate: e.target.value })}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {t("sample.field.remark")}
                    </label>
                    <input
                      value={form.remark}
                      onChange={(e) => setForm({ ...form, remark: e.target.value })}
                      className="w-full border rounded px-2 py-1.5"
                    />
                  </div>
                </div>

                {/* REQ-2026-040 T5：界面 schema 源加载期间扩展属性区行内加载中，不静默空渲染 */}
                {rnInterfaceBundle.loading ? (
                  <div className="border-t pt-3">
                    <p>
                      <InlineLoading className="text-xs text-gray-400" />
                    </p>
                  </div>
                ) : (
                  extDefs.length > 0 && (
                    <div className="border-t pt-3">
                      <p className="text-xs font-semibold text-gray-700 mb-2">
                        {t("samples.manager.extTitle", {
                          name: category?.name ?? "",
                        })}
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        {extDefs.map((f) => (
                          <div key={f.field}>
                            <label className="block text-xs font-medium text-gray-600 mb-1">
                              {f.label}
                            </label>
                            {f.type === "select" && (f.options ?? []).length > 0 ? (
                              <select
                                value={ext[f.field] ?? ""}
                                onChange={(e) =>
                                  setExt({ ...ext, [f.field]: e.target.value })
                                }
                                className="w-full border rounded px-2 py-1.5"
                              >
                                <option value="">—</option>
                                {(f.options ?? []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                value={ext[f.field] ?? ""}
                                onChange={(e) =>
                                  setExt({ ...ext, [f.field]: e.target.value })
                                }
                                className="w-full border rounded px-2 py-1.5"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>
              <div className="flex justify-end gap-2 px-5 py-3 border-t bg-gray-50">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm border rounded hover:bg-gray-100"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || !form.sampleCode.trim()}
                  className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? t("receipts.form.saving") : t("common.save")}
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          open={deleteTarget !== null}
          title={t("samples.deleteTitle")}
          message={t("samples.manager.deleteConfirm", {
            name: deleteTarget?.sampleCode ?? "",
          })}
          confirmText={t("common.confirm")}
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </div>
  );
}

export default SampleManagerModal;
