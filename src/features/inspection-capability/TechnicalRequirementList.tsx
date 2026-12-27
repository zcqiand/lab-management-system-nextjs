"use client";
import { useEffect, useMemo, useState } from "react";
import { InlineLoading } from "@/components/app/inline-loading";
// REF src/features/inspection-capability/TechnicalRequirementList.tsx 移植。
// TSOT Phase C2：legacy apiClient/API_ROUTES 全部替换为 orval 生成函数。
// 技术要求主键是 (object, parameter, judgmentStandard) 三段复合键而非 id：
// PUT/DELETE 走契约复合键端点（行内含原始字段，不反解 derived id）。
import {
  technicalRequirementsCreateTechnicalRequirement,
  technicalRequirementsDeleteTechnicalRequirement,
  technicalRequirementsListTechnicalRequirements,
  technicalRequirementsUpdateTechnicalRequirement,
} from "@/api/endpoints/technical-requirements/technical-requirements";
import {
  inspectionDictionaryListObjects,
  inspectionDictionaryListParameters,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import {
  catalogListBrands,
  catalogListGrades,
  catalogListModels,
  catalogListSpecs,
} from "@/api/endpoints/inspection-catalog/inspection-catalog";
import type {
  CreateTechnicalRequirementRequest,
  TechnicalRequirement,
  UpdateTechnicalRequirementRequest,
} from "@/api/endpoints/model";
import { ConfirmModal } from "@/components/ConfirmModal";
import { useI18n } from "@/i18n/use-i18n";
import {
  TwoLevelObjectStandardTree,
  type TreeListItem,
} from "./TwoLevelObjectStandardTree";

/** 行结构 = 契约 TechnicalRequirement + 后端列表补列的 derived id
 *  （tr-<obj>-<param>-<std>，仅作 React key/拖拽 id 用，不再用于寻址）。 */
interface TechRow extends TechnicalRequirement, TreeListItem {
  id: string;
  parameterName?: string;
  // 契约 TechnicalRequirement.sortOrder 必填 vs TreeListItem.sortOrder 可选，
  // 双继承冲突以契约必填侧显式重申收窄（同 CalculationMethodList 的 CalcRow）
  sortOrder: number;
}

interface Opt {
  code: string;
  name: string;
}

const COMPARISONS = ["≥", "≤", "=", "range", "eq"];

/**
 * 四码表下拉（2026-11-14 用户裁定「都用下拉框选择」）：渲染层空占位「——」首项
 * （value=""，2026-11-15 人裁：——不入字典/种子）；既有值不在选项时追加
 * 「当前值」项显示（不静默清值）。
 */
function DictSelect({
  label,
  value,
  options,
  disabled,
  loading,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  disabled?: boolean;
  /** REQ-2026-040 T7 R1：下拉源未到齐时行内「加载中...」替代 select 本体 */
  loading?: boolean;
  onChange: (v: string) => void;
}) {
  const known = options.includes(value);
  return (
    <label className="block">
      <span className="text-xs text-gray-600">{label}</span>
      {loading ? (
        <span className="mt-1 block">
          <InlineLoading className="text-xs text-gray-400" />
        </span>
      ) : (
        <select
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="mt-1 w-full border rounded px-2 py-1.5 disabled:bg-gray-100"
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
  inspectionObjectCode: "",
  inspectionParameterCode: "",
  judgmentStandardCode: "",
  brand: "",
  model: "",
  grade: "",
  spec: "",
  minValue: "",
  maxValue: "",
  comparison: "≥",
  remark: "",
};

export function TechnicalRequirementList({
  dataFn = "M06.F06.I01",
  // 功能树对齐（2026-11-02）：I02=详情 GET、I03=创建 POST、I04=更新 PUT、I05=删除 DELETE
  createDataFn = "M06.F06.I03",
  editDataFn = "M06.F06.I04",
  deleteDataFn = "M06.F06.I05",
}: {
  dataFn?: string;
  createDataFn?: string;
  editDataFn?: string;
  deleteDataFn?: string;
} = {}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  // 编辑中的原始行：PUT 复合键寻址用行内三段键，不再持有 derived id。
  const [editRow, setEditRow] = useState<TechRow | null>(null);
  const [form, setForm] = useState<Record<string, string>>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [objects, setObjects] = useState<Opt[]>([]);
  const [params, setParams] = useState<Opt[]>([]);
  // 四码表选项（2026-11-14 用户裁定：表单四字段下拉化，按检测项目过滤）；
  // item 带 inspectionObjectCode（契约可选，缺省=不过滤进全量）
  const [dictRows, setDictRows] = useState<{
    brands: { inspectionObjectCode?: string; name?: string }[];
    models: { inspectionObjectCode?: string; name?: string }[];
    grades: { inspectionObjectCode?: string; name?: string }[];
    specs: { inspectionObjectCode?: string; name?: string }[];
  }>({ brands: [], models: [], grades: [], specs: [] });
  const [selectedStandard, setSelectedStandard] = useState<string | null>(null);
  const [listVersion, setListVersion] = useState(0);
  // 左树标准节点计数徽标：key=`${obj}|${std}`（全量行一次拉取后客户端聚合；
  // 行数=百级，单独一次请求可接受）
  const [stdCounts, setStdCounts] = useState<Record<string, number>>({});
  // REQ-2026-040 T7 R1（M-3/T1-c2 收口）：表单下拉源（检测项目/检测参数/四码表）
  // 加载门控——任一源未决下拉区渲染行内「加载中...」，全部落定才渲染下拉；
  // 失败落 sourcesError 走既有错误条（role=alert，CalculationMethodList sourcesError
  // T1 先例同款），不静默吞错、表单不阻塞可用（规约 5：错误不算数据，不停永久加载）
  const [sourcesLoading, setSourcesLoading] = useState(true);
  const [sourcesError, setSourcesError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let failed = false;
    // 显式返回 undefined（非 void）：catch 后 promise 归一为 T | undefined，asRows 可收
    const markFail = (): undefined => {
      failed = true;
      return undefined;
    };
    const objectsP = inspectionDictionaryListObjects({ page: 1, pageSize: 1000 })
      .then((r) => setObjects((r.items ?? []) as Opt[]))
      .catch(markFail);
    const paramsP = inspectionDictionaryListParameters({ page: 1, pageSize: 1000 })
      .then((r) => setParams((r.items ?? []) as Opt[]))
      .catch(markFail);
    // 四码表拉全量（行内 inspectionObjectCode 供表单按所选检测项目过滤）；
    // 失败源 resolve undefined（catch 标记 failed 不抛），asRows 容忍 undefined
    const asRows = (r?: { items?: unknown[] }) =>
      (r?.items ?? []) as { inspectionObjectCode?: string; name?: string }[];
    const modelsP = catalogListModels({ page: 1, pageSize: 1000 }).catch(markFail);
    const specsP = catalogListSpecs({ page: 1, pageSize: 1000 }).catch(markFail);
    const gradesP = catalogListGrades({ page: 1, pageSize: 1000 }).catch(markFail);
    const brandsP = catalogListBrands({ page: 1, pageSize: 1000 }).catch(markFail);
    void Promise.all([objectsP, paramsP, modelsP, specsP, gradesP, brandsP]).then(
      ([, , models, specs, grades, brands]) => {
        if (!alive) return;
        setDictRows({
          models: asRows(models),
          specs: asRows(specs),
          grades: asRows(grades),
          brands: asRows(brands),
        });
        if (failed) setSourcesError("techReq.sourcesError");
        setSourcesLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  /** 码表下拉选项：按所选检测项目过滤（行缺 inspectionObjectCode=全对象通用），
   * 去重保序；未选项目时不出任何选项（先选项目再选码表值）；既有值不在选项时
   * 由 DictSelect 追加「当前值」项显示 */
  const dictOptions = (table: "brands" | "models" | "grades" | "specs"): string[] => {
    const obj = form.inspectionObjectCode;
    if (!obj) return [];
    const seen = new Set<string>();
    for (const r of dictRows[table]) {
      if (r.inspectionObjectCode && r.inspectionObjectCode !== obj) continue;
      if (r.name) seen.add(r.name);
    }
    return [...seen];
  };

  // 计数：增删改后 reloadSignal（listVersion）联动重算
  useEffect(() => {
    let alive = true;
    technicalRequirementsListTechnicalRequirements()
      .then((rows) => {
        if (!alive) return;
        const counts: Record<string, number> = {};
        for (const r of (rows ?? []) as TechRow[]) {
          const k = `${r.inspectionObjectCode}|${r.judgmentStandardCode}`;
          counts[k] = (counts[k] ?? 0) + 1;
        }
        setStdCounts(counts);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [listVersion]);

  // 检测参数 code → name 映射（右列显示名称，不显示 IP 码——2026-11-11 用户裁定）
  const paramNameById = useMemo(
    () => new Map(params.map((p) => [p.code, p.name])),
    [params],
  );

  const reloadList = () => {
    // 列表数据版本号：增删改后 +1 强制树 refetch。不能走「null→setTimeout 设回原值」——
    // 批量更新下 React Object.is bailout 吞掉终值相等的状态变化，零重渲染零 refetch
    //（2026-09-13 e2e 三端一致性实测抓出：新建后列表不刷新，react/vue 同场景会刷新）
    setListVersion((v) => v + 1);
  };

  const openCreate = () => {
    setEditRow(null);
    setForm({ ...emptyForm, judgmentStandardCode: selectedStandard ?? "" });
    setError(null);
    setOpen(true);
  };

  const openEdit = (row: TechRow) => {
    setEditRow(row);
    setForm({
      inspectionObjectCode: row.inspectionObjectCode,
      inspectionParameterCode: row.inspectionParameterCode,
      judgmentStandardCode: row.judgmentStandardCode,
      brand: row.brand ?? "",
      model: row.model ?? "",
      grade: row.grade ?? "",
      spec: row.spec ?? "",
      minValue: row.minValue != null ? String(row.minValue) : "",
      maxValue: row.maxValue != null ? String(row.maxValue) : "",
      comparison: row.comparison ?? "≥",
      remark: row.remark ?? "",
    });
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    setError(null);
    // 新建路径三段复合键必填（PUT 路径键取自 editRow 行内原值，不经 form）
    const objectCode = form.inspectionObjectCode ?? "";
    const paramCode = form.inspectionParameterCode ?? "";
    const stdCode = form.judgmentStandardCode ?? "";
    if (!editRow && (!objectCode || !paramCode || !stdCode)) {
      setError("techReq.validation.required");
      return;
    }
    try {
      if (editRow) {
        // 契约 UpdateTechnicalRequirementRequest 不含三段键字段（键在 path 上），
        // 检测项目/检测参数在编辑态语义上不可改（后端按原键定位）。
        const payload: UpdateTechnicalRequirementRequest = {
          brand: form.brand || undefined,
          model: form.model || undefined,
          grade: form.grade || undefined,
          spec: form.spec || undefined,
          minValue: form.minValue === "" ? undefined : Number(form.minValue),
          maxValue: form.maxValue === "" ? undefined : Number(form.maxValue),
          comparison: form.comparison as UpdateTechnicalRequirementRequest["comparison"],
          remark: form.remark || undefined,
        };
        await technicalRequirementsUpdateTechnicalRequirement(
          editRow.inspectionObjectCode,
          editRow.inspectionParameterCode,
          editRow.judgmentStandardCode,
          payload,
        );
      } else {
        const payload: CreateTechnicalRequirementRequest = {
          inspectionObjectCode: objectCode,
          inspectionParameterCode: paramCode,
          judgmentStandardCode: stdCode,
          brand: form.brand || undefined,
          model: form.model || undefined,
          grade: form.grade || undefined,
          spec: form.spec || undefined,
          minValue: form.minValue === "" ? undefined : Number(form.minValue),
          maxValue: form.maxValue === "" ? undefined : Number(form.maxValue),
          comparison: form.comparison as CreateTechnicalRequirementRequest["comparison"],
          remark: form.remark || undefined,
        };
        await technicalRequirementsCreateTechnicalRequirement(payload);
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

  const remove = async (row: TechRow) => {
    if (!confirm(t("techReq.confirmDelete"))) return;
    await technicalRequirementsDeleteTechnicalRequirement(
      row.inspectionObjectCode,
      row.inspectionParameterCode,
      row.judgmentStandardCode,
    );
    if (selectedStandard) reloadList();
  };

  return (
    // @entry M06.F06.I01 技术要求列表页（检测能力模块的「技术要求」路由 /inspection-technical-requirements）
    <div data-fn={dataFn} className="flex flex-col flex-1 min-h-0">
      {/* @entry M06.F06.I02 技术要求新建/编辑按钮（TwoLevelObjectStandardTree 内"新建"+"编辑"） */}
      {/* @entry M06.F06.I05 技术要求删除按钮（TwoLevelObjectStandardTree 内行"删除"） */}
      <TwoLevelObjectStandardTree<TechRow>
        title={t("techReq.title")}
        dataFn={dataFn}
        listName="technical-requirements"
        // 2026-11-11 用户裁定（推翻旧「不按选中标准过滤」决策）：右列按选中
        // 项目+标准双键过滤（契约 list 参数已含三段键，后端 fixtures 路由原生支持）。
        // 旧决策的「新建时填了列表外新标准的行立刻滤没」由树侧关系过滤兜住——
        // 未关联标准本就不出现在树上。注意：react/vue 平铺表格同步此口径前，三端
        // 列表口径暂时分叉（兄弟仓回放清单挂账）。
        listFn={(std, obj) =>
          technicalRequirementsListTechnicalRequirements({
            judgmentStandardCode: std,
            inspectionObjectCode: obj,
          }).then((rows) => (rows ?? []) as TechRow[])
        }
        createDataFn={createDataFn}
        editDataFn={editDataFn}
        deleteDataFn={deleteDataFn}
        sortBy={["inspectionParameterCode", "spec", "model", "grade", "brand"]}
        getItemId={(it) => it.id}
        columns={[
          {
            key: "inspectionParameterCode",
            label: t("techReq.col.parameter"),
            width: "w-32",
            // 显示参数名称（行内 parameterName 缺省时查字典映射，再回退 code）
            render: (it) =>
              paramNameById.get(it.inspectionParameterCode) ??
              it.parameterName ??
              it.inspectionParameterCode,
          },
          // 2026-11-14 用户裁定：排版按 规格→型号→等级→牌号
          { key: "spec", label: t("techReq.col.spec"), width: "w-24" },
          { key: "model", label: t("techReq.col.model"), width: "w-20" },
          { key: "grade", label: t("techReq.col.grade"), width: "w-16" },
          { key: "brand", label: t("techReq.col.brand"), width: "w-24" },
          {
            key: "comparison",
            label: t("techReq.col.comparison"),
            width: "w-20",
            align: "center",
          },
          {
            key: "maxValue",
            label: t("techReq.col.maxValue"),
            width: "w-20",
            align: "right",
          },
          {
            key: "minValue",
            label: t("techReq.col.minValue"),
            width: "w-20",
            align: "right",
          },
        ]}
        reloadSignal={listVersion}
        // REQ-2026-039：技术要求页只看判定挂链——方法标准（GB/T 1346-2024 等
        // TESTING-only）不进树；计算方法页不传此 prop，行为不变。
        standardRoleFilter="JUDGMENT"
        standardCounts={stdCounts}
        selectedStandard={selectedStandard}
        onSelectedStandardChange={setSelectedStandard}
        onCreate={openCreate}
        onEdit={openEdit}
        onDelete={remove}
      />

      <ConfirmModal
        open={open}
        title={editRow ? t("techReq.editTitle") : t("techReq.newTitle")}
        message={
          <div className="space-y-3 text-left text-sm">
            {error && (
              <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
                {t(error)}
              </div>
            )}
            {/* REQ-2026-040 T7 R1：下拉源加载失败错误条（先于加载门控渲染） */}
            {sourcesError && (
              <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
                {t(sourcesError)}
              </div>
            )}
            <label className="block">
              <span className="text-xs text-gray-600">{t("techReq.field.object")}</span>
              {sourcesLoading ? (
                <span className="mt-1 block">
                  <InlineLoading className="text-xs text-gray-400" />
                </span>
              ) : (
                <select
                  aria-label={t("techReq.field.object")}
                  value={form.inspectionObjectCode}
                  disabled={Boolean(editRow)}
                  onChange={(e) =>
                    setForm({ ...form, inspectionObjectCode: e.target.value })
                  }
                  className="mt-1 w-full border rounded px-2 py-1.5 disabled:bg-gray-100"
                >
                  <option value="">{t("techReq.selectObject")}</option>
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
                {t("techReq.field.parameter")}
              </span>
              {sourcesLoading ? (
                <span className="mt-1 block">
                  <InlineLoading className="text-xs text-gray-400" />
                </span>
              ) : (
                <select
                  aria-label={t("techReq.field.parameter")}
                  value={form.inspectionParameterCode}
                  disabled={Boolean(editRow)}
                  onChange={(e) =>
                    setForm({ ...form, inspectionParameterCode: e.target.value })
                  }
                  className="mt-1 w-full border rounded px-2 py-1.5 disabled:bg-gray-100"
                >
                  <option value="">{t("techReq.selectParameter")}</option>
                  {params.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <label className="block">
              <span className="text-xs text-gray-600">{t("techReq.field.standard")}</span>
              <input
                aria-label={t("techReq.field.standard")}
                value={form.judgmentStandardCode}
                disabled={Boolean(editRow)}
                onChange={(e) =>
                  setForm({ ...form, judgmentStandardCode: e.target.value })
                }
                className="mt-1 w-full border rounded px-2 py-1.5 font-mono disabled:bg-gray-100"
                placeholder={t("techReq.placeholder.standard")}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {/* 2026-11-14 用户裁定：四字段下拉化（按检测项目过滤）+ 排版 规格→型号→等级→牌号 */}
              <DictSelect
                label={t("techReq.field.spec")}
                value={form.spec ?? ""}
                options={dictOptions("specs")}
                loading={sourcesLoading}
                onChange={(v) => setForm({ ...form, spec: v })}
              />
              <DictSelect
                label={t("techReq.field.model")}
                value={form.model ?? ""}
                options={dictOptions("models")}
                loading={sourcesLoading}
                onChange={(v) => setForm({ ...form, model: v })}
              />
              <DictSelect
                label={t("techReq.field.grade")}
                value={form.grade ?? ""}
                options={dictOptions("grades")}
                loading={sourcesLoading}
                onChange={(v) => setForm({ ...form, grade: v })}
              />
              <DictSelect
                label={t("techReq.field.brand")}
                value={form.brand ?? ""}
                options={dictOptions("brands")}
                loading={sourcesLoading}
                onChange={(v) => setForm({ ...form, brand: v })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-xs text-gray-600">
                  {t("techReq.field.comparison")}
                </span>
                <select
                  aria-label={t("techReq.field.comparison")}
                  value={form.comparison}
                  onChange={(e) => setForm({ ...form, comparison: e.target.value })}
                  className="mt-1 w-full border rounded px-2 py-1.5"
                >
                  {COMPARISONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-gray-600">
                  {t("techReq.field.minValue")}
                </span>
                <input
                  aria-label={t("techReq.field.minValue")}
                  type="number"
                  value={form.minValue}
                  onChange={(e) => setForm({ ...form, minValue: e.target.value })}
                  className="mt-1 w-full border rounded px-2 py-1.5"
                />
              </label>
              <label className="block">
                <span className="text-xs text-gray-600">
                  {t("techReq.field.maxValue")}
                </span>
                <input
                  aria-label={t("techReq.field.maxValue")}
                  type="number"
                  value={form.maxValue}
                  onChange={(e) => setForm({ ...form, maxValue: e.target.value })}
                  className="mt-1 w-full border rounded px-2 py-1.5"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-xs text-gray-600">{t("techReq.field.remark")}</span>
              <input
                aria-label={t("techReq.field.remark")}
                value={form.remark}
                onChange={(e) => setForm({ ...form, remark: e.target.value })}
                className="mt-1 w-full border rounded px-2 py-1.5"
              />
            </label>
          </div>
        }
        confirmText={t("common.save")}
        loading={false}
        onConfirm={save}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

export default TechnicalRequirementList;
