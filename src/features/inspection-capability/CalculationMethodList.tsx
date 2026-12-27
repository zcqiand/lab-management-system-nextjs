"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
// REF src/features/inspection-capability/CalculationMethodList.tsx 移植。
// TSOT Phase C2：legacy apiClient/API_ROUTES 全部替换为 orval 生成函数。
// 计算方法主键是 (inspectionObjectCode, inspectionParameterCode) 复合键而非 id：
// PUT/DELETE 走契约复合键端点（行内含原始字段，不反解 derived id）。
import { MarkdownRemark } from "@/components/app/markdown-remark";
import {
  calculationMethodsCreateCalculationMethod,
  calculationMethodsDeleteCalculationMethod,
  calculationMethodsListCalculationMethods,
  calculationMethodsUpdateCalculationMethod,
} from "@/api/endpoints/calculation-methods/calculation-methods";
import {
  inspectionDictionaryListObjects,
  inspectionDictionaryListParameters,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import type {
  CalculationMethod,
  CalculationMethodsListCalculationMethodsParams,
  CreateCalculationMethodRequest,
  UpdateCalculationMethodRequest,
} from "@/api/endpoints/model";
import { InlineLoading } from "@/components/app/inline-loading";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";
import {
  TwoLevelObjectStandardTree,
  type TreeListItem,
} from "./TwoLevelObjectStandardTree";

/** 行结构 = 契约 CalculationMethod + 后端列表补列的 derived id（cr-<obj>-<param>，
 *  仅作 React key/拖拽 id 用，不再用于寻址）。 */
interface CalcRow extends CalculationMethod, TreeListItem {
  id: string;
  parameterName?: string;
  // 契约 CalculationMethod.sortOrder 必填 vs TreeListItem.sortOrder 可选，
  // 双继承冲突以契约必填侧显式重申收窄
  sortOrder: number;
}

interface Opt {
  code: string;
  name: string;
}

const ALGORITHMS = [
  "simple_avg",
  "compressive_strength",
  "flexural_strength",
  "steel_tensile",
  "formula",
  "manual",
];
const emptyForm = {
  inspectionObjectCode: "",
  inspectionParameterCode: "",
  testingStandardCode: "",
  algorithmType: "manual",
  remark: "",
};

export function CalculationMethodList() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  // 编辑中的原始行：PUT 复合键寻址用行内 inspectionObjectCode/ParameterCode，
  // 不再持有 derived id。
  const [editRow, setEditRow] = useState<CalcRow | null>(null);
  const [form, setForm] = useState<Record<string, string>>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [objects, setObjects] = useState<Opt[]>([]);
  const [params, setParams] = useState<Opt[]>([]);
  // REQ-2026-040：表单下拉源（检测项目/检测参数）加载门控——任一源未决下拉区
  // 渲染「加载中...」，全部落定才渲染下拉；失败落 sourcesError 走既有错误条
  // （role=alert，保存错误条同款样式），不永久卡加载
  const [sourcesLoading, setSourcesLoading] = useState(true);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [selectedStandard, setSelectedStandard] = useState<string | null>(null);
  const [listVersion, setListVersion] = useState(0);
  // 标准旁统计数量（与技术要求页同款：obj|std → 条数，增删改后 reloadList 联动重算）
  const [stdCounts, setStdCounts] = useState<Record<string, number>>({});
  // 检测参数列显示名称（2026-11-17 用户裁）：行内 parameterName 后端常缺省，
  // 字典映射兜底先行，最后回退码——TechnicalRequirementList 2026-11-11 先例同款
  const paramNameById = useMemo(
    () => new Map(params.map((p) => [p.code, p.name])),
    [params],
  );

  // 计数：增删改后 reloadSignal（listVersion）联动重算
  useEffect(() => {
    let alive = true;
    calculationMethodsListCalculationMethods()
      .then((rows) => {
        if (!alive) return;
        const counts: Record<string, number> = {};
        for (const r of (rows ?? []) as CalcRow[]) {
          const std = r.testingStandardCode;
          if (!std) continue;
          const k = `${r.inspectionObjectCode}|${std}`;
          counts[k] = (counts[k] ?? 0) + 1;
        }
        setStdCounts(counts);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [listVersion]);

  // 弹窗统一件族（2026-12-01 用户反馈「编辑计算方法对话框不能拖拽，最大化，刷新，
  // 关闭，跟其他对话框要对齐」）：ConfirmModal 退役，改 useDialogDrag +
  // useDialogMaximize + DialogHeaderActions（ParamInterfaceList 同款形状）。
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);

  // 下拉源加载（抽成 loadSources：初始挂载 + 弹窗头「刷新数据」钮共用一函数）
  const loadSources = useCallback(() => {
    let alive = true;
    let failed = false;
    setSourcesLoading(true);
    setSourcesError(null);
    const objectsP = inspectionDictionaryListObjects({ page: 1, pageSize: 1000 })
      .then((r) => setObjects((r.items ?? []) as Opt[]))
      .catch(() => {
        failed = true;
      });
    const paramsP = inspectionDictionaryListParameters({ page: 1, pageSize: 1000 })
      .then((r) => setParams((r.items ?? []) as Opt[]))
      .catch(() => {
        failed = true;
      });
    void Promise.all([objectsP, paramsP]).then(() => {
      if (!alive) return;
      if (failed) setSourcesError("calcMethod.sourcesError");
      setSourcesLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // 跟踪当前选中的检测标准（树组件用内部状态，这里提升上来让保存/删除后能刷新）
  useEffect(() => loadSources(), [loadSources]);

  const reloadList = () => {
    // 列表数据版本号：增删改后 +1 强制树 refetch。不能走「null→setTimeout 设回原值」——
    // 批量更新下 React Object.is bailout 吞掉终值相等的状态变化，零重渲染零 refetch
    //（2026-09-13 e2e 三端一致性实测抓出）
    setListVersion((v) => v + 1);
  };

  const openCreate = () => {
    setEditRow(null);
    setForm({ ...emptyForm, testingStandardCode: selectedStandard ?? "" });
    setError(null);
    setOpen(true);
  };

  const openEdit = (row: CalcRow) => {
    setEditRow(row);
    setForm({
      inspectionObjectCode: row.inspectionObjectCode,
      inspectionParameterCode: row.inspectionParameterCode,
      testingStandardCode: row.testingStandardCode ?? "",
      algorithmType: row.algorithmType,
      remark: row.remark ?? "",
    });
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    setError(null);
    // 新建路径复合键两段必填（PUT 路径键取自 editRow 行内原值，不经 form）
    const objectCode = form.inspectionObjectCode ?? "";
    const paramCode = form.inspectionParameterCode ?? "";
    if (!editRow && (!objectCode || !paramCode)) {
      setError("calcMethod.validation.required");
      return;
    }
    try {
      if (editRow) {
        // 契约 UpdateCalculationMethodRequest 不含复合键字段（键在 path 上），
        // 检测项目/检测参数两个下拉在编辑态语义上不可改（后端按原键定位）。
        const payload: UpdateCalculationMethodRequest = {
          testingStandardCode: form.testingStandardCode || undefined,
          algorithmType: (form.algorithmType ||
            "manual") as UpdateCalculationMethodRequest["algorithmType"],
          remark: form.remark || undefined,
        };
        await calculationMethodsUpdateCalculationMethod(
          editRow.inspectionObjectCode,
          editRow.inspectionParameterCode,
          payload,
        );
      } else {
        const payload: CreateCalculationMethodRequest = {
          inspectionObjectCode: objectCode,
          inspectionParameterCode: paramCode,
          testingStandardCode: form.testingStandardCode || undefined,
          algorithmType:
            form.algorithmType as CreateCalculationMethodRequest["algorithmType"],
          remark: form.remark || undefined,
        };
        await calculationMethodsCreateCalculationMethod(payload);
      }
      setOpen(false);
      if (selectedStandard) reloadList();
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "common.saveFailed",
      );
    }
  };

  const remove = async (row: CalcRow) => {
    if (!confirm(t("calcMethod.confirmDelete"))) return;
    await calculationMethodsDeleteCalculationMethod(
      row.inspectionObjectCode,
      row.inspectionParameterCode,
    );
    if (selectedStandard) reloadList();
  };

  return (
    <div data-fn="M06.F05.I01" className="flex flex-col flex-1 min-h-0">
      {/* @entry M06.F05.I02 计算方法新建/编辑按钮（TwoLevelObjectStandardTree 内"新建"+"编辑"） */}
      {/* @entry M06.F05.I05 计算方法删除按钮（TwoLevelObjectStandardTree 内行"删除"） */}
      <TwoLevelObjectStandardTree<CalcRow>
        title={t("calcMethod.title")}
        dataFn="M06.F05.I01"
        // REQ-2026-039（用户四裁）：计算方法页按检测依据（TESTING）过滤标准树，
        // 与技术要求页（JUDGMENT）对称；树组件内 links 失败回退聚合列过滤。
        standardRoleFilter="TESTING"
        standardCounts={stdCounts}
        standardCountTitle={t("calcMethod.standardCountTitle")}
        listName="calculation-methods"
        listFn={(standardCode) => {
          // 契约参数集只有 inspectionObjectCode/inspectionParameterCode；
          // 后端支持 testingStandardCode 过滤（spec gap），交叉类型透传保持线上行为。
          const listParams: CalculationMethodsListCalculationMethodsParams & {
            testingStandardCode?: string;
          } = { testingStandardCode: standardCode };
          return calculationMethodsListCalculationMethods(listParams).then(
            (rows) => (rows ?? []) as CalcRow[],
          );
        }}
        createDataFn="M06.F05.I02"
        editDataFn="M06.F05.I02"
        deleteDataFn="M06.F05.I05"
        sortBy={["inspectionParameterCode", "spec", "model", "brand", "grade"]}
        getItemId={(it) => it.id}
        columns={[
          {
            key: "inspectionParameterCode",
            label: t("calcMethod.col.parameter"),
            width: "w-32",
            render: (it) =>
              paramNameById.get(it.inspectionParameterCode) ??
              it.parameterName ??
              it.inspectionParameterCode,
          },
          { key: "spec", label: t("calcMethod.col.spec"), width: "w-24" },
          { key: "model", label: t("calcMethod.col.model"), width: "w-20" },
          { key: "brand", label: t("calcMethod.col.brand"), width: "w-24" },
          { key: "grade", label: t("calcMethod.col.grade"), width: "w-16" },
          {
            key: "algorithmType",
            label: t("calcMethod.col.algorithmType"),
            width: "w-28",
            align: "center",
          },
          // 2026-12-02 用户指令「网格列表增加说明，即放预览内容」：备注 Markdown
          // 以预览内容上列（MarkdownRemark 行内公式，同编辑弹窗预览面）——翻案
          // 2026-11-18「列表不挂备注列」裁；空备注行走树组件空占位「——」
          {
            key: "remark",
            label: t("calcMethod.col.remark"),
            width: "flex-1 min-w-40",
            render: (it) => <MarkdownRemark text={it.remark ?? ""} className="text-sm" />,
          },
        ]}
        reloadSignal={listVersion}
        selectedStandard={selectedStandard}
        onSelectedStandardChange={setSelectedStandard}
        onCreate={openCreate}
        onEdit={openEdit}
        onDelete={remove}
      />

      {open && (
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
                {editRow ? t("calcMethod.editTitle") : t("calcMethod.newTitle")}
              </h3>
              <DialogHeaderActions
                onClose={() => setOpen(false)}
                maximized={maximized}
                onToggleMaximize={toggleMaximize}
                onRefresh={loadSources}
              />
            </div>

            {/* 内容区自滚，标题栏固定（2026-11-27 用户反馈：滚动条只滚内容不滚标题栏） */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3">
              <div className="space-y-3 text-left text-sm">
                {error && (
                  <div
                    role="alert"
                    className="text-red-600 text-sm bg-red-50 p-2 rounded"
                  >
                    {t(error)}
                  </div>
                )}
                {/* REQ-2026-040：下拉源加载失败错误条（先于加载门控渲染） */}
                {sourcesError && (
                  <div
                    role="alert"
                    className="text-red-600 text-sm bg-red-50 p-2 rounded"
                  >
                    {t(sourcesError)}
                  </div>
                )}
                <label className="block">
                  <span className="text-xs text-gray-600">
                    {t("calcMethod.field.object")}
                  </span>
                  {sourcesLoading ? (
                    <span className="mt-1 block">
                      <InlineLoading className="text-xs text-gray-400" />
                    </span>
                  ) : (
                    <select
                      aria-label={t("calcMethod.field.object")}
                      value={form.inspectionObjectCode}
                      disabled={Boolean(editRow)}
                      onChange={(e) =>
                        setForm({ ...form, inspectionObjectCode: e.target.value })
                      }
                      className="mt-1 w-full border rounded px-2 py-1.5 disabled:bg-gray-100"
                    >
                      <option value="">{t("calcMethod.selectObject")}</option>
                      {objects.map((o) => (
                        <option key={o.code} value={o.code}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
                <label className="block">
                  <span className="text-xs text-gray-600">
                    {t("calcMethod.field.parameter")}
                  </span>
                  {sourcesLoading ? (
                    <span className="mt-1 block">
                      <InlineLoading className="text-xs text-gray-400" />
                    </span>
                  ) : (
                    <select
                      aria-label={t("calcMethod.field.parameter")}
                      value={form.inspectionParameterCode}
                      disabled={Boolean(editRow)}
                      onChange={(e) =>
                        setForm({ ...form, inspectionParameterCode: e.target.value })
                      }
                      className="mt-1 w-full border rounded px-2 py-1.5 disabled:bg-gray-100"
                    >
                      <option value="">{t("calcMethod.selectParameter")}</option>
                      {params.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
                <label className="block">
                  <span className="text-xs text-gray-600">
                    {t("calcMethod.field.standard")}
                  </span>
                  <input
                    aria-label={t("calcMethod.field.standard")}
                    value={form.testingStandardCode}
                    onChange={(e) =>
                      setForm({ ...form, testingStandardCode: e.target.value })
                    }
                    className="mt-1 w-full border rounded px-2 py-1.5 font-mono"
                    placeholder={t("calcMethod.placeholder.standard")}
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-gray-600">
                    {t("calcMethod.field.algorithmType")}
                  </span>
                  <select
                    aria-label={t("calcMethod.field.algorithmType")}
                    value={form.algorithmType}
                    onChange={(e) => setForm({ ...form, algorithmType: e.target.value })}
                    className="mt-1 w-full border rounded px-2 py-1.5"
                  >
                    {ALGORITHMS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs text-gray-600">
                    {t("calcMethod.field.remark")}
                  </span>
                  <textarea
                    aria-label={t("calcMethod.field.remark")}
                    value={form.remark}
                    rows={4}
                    onChange={(e) => setForm({ ...form, remark: e.target.value })}
                    placeholder={t("calcMethod.placeholder.remark")}
                    className="mt-1 w-full border rounded px-2 py-1.5"
                  />
                </label>
                {(form.remark ?? "").trim() !== "" && (
                  <div className="border rounded px-2 py-1.5 bg-gray-50">
                    <span className="text-xs text-gray-400">
                      {t("calcMethod.preview")}
                    </span>
                    <MarkdownRemark text={form.remark ?? ""} className="text-sm mt-1" />
                  </div>
                )}
              </div>
              {/* footer（原 ConfirmModal 取消/保存语义不变；关闭走标题栏钮） */}
              <div className="flex justify-between gap-2 pt-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3 py-1.5 text-sm border rounded hover:bg-gray-100"
                >
                  {t("common.cancel")}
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
          </div>
        </div>
      )}
    </div>
  );
}

export default CalculationMethodList;
