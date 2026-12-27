"use client";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/app/page-loading";
// REF src/features/inspection-capability/ParamInterfaceList.tsx 移植。
// TSOT Phase C2：legacy apiClient/API_ROUTES 全部替换为 orval 生成函数；
// 参数界面按 code 寻址（契约 /api/param-interfaces/{code}）。
import {
  paramInterfacesCreateParamInterface,
  paramInterfacesDeleteParamInterface,
  paramInterfacesListParamInterfaceLinks,
  paramInterfacesListParamInterfaces,
  paramInterfacesUpdateParamInterface,
} from "@/api/endpoints/param-interfaces/param-interfaces";
import {
  inspectionDictionaryListParameters,
  inspectionDictionaryListStandards,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import { reportNamesListReportNames } from "@/api/endpoints/report-names/report-names";
import type {
  CreateParamInterfaceRequest,
  InspectionParameter,
  ParamInterface as InspectionParamInterface,
  ParamInterfaceLink,
  UpdateParamInterfaceRequest,
} from "@/api/endpoints/model";
import { AssociationManager } from "./AssociationManager";
import { ParamInterfacePreviewModal } from "./ParamInterfacePreviewModal";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";

type ParamInterfaceParameterLink = ParamInterfaceLink;

const PAGE_SIZE = 50;
/** 拉全量关联用的大页。 */
const BIG_PAGE = 10000;

type TabKey = "basic" | "parameters";

const emptyForm = {
  code: "",
  name: "",
  config: "",
  description: "",
};

const TAB_LABELS: Record<TabKey, string> = {
  basic: "iface.tab.basic",
  parameters: "cap.tab.assocParameter",
};

const TAB_ORDER: TabKey[] = ["basic", "parameters"];

/** 聚合单元格：逗号分隔展示，超过 LIMIT 条截断为 "+N"，完整清单放 title。 */
const AGG_LIMIT = 5;
function AggregateList({ items, emptyText }: { items: string[]; emptyText: string }) {
  const { t } = useI18n();
  if (items.length === 0) return <span className="text-gray-400">{emptyText}</span>;
  const shown = items.slice(0, AGG_LIMIT);
  const rest = items.length - shown.length;
  const sep = t("list.separator");
  const text =
    rest > 0
      ? t("list.moreItems", { shown: shown.join(sep), total: items.length })
      : shown.join(sep);
  return (
    <span title={items.join(sep)} className="block max-w-md truncate">
      {text}
    </span>
  );
}

export function ParamInterfaceList() {
  const { t } = useI18n();
  const [rows, setRows] = useState<InspectionParamInterface[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  // 编辑弹窗标题栏拖拽（2026-11-18 用户需求）+ 最大化/恢复（2026-11-27 用户需求）
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);
  const [editId, setEditId] = useState<string | null>(null);
  const [savedCode, setSavedCode] = useState<string | null>(null); // 用于关联页签
  const [activeTab, setActiveTab] = useState<TabKey>("basic");
  const [form, setForm] = useState<Record<string, string>>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  // REQ-2026-040：列表加载失败错误（错误条先于加载门控渲染；错误不算数据，加载态随之结束）
  const [loadError, setLoadError] = useState<string | null>(null);
  // 聚合列数据：参数界面 → 参数编码集，以及参数编码→名称
  const [paramByPi, setParamByPi] = useState<Record<string, string[]>>({});
  const [paramNameByCode, setParamNameByCode] = useState<Record<string, string>>({});
  // 作用域聚合列（2026-11-19 用户裁定「增加关联报告和关联标准列」）：
  // 界面 → 作用域码集（有作用域的 link 才进），以及码→主表名称
  const [stdByPi, setStdByPi] = useState<Record<string, string[]>>({});
  const [reportByPi, setReportByPi] = useState<Record<string, string[]>>({});
  const [stdNameByCode, setStdNameByCode] = useState<Record<string, string>>({});
  const [rnNameByCode, setRnNameByCode] = useState<Record<string, string>>({});
  const [previewRow, setPreviewRow] = useState<InspectionParamInterface | null>(null);

  // rules 契约不切片（page/pageSize 仅回显、items 全量，家族语义「lab 不切片」）：
  // 取数一次拉全量（page:1+BIG_PAGE），翻页在客户端切片渲染，total=items.length。
  const load = () => {
    setLoading(true);
    setLoadError(null);
    paramInterfacesListParamInterfaces({ page: 1, pageSize: BIG_PAGE })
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
      paramInterfacesListParamInterfaceLinks(),
      inspectionDictionaryListParameters({ page: 1, pageSize: BIG_PAGE }),
      inspectionDictionaryListStandards({ page: 1, pageSize: BIG_PAGE }),
      reportNamesListReportNames({ page: 1, pageSize: BIG_PAGE }),
    ]).then(([paramRes, paramMasterRes, stdMasterRes, rnMasterRes]) => {
      const paramMap: Record<string, string[]> = {};
      const stdMap: Record<string, string[]> = {};
      const rnMap: Record<string, string[]> = {};
      for (const link of (paramRes?.items ?? []) as ParamInterfaceParameterLink[]) {
        const pk = link.paramInterfaceCode ?? "";
        const arr = paramMap[pk] ?? [];
        if (link.inspectionParameterCode && !arr.includes(link.inspectionParameterCode))
          arr.push(link.inspectionParameterCode);
        paramMap[pk] = arr;
        if (link.inspectionStandardCode) {
          const s = stdMap[pk] ?? [];
          if (!s.includes(link.inspectionStandardCode))
            s.push(link.inspectionStandardCode);
          stdMap[pk] = s;
        }
        if (link.reportNameCode) {
          const r = rnMap[pk] ?? [];
          if (!r.includes(link.reportNameCode)) r.push(link.reportNameCode);
          rnMap[pk] = r;
        }
      }
      for (const k of Object.keys(paramMap)) paramMap[k]!.sort();
      for (const k of Object.keys(stdMap)) stdMap[k]!.sort();
      for (const k of Object.keys(rnMap)) rnMap[k]!.sort();
      setParamByPi(paramMap);
      setStdByPi(stdMap);
      setReportByPi(rnMap);

      const nameMap: Record<string, string> = {};
      for (const p of (paramMasterRes?.items ?? []) as InspectionParameter[])
        nameMap[p.code] = p.name;
      setParamNameByCode(nameMap);
      const stdNames: Record<string, string> = {};
      for (const s of (stdMasterRes?.items ?? []) as Array<{
        code: string;
        name?: string;
      }>)
        stdNames[s.code] = s.name ?? s.code;
      setStdNameByCode(stdNames);
      const rnNames: Record<string, string> = {};
      for (const r of (rnMasterRes?.items ?? []) as Array<{
        code: string;
        name?: string;
      }>)
        rnNames[r.code] = r.name ?? r.code;
      setRnNameByCode(rnNames);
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
  const openEdit = (row: InspectionParamInterface) => {
    setEditId(row.code);
    setSavedCode(row.code);
    setForm({
      code: row.code,
      name: row.name ?? "",
      config: JSON.stringify(row.config ?? "", null, 2),
      description: row.description ?? "",
    });
    setActiveTab("basic");
    setError(null);
    setFormOpen(true);
  };

  const save = async () => {
    setError(null);
    let configParsed: Record<string, unknown> | null = null;
    if ((form.config ?? "").trim()) {
      try {
        configParsed = JSON.parse(form.config ?? "");
      } catch {
        setError("iface.error.configJson");
        return;
      }
    }
    try {
      if (editId) {
        // 契约 UpdateParamInterfaceRequest 不含 code（code 在 path 上）；
        // config 是自由 JSON，字符串键对象按契约形状透传。
        const payload: UpdateParamInterfaceRequest = {
          name: form.name || undefined,
          config: configParsed as UpdateParamInterfaceRequest["config"],
          description: form.description || undefined,
        };
        await paramInterfacesUpdateParamInterface(editId, payload);
      } else {
        const payload: CreateParamInterfaceRequest = {
          code: form.code ?? "",
          name: form.name || undefined,
          config: (configParsed ?? undefined) as CreateParamInterfaceRequest["config"],
          description: form.description || undefined,
        };
        await paramInterfacesCreateParamInterface(payload);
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
      await paramInterfacesDeleteParamInterface(code);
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

  /** 作用域单元格：有作用域 link → 名称清单；link 全通用 → 「通用」；无关联 → 「-」。 */
  const scopeCell = (
    scopedCodes: string[] | undefined,
    nameByCode: Record<string, string>,
    hasLinks: boolean,
  ) => {
    if (scopedCodes && scopedCodes.length > 0)
      return (
        <AggregateList items={scopedCodes.map((c) => nameByCode[c] ?? c)} emptyText="-" />
      );
    if (hasLinks) return <span className="text-gray-500">{t("common.generic")}</span>;
    return <AggregateList items={[]} emptyText="-" />;
  };

  const closeForm = () => {
    setFormOpen(false);
    // 关联可能在弹窗页签里被改过，刷新聚合列
    loadAssociations();
  };

  // REQ-2026-040：chrome（标题/新建按钮）可先渲染；数据区（表格+分页）由 loading
  // 真值门控——首载与 refetch（翻页/保存删除后）期间一律 PageLoading，旧行不可见
  //（B6 `loading && rows.length === 0` 保旧行为已翻转）；error 分支先于加载门控渲染
  return (
    <div className="space-y-4" data-fn="M06.F08.I01">
      <header className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">{t("preview.paramLabel")}</h2>
        <button
          type="button"
          onClick={openCreate}
          data-fn="M06.F08.I02"
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          {t("iface.newTitle", { label: t("preview.paramLabel") })}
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
                  <th className="px-4 py-2 text-left">{t("iface.col.name")}</th>
                  <th className="px-4 py-2 text-left">
                    {t("capList.col.relatedParams")}
                  </th>
                  <th className="px-4 py-2 text-left">
                    {t("capList.col.relatedStandards")}
                  </th>
                  <th className="px-4 py-2 text-left">
                    {t("capList.col.relatedReports")}
                  </th>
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
                  const params = (paramByPi[r.code] ?? []).map(
                    (c) => paramNameByCode[c] ?? c,
                  );
                  const hasLinks = (paramByPi[r.code] ?? []).length > 0;
                  return (
                    <tr key={r.code} className="border-t hover:bg-gray-50 align-top">
                      <td className="px-4 py-2 font-mono text-xs">{r.code}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{r.name}</td>
                      <td className="px-4 py-2 text-xs text-gray-700">
                        <AggregateList items={params} emptyText="-" />
                      </td>
                      <td className="px-4 py-2 text-xs text-gray-700">
                        {scopeCell(stdByPi[r.code], stdNameByCode, hasLinks)}
                      </td>
                      <td className="px-4 py-2 text-xs text-gray-700">
                        {scopeCell(reportByPi[r.code], rnNameByCode, hasLinks)}
                      </td>
                      <td className="px-4 py-2 text-xs whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewRow(r)}
                          data-fn="M06.F08.I05"
                          aria-label={t("iface.previewAria", { code: r.code })}
                          className="text-gray-600 hover:underline mr-3"
                        >
                          {t("iface.preview")}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          data-fn="M06.F08.I02"
                          aria-label={t("capList.editAria", { id: r.code })}
                          className="text-blue-600 hover:underline mr-3"
                        >
                          {t("common.edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(r.code)}
                          data-fn="M06.F08.I05"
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
                      label: t("preview.paramLabel"),
                      code: savedCode ?? "",
                    })
                  : t("iface.newTitle", { label: t("preview.paramLabel") })}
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
                      // @entry M06.F08.I04 关联检测参数（参数界面编辑弹窗的「关联检测参数」页签）
                      data-fn={k === "basic" ? "M06.F08.I02" : "M06.F08.I04"}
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
                    <span className="text-xs text-gray-600">{t("iface.col.name")}</span>
                    <input
                      aria-label={t("iface.col.name")}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="text-xs text-gray-600">
                      {t("iface.field.configLabel")}
                    </span>
                    <textarea
                      aria-label="config"
                      value={form.config}
                      onChange={(e) => setForm({ ...form, config: e.target.value })}
                      className="mt-1 w-full border rounded px-2 py-1.5 font-mono text-xs"
                      rows={6}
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

              {activeTab === "parameters" && savedCode && (
                <div id="tab-panel-parameters" role="tabpanel" className="space-y-3">
                  <AssociationManager
                    ariaLabel={t("iface.assocAria", {
                      code: savedCode,
                      label: t("cap.parameter"),
                    })}
                    endpoint="/inspection-parameter-param-interfaces"
                    parentParam="paramInterfaceCode"
                    parentCode={savedCode}
                    targetLabel={t("cap.parameter")}
                    targetEndpoint="/inspection-parameters"
                    targetParam="inspectionParameterCode"
                    targetValueKey="code"
                    targetTextKey="name"
                    targetExtraTextKey="unit" // 显示 name · unit（如「凝结时间 · min」）
                    // 作用域选择器（2026-11-19 用户裁定「增加检测标准，报告名称」）：
                    // 主表源下拉、留空=通用（omit 空串键）；remove 走双键契约不带作用域
                    extraFields={[
                      {
                        name: "inspectionStandardCode",
                        label: t("cap.standard"),
                        sourceEndpoint: "/inspection-standards",
                        scope: true,
                      },
                      {
                        name: "reportNameCode",
                        label: t("capList.reportName"),
                        sourceEndpoint: "/report-names",
                        scope: true,
                      },
                    ]}
                    prefilter={{
                      label: t("cap.object"),
                      endpoint: "/inspection-objects",
                      valueKey: "code",
                      textKey: "name",
                      filterEndpoint: "/inspection-object-parameters",
                      filterParamKey: "inspectionObjectCode",
                      filterResultKey: "inspectionParameterCode",
                    }}
                    fnId="M06.F08.I04"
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
        <ParamInterfacePreviewModal
          row={previewRow}
          onClose={() => setPreviewRow(null)}
        />
      )}
    </div>
  );
}

export default ParamInterfaceList;
