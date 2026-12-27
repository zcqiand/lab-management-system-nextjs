"use client";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/app/page-loading";
// REF src/features/inspection-capability/ReportNameList.tsx 移植。
// TSOT Phase C2：legacy apiClient/API_ROUTES 全部替换为 orval 生成函数；
// 报告名称按 code 寻址（契约 /api/report-names/{code}，不再用行 id）。
import {
  reportNamesCreateReportName,
  reportNamesDeleteReportName,
  reportNamesListReportNameParameterLinks,
  reportNamesListReportNameStandardLinks,
  reportNamesListReportNames,
  reportNamesUpdateReportName,
} from "@/api/endpoints/report-names/report-names";
import { paramInterfacesListParamInterfaceLinks } from "@/api/endpoints/param-interfaces/param-interfaces";
import {
  inspectionDictionaryListParameters,
  inspectionDictionaryListStandardParameterLinks,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import { calculationMethodsListCalculationMethods } from "@/api/endpoints/calculation-methods/calculation-methods";
import { technicalRequirementsListTechnicalRequirements } from "@/api/endpoints/technical-requirements/technical-requirements";
import type {
  CalculationMethod,
  CreateInspectionReportNameRequest,
  InspectionParameter,
  InspectionReportName,
  ParamInterfaceLink,
  ReportNameParameterLink,
  ReportNameStandardLink,
  StandardParameterLink,
  TechnicalRequirement,
  UpdateInspectionReportNameRequest,
} from "@/api/endpoints/model";
import { AssociationManager } from "./AssociationManager";
import { ReportNamePreviewModal } from "./ReportNamePreviewModal";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";

type ReportName = InspectionReportName;

const PAGE_SIZE = 50;
/** 拉全量关联用的大页（当前量级：557 标准 / 1836 参数 / 1133 参数主表）。 */
const BIG_PAGE = 10000;

type TabKey = "basic" | "objects" | "standards" | "parameters";

const emptyForm = {
  code: "",
  name: "",
  fullName: "",
  templatePath: "",
  description: "",
  sortOrder: "0",
};

const TAB_LABELS: Record<TabKey, string> = {
  basic: "iface.tab.basic",
  objects: "cap.tab.assocObject",
  standards: "cap.tab.assocStandard",
  parameters: "cap.tab.assocParameter",
};

const TAB_ORDER: TabKey[] = ["basic", "objects", "standards", "parameters"];

/** 逐参数配置判定（2026-11-29 人批口径 v2；2026-11-30 口径 v3 三修——通用行指向
 * 具体卡算配置完成，起因=RN-105-1 误报「缺专属卡 1」）：
 * ①专属卡（report 级 param_interface_link）→ 齐；
 * ②通用行指向具体卡（reportNameCode 空 + paramInterfaceCode≠default）→ 齐
 *   （配置过的通用卡绑定，非 default 兜底）；
 * ③无①②但有计算方法 → 运行时落 default 兜底卡，「缺专属卡」；
 * ④无卡无计算方法但标准导入过（standard_parameters ∪ tech_requirements 有行）
 *   → 判定真不需要计算方法，齐；
 * ⑤无任何导入痕迹 → 「缺导入」。 */
export type ParamCardVerdict =
  "specific" | "generic-card" | "default-card" | "calc-not-needed" | "not-imported";
export function classifyParam(
  hasSpecificCard: boolean,
  hasGenericSpecificCard: boolean,
  hasCalcMethod: boolean,
  hasImportTrace: boolean,
): ParamCardVerdict {
  if (hasSpecificCard) return "specific";
  if (hasGenericSpecificCard) return "generic-card";
  if (hasCalcMethod) return "default-card";
  if (hasImportTrace) return "calc-not-needed";
  return "not-imported";
}

/** 报告级完成度：参数挂链 >0、无「缺导入」/「缺专属卡」参数、模板路径非空。
 * loaded=false 表示关联数据未载入，返回等待态。
 * （批R23「参数界面 X/Y」徽标 2026-11-30 退役，用户裁定「不要了，没有意义」。） */
export function completenessOf(
  params: string[],
  verdicts: ParamCardVerdict[],
  templatePath: string | null | undefined,
  loaded: boolean,
  t: (key: string, params?: Record<string, string | number>) => string,
): { complete: boolean; missing: string[]; pending: boolean } {
  if (!loaded) return { complete: false, missing: [], pending: true };
  const notImported = verdicts.filter((v) => v === "not-imported").length;
  const defaultCard = verdicts.filter((v) => v === "default-card").length;
  const missing: string[] = [];
  if (params.length === 0) missing.push(t("reportName.missing.noParams"));
  if (notImported > 0)
    missing.push(t("reportName.missing.missingImport", { count: notImported }));
  if (defaultCard > 0)
    missing.push(t("reportName.missing.noDedicatedCard", { count: defaultCard }));
  if (!templatePath) missing.push(t("reportName.missing.noTemplate"));
  return { complete: missing.length === 0, missing, pending: false };
}

/** 聚合单元格：逗号分隔展示，超过 LIMIT 条截断，完整清单放 title。
 * 批R22（2026-11-26 用户报告）：「等 N 项」徽标独立元素（shrink-0 不收缩 +
 * whitespace-nowrap），截断只作用于清单本体——旧实现徽标拼进截断文本自身，
 * max-w-md truncate 把徽标一并 CSS 省略掉（长编码清单「等 15 项」不可见）。 */
const AGG_LIMIT = 5;
function AggregateList({ items, emptyText }: { items: string[]; emptyText: string }) {
  const { t } = useI18n();
  if (items.length === 0) return <span className="text-gray-400">{emptyText}</span>;
  const shown = items.slice(0, AGG_LIMIT);
  const rest = items.length - shown.length;
  const sep = t("list.separator");
  return (
    <span title={items.join(sep)} className="flex max-w-md items-baseline">
      <span className="min-w-0 truncate">{shown.join(sep)}</span>
      {rest > 0 && (
        <span className="ml-1 shrink-0 whitespace-nowrap text-gray-500">
          {t("list.moreBadge", { total: items.length })}
        </span>
      )}
    </span>
  );
}

export function ReportNameList() {
  const { t } = useI18n();
  const [rows, setRows] = useState<ReportName[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  // 编辑弹窗标题栏拖拽（2026-11-18 用户需求）+ 最大化/恢复（2026-11-27 用户需求）
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);
  // 编辑中的报告名称 code（契约按 code 寻址；新建后暂存 code 让关联页签立即可用）
  const [editId, setEditId] = useState<string | null>(null);
  const [savedCode, setSavedCode] = useState<string | null>(null); // 用于关联页签
  const [activeTab, setActiveTab] = useState<TabKey>("basic");
  const [form, setForm] = useState<Record<string, string>>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  // REQ-2026-040：列表加载失败错误（错误条先于加载门控渲染；错误不算数据，加载态随之结束）
  const [loadError, setLoadError] = useState<string | null>(null);
  // 聚合列数据：报告名称 → 标准编码集 / 参数编码集，以及参数编码→名称
  const [stdByRn, setStdByRn] = useState<Record<string, string[]>>({});
  const [paramByRn, setParamByRn] = useState<Record<string, string[]>>({});
  const [paramNameByCode, setParamNameByCode] = useState<Record<string, string>>({});
  // 界面预览（2026-11-17：样品界面 + 参数界面两段堆叠，M06.F09.I02）
  const [previewRow, setPreviewRow] = useState<ReportName | null>(null);
  // 完成度列等待态门控：关联数据载入完成（含空结果）后才判缺面，否则显示「…」
  const [assocLoaded, setAssocLoaded] = useState(false);
  // 口径 v2 数据面：有计算方法的参数集 / 标准导入过的参数集（标准参数链∪技术要求）
  const [calcParams, setCalcParams] = useState<Set<string>>(new Set());
  const [importedParams, setImportedParams] = useState<Set<string>>(new Set());
  // 报告专属卡 (reportNameCode|parameterCode) 对 + 通用具体卡参数集（口径 v3）
  const [specificCardPairs, setSpecificCardPairs] = useState<Set<string>>(new Set());
  const [genericCardParams, setGenericCardParams] = useState<Set<string>>(new Set());

  // rules 契约不切片（page/pageSize 仅回显、items 全量，家族语义「lab 不切片」）：
  // 取数一次拉全量（page:1+BIG_PAGE），翻页在客户端切片渲染，total=items.length。
  const load = () => {
    setLoading(true);
    setLoadError(null);
    reportNamesListReportNames({ page: 1, pageSize: BIG_PAGE })
      .then((res) => {
        const items = Array.isArray(res?.items) ? res.items : [];
        setRows(items);
        setTotal(items.length);
      })
      .catch((err: unknown) => {
        // REQ-2026-040 §2 裁定 3：错误时显示既有错误条，不得停在永久加载
        setRows([]);
        setTotal(0);
        setLoadError(
          (err as { response?: { data?: { message?: string } } })?.response?.data
            ?.message ?? "common.loadFailed",
        );
      })
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const loadAssociations = () => {
    Promise.all([
      reportNamesListReportNameStandardLinks(),
      reportNamesListReportNameParameterLinks(),
      inspectionDictionaryListParameters({ page: 1, pageSize: BIG_PAGE }),
      // 批R23：参数界面 link 全量（76 行量级），列内归并计数用
      paramInterfacesListParamInterfaceLinks(),
      // 口径 v2：计算方法 / 标准参数链 / 技术要求（导入痕迹判定用）
      calculationMethodsListCalculationMethods(),
      inspectionDictionaryListStandardParameterLinks(),
      technicalRequirementsListTechnicalRequirements(),
    ]).then(([stdRes, paramRes, paramMasterRes, piLinkRes, calcRes, spRes, trRes]) => {
      const stdMap: Record<string, string[]> = {};
      for (const link of (stdRes?.items ?? []) as ReportNameStandardLink[]) {
        const arr = stdMap[link.reportNameCode] ?? [];
        if (link.inspectionStandardCode && !arr.includes(link.inspectionStandardCode))
          arr.push(link.inspectionStandardCode);
        stdMap[link.reportNameCode ?? ""] = arr;
      }
      for (const k of Object.keys(stdMap)) stdMap[k]!.sort();
      setStdByRn(stdMap);

      const paramMap: Record<string, string[]> = {};
      for (const link of (paramRes?.items ?? []) as ReportNameParameterLink[]) {
        const arr = paramMap[link.reportNameCode] ?? [];
        if (!arr.includes(link.inspectionParameterCode))
          arr.push(link.inspectionParameterCode);
        paramMap[link.reportNameCode] = arr;
      }
      setParamByRn(paramMap);

      const nameMap: Record<string, string> = {};
      for (const p of (paramMasterRes?.items ?? []) as InspectionParameter[])
        nameMap[p.code] = p.name;
      setParamNameByCode(nameMap);

      // 口径 v3：专属卡对 / 通用具体卡参数集 / 计算方法参数集 / 导入痕迹参数集
      //（标准参数链∪技术要求；批R23「参数界面 X/Y」徽标 2026-11-30 退役）
      const piLinks = (piLinkRes?.items ?? []) as ParamInterfaceLink[];
      const pairs = new Set<string>();
      const genericCards = new Set<string>();
      for (const l of piLinks) {
        if (l.reportNameCode)
          pairs.add(`${l.reportNameCode}|${l.inspectionParameterCode}`);
        else if (l.paramInterfaceCode && l.paramInterfaceCode !== "default")
          genericCards.add(l.inspectionParameterCode);
      }
      setSpecificCardPairs(pairs);
      setGenericCardParams(genericCards);
      setCalcParams(
        new Set(
          ((calcRes ?? []) as CalculationMethod[]).map((m) => m.inspectionParameterCode),
        ),
      );
      const imported = new Set<string>();
      for (const l of (spRes?.items ?? []) as StandardParameterLink[])
        imported.add(l.inspectionParameterCode);
      for (const tr of (trRes ?? []) as TechnicalRequirement[])
        imported.add(tr.inspectionParameterCode);
      setImportedParams(imported);
      setAssocLoaded(true);
    });
  };
  useEffect(loadAssociations, []);

  const openCreate = () => {
    setEditId(null);
    setSavedCode(null);
    setForm(emptyForm);
    setActiveTab("basic");
    setError(null);
    setFormOpen(true);
  };
  const openEdit = (row: ReportName) => {
    setEditId(row.code);
    setSavedCode(row.code);
    setForm({
      code: row.code,
      name: row.name,
      fullName: row.fullName ?? "",
      templatePath: row.templatePath ?? "",
      description: row.description ?? "",
      sortOrder: String(row.sortOrder ?? 0),
    });
    setActiveTab("basic");
    setError(null);
    setFormOpen(true);
  };

  const save = async () => {
    setError(null);
    try {
      if (editId) {
        // 契约 UpdateInspectionReportNameRequest 不含 code（code 在 path 上）。
        const payload: UpdateInspectionReportNameRequest = {
          name: form.name ?? "",
          fullName: form.fullName || undefined,
          templatePath: form.templatePath || undefined,
          description: form.description || undefined,
          sortOrder: Number(form.sortOrder) || 0,
        };
        await reportNamesUpdateReportName(editId, payload);
      } else {
        const payload: CreateInspectionReportNameRequest = {
          code: form.code ?? "",
          name: form.name ?? "",
          fullName: form.fullName || undefined,
          templatePath: form.templatePath || undefined,
          description: form.description || undefined,
          sortOrder: Number(form.sortOrder) || 0,
        };
        await reportNamesCreateReportName(payload);
      }
      // 首次保存后允许跳转关联页签
      setSavedCode(form.code || null);
      setEditId(form.code || null);
      load();
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "common.saveFailed",
      );
    }
  };

  const remove = async (code: string) => {
    try {
      await reportNamesDeleteReportName(code);
      load();
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "common.deleteFailed",
      );
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // 客户端切片：rows=全量，当前页条带在渲染层切（rules 不切片语义适配）
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const canAssociate = !!savedCode;

  const closeForm = () => {
    setFormOpen(false);
    // 关联可能在弹窗页签里被改过，刷新聚合列
    loadAssociations();
  };

  // REQ-2026-040：chrome（标题/新建按钮）可先渲染；数据区（表格+分页）由 loading
  // 真值门控——首载与 refetch（翻页/保存删除后）期间一律 PageLoading，旧行不可见
  //（B6 `loading && rows.length === 0` 保旧行为已翻转）；error 分支先于加载门控渲染
  return (
    <div className="space-y-4" data-fn="M06.F07.I01">
      <header className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">{t("capList.reportName")}</h2>
        <button
          type="button"
          onClick={openCreate}
          data-fn="M06.F07.I02"
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          {t("iface.newTitle", { label: t("capList.reportName") })}
        </button>
      </header>
      {loadError && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {t(loadError)}
        </div>
      )}
      {loading ? (
        <PageLoading />
      ) : (
        <>
          <div className="bg-white rounded shadow overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-2 text-left">{t("cap.field.code")}</th>
                  <th className="px-4 py-2 text-left">{t("iface.col.shortName")}</th>
                  <th className="px-4 py-2 text-left">{t("cap.standard")}</th>
                  <th className="px-4 py-2 text-left">{t("cap.parameter")}</th>
                  <th className="px-4 py-2 text-left">{t("iface.col.completeness")}</th>
                  <th className="px-4 py-2 text-left">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                      {t("common.noData")}
                    </td>
                  </tr>
                )}
                {pageRows.map((r) => {
                  const stds = stdByRn[r.code] ?? [];
                  const params = (paramByRn[r.code] ?? []).map(
                    (c) => paramNameByCode[c] ?? c,
                  );
                  return (
                    <tr key={r.code} className="border-t hover:bg-gray-50 align-top">
                      <td className="px-4 py-2 font-mono text-xs">{r.code}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{r.name}</td>
                      <td className="px-4 py-2 text-xs text-gray-700">
                        <AggregateList items={stds} emptyText="-" />
                      </td>
                      <td className="px-4 py-2 text-xs text-gray-700">
                        <AggregateList items={params} emptyText="-" />
                      </td>
                      <td className="px-4 py-2 text-xs whitespace-nowrap">
                        {(() => {
                          const codes = paramByRn[r.code] ?? [];
                          const verdicts = assocLoaded
                            ? codes.map((pc) =>
                                classifyParam(
                                  specificCardPairs.has(`${r.code}|${pc}`),
                                  genericCardParams.has(pc),
                                  calcParams.has(pc),
                                  importedParams.has(pc),
                                ),
                              )
                            : [];
                          const verdict = completenessOf(
                            codes,
                            verdicts,
                            r.templatePath,
                            assocLoaded,
                            t,
                          );
                          if (verdict.pending)
                            return <span className="text-gray-400">…</span>;
                          if (verdict.complete)
                            return (
                              <span className="text-green-600 whitespace-nowrap">
                                {t("reportName.done")}
                              </span>
                            );
                          return (
                            <span className="text-amber-600 whitespace-nowrap">
                              {verdict.missing.join(t("list.separator"))}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-2 text-xs whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          data-fn="M06.F07.I02"
                          aria-label={t("capList.editAria", { id: r.code })}
                          className="text-blue-600 hover:underline mr-3"
                        >
                          {t("common.edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewRow(r)}
                          data-fn="M06.F09.I02"
                          className="text-blue-600 hover:underline mr-3"
                        >
                          {t("iface.preview")}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(r.code)}
                          data-fn="M06.F07.I05"
                          aria-label={t("capList.deleteAria", { id: r.code })}
                          className="text-red-600 hover:underline"
                        >
                          {t("common.delete")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>{t("common.totalCount", { total })}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={t("common.previousPage")}
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2 py-1 border rounded disabled:opacity-40"
              >
                {t("common.previousPage")}
              </button>
              <span>{t("common.pageOf", { page, totalPages })}</span>
              <button
                type="button"
                aria-label={t("common.nextPage")}
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-2 py-1 border rounded disabled:opacity-40"
              >
                {t("common.nextPage")}
              </button>
            </div>
          </div>
        </>
      )}

      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div
            style={panelStyle}
            className={`bg-white shadow-xl w-full p-5 flex flex-col space-y-3 ${
              maximized
                ? "h-full max-h-full max-w-none rounded-none"
                : "rounded-lg max-w-3xl max-h-[85vh]"
            }`}
          >
            <div
              onPointerDown={onHeaderPointerDown}
              className="flex items-center justify-between cursor-move select-none shrink-0"
            >
              <h3 className="text-lg font-semibold">
                {editId
                  ? t("iface.editTitle", {
                      label: t("capList.reportName"),
                      code: savedCode ?? "",
                    })
                  : t("iface.newTitle", { label: t("capList.reportName") })}
              </h3>
              <DialogHeaderActions
                onClose={closeForm}
                maximized={maximized}
                onToggleMaximize={toggleMaximize}
                onRefresh={() => load()}
              />
            </div>

            {/* 内容区自滚，标题栏固定（2026-11-27 用户反馈：滚动条只滚内容不滚标题栏） */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3">
              {/* 页签 */}
              <div role="tablist" className="flex border-b text-sm">
                {TAB_ORDER.map((k) => {
                  const disabled = k !== "basic" && !canAssociate;
                  return (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === k}
                      aria-controls={`tab-panel-${k}`}
                      disabled={disabled}
                      onClick={() => !disabled && setActiveTab(k)}
                      // @entry M06.F07.I07 报告名称-检测参数关联（编辑弹窗的「关联检测参数」页签）
                      data-fn={
                        k === "basic"
                          ? "M06.F07.I02"
                          : k === "objects"
                            ? "M06.F07.I04"
                            : k === "standards"
                              ? "M06.F07.I05"
                              : "M06.F07.I07"
                      }
                      className={`px-3 py-1.5 -mb-px border-b-2 ${activeTab === k ? "border-blue-600 text-blue-700 font-semibold" : "border-transparent text-gray-500"} ${disabled ? "opacity-40 cursor-not-allowed" : "hover:text-blue-600"}`}
                    >
                      {t(TAB_LABELS[k])}
                    </button>
                  );
                })}
              </div>

              {error && (
                <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
                  {t(error)}
                </div>
              )}

              {activeTab === "basic" && (
                <div id="tab-panel-basic" role="tabpanel" className="space-y-3">
                  <label className="block text-sm">
                    <span className="text-xs text-gray-600">{t("cap.field.code")}</span>
                    <input
                      aria-label={t("cap.field.code")}
                      value={form.code}
                      disabled={!!editId}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5 disabled:bg-gray-100"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="text-xs text-gray-600">
                      {t("reportName.field.shortNameMain")}
                    </span>
                    <input
                      aria-label={t("iface.col.shortName")}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="text-xs text-gray-600">
                      {t("reportName.field.fullNameOptional")}
                    </span>
                    <input
                      aria-label={t("reportName.field.fullName")}
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="text-xs text-gray-600">
                      {t("reportName.field.templatePathOptional")}
                    </span>
                    <input
                      aria-label={t("reportName.field.templatePath")}
                      value={form.templatePath}
                      onChange={(e) => setForm({ ...form, templatePath: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5 font-mono text-xs"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="text-xs text-gray-600">
                      {t("iface.field.descOptional")}
                    </span>
                    <input
                      aria-label={t("iface.field.description")}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="text-xs text-gray-600">
                      {t("cap.field.sortOrder")}
                    </span>
                    <input
                      aria-label={t("cap.field.sortOrder")}
                      type="number"
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5"
                    />
                  </label>
                  <div className="flex justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={closeForm}
                      className="px-3 py-1.5 text-sm border rounded hover:bg-gray-100"
                    >
                      {t("common.close")}
                    </button>
                    <button
                      type="button"
                      onClick={save}
                      className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                    >
                      {t("common.save")}
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "objects" && savedCode && (
                <div id="tab-panel-objects" role="tabpanel" className="space-y-3">
                  <AssociationManager
                    ariaLabel={t("iface.assocAria", {
                      code: savedCode,
                      label: t("cap.object"),
                    })}
                    endpoint="/inspection-object-report-names"
                    parentParam="reportNameCode"
                    parentCode={savedCode}
                    targetLabel={t("cap.object")}
                    targetEndpoint="/inspection-objects"
                    targetParam="inspectionObjectCode"
                    targetValueKey="code"
                    targetTextKey="name"
                    fnId="M06.F07.I04"
                  />
                </div>
              )}

              {activeTab === "standards" && savedCode && (
                <div id="tab-panel-standards" role="tabpanel" className="space-y-3">
                  <p className="text-xs text-gray-500">{t("reportName.roleHint")}</p>
                  <AssociationManager
                    ariaLabel={t("iface.assocAria", {
                      code: savedCode,
                      label: t("cap.standard"),
                    })}
                    endpoint="/inspection-report-name-standards"
                    parentParam="reportNameCode"
                    parentCode={savedCode}
                    targetLabel={t("cap.standard")}
                    targetEndpoint="/inspection-standards"
                    targetParam="inspectionStandardCode"
                    targetValueKey="code"
                    targetTextKey="name"
                    targetExtraTextKey="code" // 显示 name · code（如「通用硅酸盐水泥 · GB 175-2023」）
                    extraFields={[
                      {
                        name: "role",
                        label: t("iface.field.role"),
                        type: "select",
                        options: ["TESTING", "JUDGMENT"],
                        valueLabels: {
                          TESTING: t("cap.role.TESTING"),
                          JUDGMENT: t("cap.role.JUDGMENT"),
                        },
                        groupBy: true, // 按 role 分组显示（"检测依据" / "判定依据" 各自一段）
                      },
                    ]}
                    fnId="M06.F07.I05"
                  />
                  {/* @entry M06.F07.I06 判定依据：同一 AssociationManager 的 role=JUDGMENT 分组（上方 fnId=I05 覆盖 TESTING 检测依据） */}
                </div>
              )}

              {activeTab === "parameters" && savedCode && (
                <div id="tab-panel-parameters" role="tabpanel" className="space-y-3">
                  <AssociationManager
                    ariaLabel={t("iface.assocAria", {
                      code: savedCode,
                      label: t("cap.parameter"),
                    })}
                    endpoint="/inspection-report-name-parameters"
                    parentParam="reportNameCode"
                    parentCode={savedCode}
                    targetLabel={t("cap.parameter")}
                    targetEndpoint="/inspection-parameters"
                    targetParam="inspectionParameterCode"
                    targetValueKey="code"
                    targetTextKey="name"
                    targetExtraTextKey="unit" // 显示 name · unit（如「凝结时间 · min」）
                    prefilter={{
                      label: t("cap.object"),
                      endpoint: "/inspection-objects",
                      valueKey: "code",
                      textKey: "name",
                      filterEndpoint: "/inspection-object-parameters",
                      filterParamKey: "inspectionObjectCode",
                      filterResultKey: "inspectionParameterCode",
                    }}
                    showParameterObjects
                    fnId="M06.F07.I07"
                  />
                </div>
              )}

              {activeTab !== "basic" && !savedCode && (
                <div className="text-sm text-gray-400 py-8 text-center">
                  {t("iface.saveFirst")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {previewRow && (
        <ReportNamePreviewModal
          code={previewRow.code}
          name={previewRow.name}
          onClose={() => setPreviewRow(null)}
        />
      )}
    </div>
  );
}

export default ReportNameList;
