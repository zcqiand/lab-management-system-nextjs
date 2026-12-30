"use client";

// M02.F01 合同管理 — 列表 + Dialog 弹窗（新建/编辑）+ 行内删除
//
// UI 模式（对齐 REF ContractList）：
//   - 顶部筛选条（status select / keyword input）
//   - 表格：合同编号 / 项目名称 / 委托单位 / 见证人 / 状态 / 委托日期
//   - 「新建」按钮 → Dialog 弹窗（覆盖在表格之上）
//   - 编辑按钮 → Dialog 弹窗（预填该行）
//   - 删除按钮 → confirm + 调 DELETE

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { getToken } from "@/api/backend-config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useContracts,
  useCreateContract,
  useDeleteContract,
  useUpdateContract,
  type Contract,
} from "@/api/contracts";
import { PageLoading } from "@/components/app/page-loading";
import { pickI18n } from "@/i18n/pick-i18n";
import { useI18n } from "@/i18n/use-i18n";

type Mode = { kind: "idle" } | { kind: "create" } | { kind: "edit"; id: string };

type SpecialtyOption = { code: string; name: string };

// 检测专项下拉源（2026-12-12 用户裁定：文本框改下拉）：检测能力字典 specialties
// 全量。软降级——字典拉不到（DB_UNAVAILABLE 等）就空选项，不拦合同主列表。
function useInspectionSpecialtyOptions() {
  return useQuery<SpecialtyOption[], Error>({
    queryKey: ["inspection-specialties", "options"],
    queryFn: async () => {
      const token = getToken();
      const res = await fetch("/api/inspection/specialties?page=1&pageSize=100", {
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items?: SpecialtyOption[] };
      return Array.isArray(data.items) ? data.items : [];
    },
    staleTime: 30_000,
    retry: false,
  });
}

const EMPTY_BODY: Omit<Contract, "id" | "tenantId" | "createdAt" | "updatedAt"> = {
  contractCode: "",
  clientUnit: "",
  projectName: "",
  constructionUnit: "",
  witnessUnit: "",
  witness: "",
  status: "active",
};

export default function ContractsPage() {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState("");
  const [keyword, setKeyword] = useState("");
  const [mode, setMode] = useState<Mode>({ kind: "idle" });

  const filters = {
    status: status || undefined,
    keyword: keyword || undefined,
  };
  const list = useContracts(filters);
  const create = useCreateContract();
  const update = useUpdateContract(mode.kind === "edit" ? mode.id : "");
  const remove = useDeleteContract();

  const items = list.data?.items ?? [];
  const specialties = useInspectionSpecialtyOptions();

  const editingContract =
    mode.kind === "edit" ? (items.find((c) => c.id === mode.id) ?? null) : null;

  return (
    <>
      <ContractsHeader onNew={() => setMode({ kind: "create" })} />
      <ContractsFilters
        status={status}
        keyword={keyword}
        onStatusChange={setStatus}
        onKeywordChange={setKeyword}
      />

      {/* 新建 Dialog */}
      <Dialog
        open={mode.kind === "create"}
        onOpenChange={(open) => {
          if (!open) setMode({ kind: "idle" });
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("contracts.createTitle")}</DialogTitle>
            <DialogDescription>{t("contracts.createDesc")}</DialogDescription>
          </DialogHeader>
          <ContractFormBody
            specialties={specialties.data ?? []}
            submitting={create.isPending}
            error={create.error?.message}
            onSubmit={(body) =>
              create.mutate(body, {
                onSuccess: () => {
                  toast.success(t("contracts.toastCreated"));
                  setMode({ kind: "idle" });
                },
                onError: (err) => toast.error(err.message),
              })
            }
          />
        </DialogContent>
      </Dialog>

      {/* 编辑 Dialog */}
      <Dialog
        open={mode.kind === "edit"}
        onOpenChange={(open) => {
          if (!open) setMode({ kind: "idle" });
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingContract
                ? t("contracts.editTitleWithCode", { code: editingContract.contractCode })
                : t("contracts.editTitle")}
            </DialogTitle>
            <DialogDescription>{t("contracts.editDesc")}</DialogDescription>
          </DialogHeader>
          {editingContract && (
            <ContractFormBody
              initial={editingContract}
              specialties={specialties.data ?? []}
              submitting={update.isPending}
              error={update.error?.message}
              onSubmit={(body) =>
                update.mutate(body, {
                  onSuccess: () => {
                    toast.success(t("contracts.toastUpdated"));
                    setMode({ kind: "idle" });
                  },
                  onError: (err) => toast.error(err.message),
                })
              }
            />
          )}
        </DialogContent>
      </Dialog>

      {/* REQ-2026-040：chrome（标题/筛选条/弹窗）可先渲染；数据区（合同表）由 isFetching
          真值门控——首载（isLoading）与删除后 invalidate 引发的后台 refetch 期间一律
          PageLoading，旧行不可见（Review Focus 裁定：isFetching 含后台 refetch 为预期）；
          error 分支先于加载门控渲染，错误不算数据、加载态随之结束（B6 整页早退门控与
          :146 行内「加载中…」提示条已随本翻转撤除） */}
      {list.isError ? (
        <div role="alert" className="mt-4 text-red-600 text-sm bg-red-50 p-2 rounded">
          {list.error.message}
        </div>
      ) : list.isFetching ? (
        <div className="mt-4">
          <PageLoading />
        </div>
      ) : (
        <Card className="mt-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              {t("contracts.listTitle", { total: list.data?.total ?? "…" })}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">{t("contracts.col.code")}</th>
                  <th className="px-4 py-2 text-left">
                    {t("contracts.col.projectName")}
                  </th>
                  <th className="px-4 py-2 text-left">{t("contracts.col.clientUnit")}</th>
                  <th className="px-4 py-2 text-left">{t("contracts.col.witness")}</th>
                  <th className="px-4 py-2 text-left">{t("common.status")}</th>
                  <th className="px-4 py-2 text-left">{t("contracts.col.signedDate")}</th>
                  <th className="px-4 py-2 text-right">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      {t("contracts.noData")}
                    </td>
                  </tr>
                )}
                {items.map((c) => (
                  <tr
                    key={c.id}
                    data-fn="M02.F01.I01"
                    className="border-t hover:bg-slate-50"
                  >
                    <td className="px-4 py-2 font-mono text-xs">{c.contractCode}</td>
                    {/* refdata-i18n 孪生消费点：三列经 pickI18n 按 locale 取值 */}
                    <td className="px-4 py-2">
                      {pickI18n(c.projectName, c.projectNameI18n, locale)}
                    </td>
                    <td className="px-4 py-2">
                      {pickI18n(c.clientUnit, c.clientUnitI18n, locale)}
                    </td>
                    <td className="px-4 py-2">
                      {pickI18n(c.witness, c.witnessI18n, locale)}
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-500">
                      {c.entrustedDate ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMode({ kind: "edit", id: c.id });
                        }}
                      >
                        {t("common.edit")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="ml-2 text-red-600 hover:text-red-700"
                        data-fn="M02.F01.I05"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (
                            confirm(
                              t("contracts.deleteConfirm", { code: c.contractCode }),
                            )
                          ) {
                            remove.mutate(c.id, {
                              onSuccess: () => {
                                toast.success(t("contracts.toastDeleted"));
                              },
                              onError: (err) => toast.error(err.message),
                            });
                          }
                        }}
                      >
                        {t("common.delete")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </>
  );
}

function ContractsHeader({ onNew }: { onNew: () => void }) {
  const { t } = useI18n();
  return (
    <div className="mb-4 flex items-center justify-between">
      <div>
        <h1 className="text-2xl font-semibold">{t("contracts.title")}</h1>
        <p className="text-sm text-slate-500">{t("contracts.subtitle")}</p>
      </div>
      <Button onClick={onNew} data-fn="M02.F01.I02">
        {t("contracts.new")}
      </Button>
    </div>
  );
}

function ContractsFilters({
  status,
  keyword,
  onStatusChange,
  onKeywordChange,
}: {
  status: string;
  keyword: string;
  onStatusChange: (v: string) => void;
  onKeywordChange: (v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mb-4 flex gap-2">
      <select
        className="border rounded h-9 px-2 text-sm bg-white"
        value={status}
        onChange={(e) => onStatusChange(e.target.value)}
      >
        <option value="">{t("contracts.filters.allStatuses")}</option>
        <option value="active">{t("contracts.filters.active")}</option>
        <option value="archived">{t("contracts.filters.archived")}</option>
      </select>
      <Input
        className="max-w-sm"
        placeholder={t("contracts.filters.searchPlaceholder")}
        value={keyword}
        onChange={(e) => onKeywordChange(e.target.value)}
      />
    </div>
  );
}

function StatusBadge({ status }: { status: "active" | "archived" }) {
  const { t } = useI18n();
  if (status === "active") {
    return (
      <span className="inline-block rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">
        {t("contracts.status.active")}
      </span>
    );
  }
  return (
    <span className="inline-block rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-600">
      {t("contracts.status.archived")}
    </span>
  );
}

type ContractBody = Omit<Contract, "id" | "tenantId" | "createdAt" | "updatedAt">;

function ContractFormBody({
  initial,
  specialties,
  submitting,
  error,
  onSubmit,
}: {
  initial?: Contract;
  specialties: SpecialtyOption[];
  submitting: boolean;
  error?: string;
  onSubmit: (body: ContractBody) => void;
}) {
  // tenantId 不进表单 body：BFF 按 token claim stamp（ADR-0019），body 传入值被忽略
  const { t } = useI18n();
  const [body, setBody] = useState<ContractBody>(initial ?? EMPTY_BODY);

  function patch<K extends keyof ContractBody>(key: K, value: ContractBody[K]) {
    setBody((b) => ({ ...b, [key]: value }));
  }

  return (
    <>
      {error && (
        <p className="text-sm text-red-600 mb-2">
          {t("contracts.submitFailed", { message: error })}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto">
        <Field
          label={t("contracts.field.code")}
          value={body.contractCode}
          onChange={(v) => patch("contractCode", v)}
        />
        {/* 2026-12-12 用户裁定：签订日期紧跟合同编号，检测专项（下拉）再跟其后 */}
        <Field
          label={t("contracts.field.entrustedDate")}
          value={body.entrustedDate ?? ""}
          onChange={(v) => patch("entrustedDate", v)}
        />
        <div>
          <Label>{t("contracts.field.specialty")}</Label>
          <select
            className="border rounded h-9 px-2 text-sm bg-white w-full"
            value={body.inspectionSpecialtyCode ?? ""}
            onChange={(e) => patch("inspectionSpecialtyCode", e.target.value)}
          >
            <option value="">{t("contracts.field.notSelected")}</option>
            {specialties.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} {s.name}
              </option>
            ))}
          </select>
        </div>
        <Field
          label={t("contracts.field.clientUnit")}
          value={body.clientUnit}
          onChange={(v) => patch("clientUnit", v)}
        />
        <Field
          label={t("contracts.field.projectName")}
          value={body.projectName}
          onChange={(v) => patch("projectName", v)}
        />
        <Field
          label={t("contracts.field.projectLocation")}
          value={body.projectLocation ?? ""}
          onChange={(v) => patch("projectLocation", v)}
        />
        <Field
          label={t("contracts.field.constructionUnit")}
          value={body.constructionUnit}
          onChange={(v) => patch("constructionUnit", v)}
        />
        <Field
          label={t("contracts.field.buildingUnit")}
          value={body.buildingUnit ?? ""}
          onChange={(v) => patch("buildingUnit", v)}
        />
        <Field
          label={t("contracts.field.supervisorUnit")}
          value={body.supervisorUnit ?? ""}
          onChange={(v) => patch("supervisorUnit", v)}
        />
        <Field
          label={t("contracts.field.inspectionPerson")}
          value={body.inspectionPerson ?? ""}
          onChange={(v) => patch("inspectionPerson", v)}
        />
        <Field
          label={t("contracts.field.inspectionPhone")}
          value={body.inspectionPhone ?? ""}
          onChange={(v) => patch("inspectionPhone", v)}
        />
        <Field
          label={t("contracts.field.witnessUnit")}
          value={body.witnessUnit}
          onChange={(v) => patch("witnessUnit", v)}
        />
        <Field
          label={t("contracts.field.witness")}
          value={body.witness}
          onChange={(v) => patch("witness", v)}
        />
        <Field
          label={t("contracts.field.witnessPhone")}
          value={body.witnessPhone ?? ""}
          onChange={(v) => patch("witnessPhone", v)}
        />
        <Field
          label={t("contracts.field.contactPerson")}
          value={body.contactPerson ?? ""}
          onChange={(v) => patch("contactPerson", v)}
        />
        <Field
          label={t("contracts.field.contactPhone")}
          value={body.contactPhone ?? ""}
          onChange={(v) => patch("contactPhone", v)}
        />
        <div>
          <Label>{t("common.status")}</Label>
          <select
            className="border rounded h-9 px-2 text-sm bg-white w-full"
            value={body.status}
            onChange={(e) => patch("status", e.target.value as "active" | "archived")}
          >
            <option value="active">{t("contracts.status.active")}</option>
            <option value="archived">{t("contracts.status.archived")}</option>
          </select>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" disabled={submitting} onClick={() => onSubmit(body)}>
          {submitting
            ? t("common.submitting")
            : initial
              ? t("common.save")
              : t("common.create")}
        </Button>
      </DialogFooter>
    </>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
