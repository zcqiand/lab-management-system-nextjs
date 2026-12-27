import { useEffect, useState } from "react";
import { useSampleStore, type SampleQuery } from "@/state/sampleStore";
import { SampleFormModal, type SampleFormValues } from "./SampleFormModal";
import { ConfirmModal } from "@/components/ConfirmModal";
import { InlineLoading } from "@/components/app/inline-loading";
import type { Sample } from "@/api/endpoints/model";
import { useI18n } from "@/i18n/use-i18n";

/** 样品状态（原 @/types SampleStatus = string；UI 筛选值，后端无该过滤参数） */
type SampleStatus = string;

const PAGE_SIZE = 10;

export function SampleList() {
  const { t } = useI18n();
  const {
    list,
    total,
    loading,
    error,
    fetchSamples,
    createSample,
    updateSample,
    deleteSample,
  } = useSampleStore();

  const [page, setPage] = useState(1);
  const [keyword, setSearchKeyword] = useState("");
  const [status, setStatus] = useState<SampleStatus | "">("");
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<Sample | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Sample | null>(null);
  const [deleting, setDeleting] = useState(false);

  const buildQuery = (p: number): SampleQuery => ({
    page: p,
    pageSize: PAGE_SIZE,
    keyword: keyword || undefined,
  });

  useEffect(() => {
    fetchSamples(buildQuery(page));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleSearch = () => {
    setPage(1);
    fetchSamples(buildQuery(1));
  };

  const handleStatusChange = (value: SampleStatus | "") => {
    setStatus(value);
    setPage(1);
    // status 筛选是 UI 态：契约 SamplesListSamplesParams 无 status，
    // 后端 /api/samples 亦不过滤（旧实现传了也被忽略，行为不变）
    fetchSamples(buildQuery(1));
  };

  const openCreate = () => {
    setFormMode("create");
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (sample: Sample) => {
    setFormMode("edit");
    setEditing(sample);
    setFormOpen(true);
  };

  const handleSubmit = async (values: SampleFormValues) => {
    setSubmitting(true);
    try {
      if (formMode === "create") {
        await createSample(values as Parameters<typeof createSample>[0]);
      } else if (values.id) {
        await updateSample(values.id, values as Parameters<typeof updateSample>[1]);
      }
      setFormOpen(false);
      await fetchSamples(buildQuery(page));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSample(deleteTarget.id);
      setDeleteTarget(null);
      await fetchSamples(buildQuery(page));
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">{t("samples.title")}</h2>
        <button
          onClick={openCreate}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
        >
          {t("samples.new")}
        </button>
      </div>

      <div className="flex items-center gap-2 bg-white p-3 rounded shadow-sm">
        <input
          placeholder={t("samples.searchPlaceholder")}
          value={keyword}
          onChange={(e) => setSearchKeyword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          className="border rounded px-3 py-1.5 text-sm flex-1"
        />
        <label className="text-sm text-gray-600 flex items-center gap-1">
          {t("samples.statusFilter")}
          <select
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as SampleStatus | "")}
            className="border rounded px-2 py-1.5 text-sm"
          >
            <option value="">{t("common.all")}</option>
            <option value="pending">{t("samples.status.pending")}</option>
            <option value="testing">{t("samples.status.testing")}</option>
            <option value="completed">{t("samples.status.completed")}</option>
            <option value="rejected">{t("samples.status.rejected")}</option>
          </select>
        </label>
        <button
          onClick={handleSearch}
          className="px-4 py-1.5 bg-gray-700 text-white rounded text-sm hover:bg-gray-800"
        >
          {t("common.search")}
        </button>
      </div>

      {error && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {error}
        </div>
      )}

      <div className="bg-white rounded shadow overflow-x-auto">
        <table className="w-full text-sm min-w-200">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-4 py-2 text-left">{t("samples.col.specGroup")}</th>
              <th className="px-4 py-2 text-left min-w-30">
                {t("samples.col.manufacturer")}
              </th>
              <th className="px-4 py-2 text-left min-w-25">
                {t("samples.col.structuralPart")}
              </th>
              <th className="px-4 py-2 text-left min-w-20">
                {t("samples.col.representQuantity")}
              </th>
              <th className="px-4 py-2 text-right">{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {/* REQ-2026-040 T5：门控写 loading 真值（B6 `loading && length===0` 保旧数据翻转）——
                首载与 refetch（搜索/翻页）期间一律加载中，旧行不可见 */}
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center">
                  <InlineLoading />
                </td>
              </tr>
            ) : list.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  {t("dict.noData")}
                </td>
              </tr>
            ) : (
              list.map((s) => (
                <tr key={s.id} className="border-t hover:bg-gray-50">
                  <td className="px-4 py-2">
                    <div>
                      {[s.model, s.specification, s.grade, s.brand]
                        .filter(Boolean)
                        .join(" / ") || "—"}
                    </div>
                    <div className="text-xs text-gray-400">{s.sampleCode}</div>
                  </td>
                  <td className="px-4 py-2">{s.manufacturer ?? "—"}</td>
                  <td className="px-4 py-2">{s.structuralPart ?? "—"}</td>
                  <td className="px-4 py-2">{s.representQuantity ?? "—"}</td>
                  <td className="px-4 py-2 text-right space-x-2">
                    <button
                      onClick={() => openEdit(s)}
                      className="px-2 py-1 text-blue-600 hover:underline"
                    >
                      {t("common.edit")}
                    </button>
                    <button
                      onClick={() => setDeleteTarget(s)}
                      className="px-2 py-1 text-red-600 hover:underline"
                    >
                      {t("common.delete")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-gray-600">
        <span>{t("common.totalCount", { total })}</span>
        <div className="space-x-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1 border rounded disabled:opacity-50"
          >
            {t("common.previousPage")}
          </button>
          <span>
            {page} / {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 border rounded disabled:opacity-50"
          >
            {t("common.nextPage")}
          </button>
        </div>
      </div>

      <SampleFormModal
        open={formOpen}
        mode={formMode}
        initialValues={editing ?? undefined}
        onSubmit={handleSubmit}
        onCancel={() => setFormOpen(false)}
        loading={submitting}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={t("samples.deleteTitle")}
        message={t("samples.deleteConfirm", {
          name: deleteTarget?.sampleName ?? "",
        })}
        confirmText={t("common.confirm")}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default SampleList;
