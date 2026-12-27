"use client";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/app/page-loading";
// REQ-2026-042 样品界面维护页——形状照 ParamInterfaceList.tsx（M06.F08），
// 消费既有 M06.F09 端点（/api/report-name-interfaces 全套，后端已上线）。
// TSOT Phase C2 惯例：orval 生成函数直连；按 code 寻址（契约 /api/report-name-interfaces/{code}）。
import {
  reportNameInterfacesCreateReportNameInterface,
  reportNameInterfacesDeleteReportNameInterface,
  reportNameInterfacesListReportNameInterfaceLinks,
  reportNameInterfacesListReportNameInterfaces,
  reportNameInterfacesUpdateReportNameInterface,
} from "@/api/endpoints/report-name-interfaces/report-name-interfaces";
import { reportNamesListReportNames } from "@/api/endpoints/report-names/report-names";
import type {
  CreateReportNameInterfaceRequest,
  ReportNameInterface as InspectionReportNameInterface,
  ReportNameInterfaceLink,
  UpdateReportNameInterfaceRequest,
} from "@/api/endpoints/model";
import { AssociationManager } from "./AssociationManager";
import { ParamInterfacePreviewModal } from "./ParamInterfacePreviewModal";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";

const PAGE_SIZE = 50;
/** 拉全量关联用的大页。 */
const BIG_PAGE = 10000;

type TabKey = "basic" | "reportNames";

const emptyForm = {
  code: "",
  name: "",
  config: "",
  description: "",
};

const TAB_LABELS: Record<TabKey, string> = {
  basic: "iface.tab.basic",
  reportNames: "specimen.tab.reportNames",
};

const TAB_ORDER: TabKey[] = ["basic", "reportNames"];

/** 聚合单元格：逗号分隔展示，超过 LIMIT 条截断，完整清单放 title。 */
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

export function SpecimenInterfaceList() {
  const { t } = useI18n();
  const [rows, setRows] = useState<InspectionReportNameInterface[]>([]);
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
  // REQ-2026-040：列表加载失败错误条先于加载门控渲染（错误不算数据，加载态随之结束）
  const [loadError, setLoadError] = useState<string | null>(null);
  // 聚合列数据：样品界面 → 报告名称 code 集，以及 code→名称
  const [rnBySi, setRnBySi] = useState<Record<string, string[]>>({});
  const [rnNameByCode, setRnNameByCode] = useState<Record<string, string>>({});
  const [previewRow, setPreviewRow] = useState<InspectionReportNameInterface | null>(
    null,
  );

  // rules 契约不切片（page/pageSize 仅回显、items 全量，家族语义「lab 不切片」）：
  // 取数一次拉全量（page:1+BIG_PAGE），翻页在客户端切片渲染，total=items.length。
  const load = () => {
    setLoading(true);
    setLoadError(null);
    reportNameInterfacesListReportNameInterfaces({ page: 1, pageSize: BIG_PAGE })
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
      reportNameInterfacesListReportNameInterfaceLinks(),
      reportNamesListReportNames({ page: 1, pageSize: BIG_PAGE }),
    ]).then(([linkRes, rnRes]) => {
      const rnMap: Record<string, string[]> = {};
      for (const link of (linkRes?.items ?? []) as ReportNameInterfaceLink[]) {
        const sk = link.reportNameInterfaceCode ?? "";
        const arr = rnMap[sk] ?? [];
        if (link.reportNameCode && !arr.includes(link.reportNameCode))
          arr.push(link.reportNameCode);
        rnMap[sk] = arr;
      }
      for (const k of Object.keys(rnMap)) rnMap[k]!.sort();
      setRnBySi(rnMap);

      const nameMap: Record<string, string> = {};
      for (const rn of (rnRes?.items ?? []) as Array<{ code: string; name?: string }>)
        nameMap[rn.code] = rn.name ?? rn.code;
      setRnNameByCode(nameMap);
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
  const openEdit = (row: InspectionReportNameInterface) => {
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
        // 契约 UpdateReportNameInterfaceRequest 不含 code（code 在 path 上）
        const payload: UpdateReportNameInterfaceRequest = {
          name: form.name || undefined,
          config: configParsed as UpdateReportNameInterfaceRequest["config"],
          description: form.description || undefined,
        };
        await reportNameInterfacesUpdateReportNameInterface(editId, payload);
      } else {
        const payload: CreateReportNameInterfaceRequest = {
          code: form.code ?? "",
          name: form.name || undefined,
          config: (configParsed ??
            undefined) as CreateReportNameInterfaceRequest["config"],
          description: form.description || undefined,
        };
        await reportNameInterfacesCreateReportNameInterface(payload);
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
      await reportNameInterfacesDeleteReportNameInterface(code);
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
  // 真值门控；error 分支先于加载门控渲染
  return (
    <div className="space-y-4" data-fn="M06.F09.I01">
      <header className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">{t("preview.specimenLabel")}</h2>
        <button
          type="button"
          onClick={openCreate}
          data-fn="M06.F09.I03"
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          {t("iface.newTitle", { label: t("preview.specimenLabel") })}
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
                  <th className="px-4 py-2 text-left">{t("capList.reportNames")}</th>
                  <th className="px-4 py-2 text-left">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-gray-400">
                      {t("common.noData")}
                    </td>
                  </tr>
                )}
                {pageRows.map((r) => {
                  const rns = (rnBySi[r.code] ?? []).map((c) => rnNameByCode[c] ?? c);
                  return (
                    <tr key={r.code} className="border-t hover:bg-gray-50 align-top">
                      <td className="px-4 py-2 font-mono text-xs">{r.code}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{r.name}</td>
                      <td className="px-4 py-2 text-xs text-gray-700">
                        <AggregateList items={rns} emptyText="-" />
                      </td>
                      <td className="px-4 py-2 text-xs whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewRow(r)}
                          data-fn="M06.F09.I02"
                          aria-label={t("iface.previewAria", { code: r.code })}
                          className="text-gray-600 hover:underline mr-3"
                        >
                          {t("iface.preview")}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          data-fn="M06.F09.I04"
                          aria-label={t("capList.editAria", { id: r.code })}
                          className="text-blue-600 hover:underline mr-3"
                        >
                          {t("common.edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(r.code)}
                          data-fn="M06.F09.I05"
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
                      label: t("preview.specimenLabel"),
                      code: savedCode ?? "",
                    })
                  : t("iface.newTitle", { label: t("preview.specimenLabel") })}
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
                      // @entry M06.F09.I06 关联报告名称（样品界面编辑弹窗的「关联报告名称」页签）
                      data-fn={k === "basic" ? "M06.F09.I03" : "M06.F09.I06"}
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

              {activeTab === "reportNames" && savedCode && (
                <div id="tab-panel-reportNames" role="tabpanel" className="space-y-3">
                  <AssociationManager
                    ariaLabel={t("iface.assocAria", {
                      code: savedCode,
                      label: t("capList.reportName"),
                    })}
                    endpoint="/inspection-report-name-interfaces"
                    parentParam="reportNameInterfaceCode"
                    parentCode={savedCode}
                    targetLabel={t("capList.reportName")}
                    targetEndpoint="/report-names"
                    targetParam="reportNameCode"
                    targetValueKey="code"
                    targetTextKey="name"
                    fnId="M06.F09.I06"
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
          fnId="M06.F09.I02"
          label={t("preview.specimenLabel")}
        />
      )}
    </div>
  );
}

export default SpecimenInterfaceList;
