"use client";
// REF src/features/inspection-capability/InspectionCapabilityFormModal.tsx 移植。
// 差异：apiClient → @/api/legacy-client；REF 字面路由经 API_ROUTES 映射到
// lab-msw OpenAPI 路由（junction 端点从 /inspection-*-objects 等改为 /api/inspection/links/*）。
import { useEffect, useState } from "react";
import { apiClient, API_ROUTES } from "@/api/legacy-client";
import { AssociationManager } from "./AssociationManager";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useI18n } from "@/i18n/use-i18n";

type Resource = "specialties" | "objects" | "parameters" | "standards";

const TITLES: Record<Resource, string> = {
  specialties: "cap.new.specialties",
  objects: "cap.new.objects",
  parameters: "cap.new.parameters",
  standards: "cap.new.standards",
};

const EDIT_TITLES: Record<Resource, string> = {
  specialties: "cap.edit.specialties",
  objects: "cap.edit.objects",
  parameters: "cap.edit.parameters",
  standards: "cap.edit.standards",
};

/** REF PATHS 键 → lab-msw 路由（API_ROUTES 查表；键集合封闭，必有命中）。 */
const ROUTES: Record<Resource, string> = {
  specialties: API_ROUTES["/inspection-specialties"],
  objects: API_ROUTES["/inspection-objects"],
  parameters: API_ROUTES["/inspection-parameters"],
  standards: API_ROUTES["/inspection-standards"],
};

type FieldType = "text" | "number" | "select" | "checkbox";
interface Field {
  name: string;
  /** i18n 键（cap.field.*），渲染时经 t() */
  label: string;
  type?: FieldType; // 缺省 text
  options?: string[]; // select 用
  required?: boolean;
  placeholder?: string;
  /** 需翻译占位符的 i18n 键（cap.placeholder.*）；缺省用字面 placeholder */
  placeholderKey?: string;
  default?: boolean; // checkbox 新建态默认值（缺省 false）
}

const FIELDS: Record<Resource, Field[]> = {
  specialties: [
    { name: "code", label: "cap.field.code", required: true, placeholder: "SP10" },
    {
      name: "officialNo",
      label: "cap.field.officialNo",
      placeholderKey: "cap.placeholder.officialNo",
    },
    { name: "name", label: "cap.field.name", required: true },
    { name: "isOfficial", label: "cap.field.isOfficial", type: "checkbox" },
    { name: "enabled", label: "cap.field.enabled", type: "checkbox", default: true },
    {
      name: "sortOrder",
      label: "cap.field.sortOrder",
      type: "number",
      placeholder: "999",
    },
  ],
  objects: [
    {
      name: "code",
      label: "cap.field.code",
      required: true,
      placeholder: "OBJ-SP01-P24",
    },
    {
      name: "inspectionSpecialtyCode",
      label: "cap.field.inspectionSpecialtyCode",
      required: true,
      placeholder: "SP01",
    },
    {
      name: "sourceProjectNo",
      label: "cap.field.sourceProjectNo",
      placeholder: "24",
    },
    {
      name: "sourceProjectName",
      label: "cap.field.sourceProjectName",
      placeholderKey: "cap.placeholder.sourceProjectName",
    },
    { name: "name", label: "cap.field.name", required: true },
    {
      name: "isOptionalForQualification",
      label: "cap.field.isOptionalForQualification",
      type: "checkbox",
    },
    { name: "isOfficial", label: "cap.field.isOfficial", type: "checkbox" },
    { name: "enabled", label: "cap.field.enabled", type: "checkbox", default: true },
    {
      name: "sortOrder",
      label: "cap.field.sortOrder",
      type: "number",
      placeholder: "999",
    },
  ],
  parameters: [
    {
      name: "code",
      label: "cap.field.code",
      required: true,
      placeholder: "IP-CUSTOM-1",
    },
    { name: "name", label: "cap.field.name", required: true },
    { name: "unit", label: "cap.field.unit", placeholder: "MPa" },
    {
      name: "sourceType",
      label: "cap.field.sourceType",
      type: "select",
      options: ["official", "custom"],
    },
    {
      name: "sortOrder",
      label: "cap.field.sortOrder",
      type: "number",
      placeholder: "999",
    },
  ],
  standards: [
    {
      name: "code",
      label: "cap.field.code",
      required: true,
      placeholder: "GB/T CUSTOM-2026",
    },
    { name: "name", label: "cap.field.name", required: true },
    { name: "version", label: "cap.field.version", placeholder: "2026" },
    {
      name: "status",
      label: "cap.field.status",
      type: "select",
      options: ["active", "superseded", "draft"],
    },
    { name: "sourceDocumentId", label: "cap.field.sourceDocumentId" },
    {
      name: "sortOrder",
      label: "cap.field.sortOrder",
      type: "number",
      placeholder: "999",
    },
  ],
};

interface Props {
  resource: Resource;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  editing?: { id: string; [k: string]: unknown } | null;
}

type TabKey = "basic" | "assocObject" | "assocStandard" | "assocParameter";

// 编辑态可用页签：基本信息 + 该资源可维护的关联；新建态仅 basic
const ASSOC_TABS: Record<Resource, Array<{ key: TabKey; label: string }>> = {
  specialties: [
    { key: "basic", label: "cap.tab.basic" },
    { key: "assocObject", label: "cap.tab.assocObject" },
  ],
  objects: [
    { key: "basic", label: "cap.tab.basic" },
    { key: "assocStandard", label: "cap.tab.assocStandard" },
    { key: "assocParameter", label: "cap.tab.assocParameter" },
  ],
  parameters: [{ key: "basic", label: "cap.tab.basic" }],
  standards: [
    { key: "basic", label: "cap.tab.basic" },
    { key: "assocParameter", label: "cap.tab.assocParameter" },
  ],
};

export function InspectionCapabilityFormModal({
  resource,
  open,
  onClose,
  onSaved,
  editing = null,
}: Props) {
  const { t } = useI18n();
  const fields = FIELDS[resource];
  const initialValues: Record<string, string> = {};
  for (const f of fields) {
    const ftype = f.type ?? "text";
    if (ftype === "checkbox") initialValues[f.name] = f.default ? "true" : "false";
    else initialValues[f.name] = "";
  }
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [internalOpen, setInternalOpen] = useState(open);
  const [tab, setTab] = useState<TabKey>("basic");
  // 标题栏拖拽（2026-11-18 用户需求）+ 最大化/恢复 + 刷新（2026-11-27 统一对话框头
  // 三钮全量覆盖；刷新=重跑 init effect 把表单重置回初始值）
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);
  const [formResetTick, setFormResetTick] = useState(0);

  useEffect(() => {
    if (open) {
      const init: Record<string, string> = {};
      for (const f of fields) {
        const v = editing ? (editing as Record<string, unknown>)[f.name] : "";
        if (f.type === "checkbox") {
          // 编辑态取现值；新建态取字段默认值（缺省 false）
          if (editing) init[f.name] = v === true || v === "true" ? "true" : "false";
          else init[f.name] = f.default ? "true" : "false";
        } else init[f.name] = v == null ? "" : String(v);
      }
      setValues(init);
      setError(null);
      setTab("basic");
      setInternalOpen(true);
    } else {
      setInternalOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, resource, editing, formResetTick]);

  if (!internalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      const v = values[f.name] ?? "";
      if (f.type === "checkbox") payload[f.name] = v === "true";
      else if (f.type === "number")
        payload[f.name] = v === "" || v == null ? undefined : Number(v);
      else payload[f.name] = v;
    }
    // 保留原有 resource 专属默认值逻辑（objects/specialties/parameters/standards 的 isOfficial/enabled/sourceType/status 等）
    if (resource === "objects") {
      payload.isOfficial = payload.isOfficial ?? false;
      payload.isOptionalForQualification = payload.isOptionalForQualification ?? false;
      payload.enabled = payload.enabled ?? true;
    } else if (resource === "specialties") {
      payload.isOfficial = payload.isOfficial ?? false;
      payload.enabled = payload.enabled ?? true;
    } else if (resource === "parameters") {
      payload.sourceType = payload.sourceType ?? "custom";
    } else if (resource === "standards") {
      payload.status = payload.status ?? "active";
    }
    try {
      const res = editing
        ? await apiClient.put(`${ROUTES[resource]}/${editing.id}`, payload)
        : await apiClient.post(ROUTES[resource], payload);
      if (!res.data || typeof res.data !== "object") {
        setError("cap.error.serverAbnormal");
      } else if ("message" in (res.data as { message?: string })) {
        setError((res.data as { message: string }).message);
      } else {
        onSaved();
        onClose();
      }
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "common.saveFailed";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <form
        onSubmit={handleSubmit}
        style={panelStyle}
        className={`bg-white shadow-xl w-full max-w-2xl p-5 flex flex-col ${
          maximized
            ? "h-full max-h-full max-w-none rounded-none"
            : "rounded-lg max-h-[85vh]"
        }`}
      >
        <div className="flex items-center justify-between shrink-0">
          <h3
            onPointerDown={onHeaderPointerDown}
            className="text-lg font-semibold cursor-move select-none"
          >
            {t(editing ? EDIT_TITLES[resource] : TITLES[resource])}
          </h3>
          <DialogHeaderActions
            onClose={onClose}
            maximized={maximized}
            onToggleMaximize={toggleMaximize}
            onRefresh={() => setFormResetTick((n) => n + 1)}
          />
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3">
          {error && (
            <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
              {t(error)}
            </div>
          )}
          {editing && (
            <div className="flex gap-2 border-b" role="tablist">
              {ASSOC_TABS[resource].map((tabDef) => (
                <button
                  key={tabDef.key}
                  type="button"
                  aria-label={t(tabDef.label)}
                  onClick={() => setTab(tabDef.key)}
                  className={`px-3 py-1.5 text-sm ${
                    tab === tabDef.key
                      ? "border-b-2 border-blue-600 text-blue-600"
                      : "text-gray-500"
                  }`}
                >
                  {t(tabDef.label)}
                </button>
              ))}
            </div>
          )}
          {(!editing || tab === "basic") && (
            <div className="space-y-3">
              {fields.map((f) => {
                const ftype = f.type ?? "text";
                if (ftype === "checkbox") {
                  return (
                    <label key={f.name} className="text-sm flex items-center gap-2">
                      <input
                        type="checkbox"
                        aria-label={t(f.label)}
                        checked={values[f.name] === "true"}
                        onChange={(e) =>
                          setValues({
                            ...values,
                            [f.name]: e.target.checked ? "true" : "false",
                          })
                        }
                        disabled={!!editing && f.name === "code"}
                      />
                      <span className="text-xs font-medium text-gray-600">
                        {t(f.label)}
                      </span>
                    </label>
                  );
                }
                if (ftype === "select") {
                  return (
                    <label key={f.name} className="block text-sm">
                      <span className="text-xs font-medium text-gray-600">
                        {t(f.label)}
                      </span>
                      <select
                        aria-label={t(f.label)}
                        value={values[f.name] ?? ""}
                        onChange={(e) =>
                          setValues({ ...values, [f.name]: e.target.value })
                        }
                        className="mt-1 w-full border rounded px-2 py-1.5"
                      >
                        {(f.options ?? []).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }
                // text 型共用 input
                return (
                  <label key={f.name} className="block text-sm">
                    <span className="text-xs font-medium text-gray-600">
                      <span>{t(f.label)}</span>
                      {f.required ? " *" : ""}
                    </span>
                    <input
                      aria-label={t(f.label)}
                      type={f.type === "number" ? "number" : "text"}
                      value={values[f.name] ?? ""}
                      onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                      placeholder={f.placeholderKey ? t(f.placeholderKey) : f.placeholder}
                      className="mt-1 w-full border rounded px-2 py-1.5"
                      required={f.required}
                      disabled={!!editing && f.name === "code"}
                    />
                  </label>
                );
              })}
            </div>
          )}
          {editing && tab === "assocObject" && resource === "specialties" && (
            // @entry M06.F02.I05 关联检测专项（专项↔项目多对多）
            <AssociationManager
              ariaLabel={t("cap.tab.assocObject")}
              endpoint="/inspection-specialty-objects"
              parentParam="inspectionSpecialtyCode"
              parentCode={String((editing as Record<string, unknown>).code ?? "")}
              targetLabel={t("cap.object")}
              targetEndpoint="/inspection-objects"
              targetParam="inspectionObjectCode"
              targetValueKey="code"
              targetTextKey="name"
              fnId="M06.F02.I05"
            />
          )}
          {editing && tab === "assocStandard" && resource === "objects" && (
            // @entry M06.F01.I05 关联检测依据(role=TESTING) / 关联判定依据(role=JUDGMENT)
            <AssociationManager
              ariaLabel={t("cap.tab.assocStandard")}
              endpoint="/inspection-object-standards"
              parentParam="inspectionObjectCode"
              parentCode={String((editing as Record<string, unknown>).code ?? "")}
              targetLabel={t("cap.standard")}
              targetEndpoint="/inspection-standards"
              targetParam="inspectionStandardCode"
              targetValueKey="code"
              targetTextKey="name"
              targetExtraTextKey="code" // 显示 name · code（「通用硅酸盐水泥 · GB 175-2023」）
              extraFields={[
                {
                  name: "role",
                  label: t("cap.field.standardRole"),
                  type: "select",
                  options: ["TESTING", "JUDGMENT"],
                  valueLabels: {
                    TESTING: t("cap.role.TESTING"),
                    JUDGMENT: t("cap.role.JUDGMENT"),
                  },
                  groupBy: true, // 按 role 分组显示（"检测依据" / "判定依据" 各自一段）
                },
              ]}
              fnId="M06.F01.I05"
            />
          )}
          {editing && tab === "assocParameter" && resource === "objects" && (
            // @entry M06.F02.I07 关联检测参数（项目↔参数多对多，含资质级别）
            // prefilter 设计：项目上下文天然按 inspectionObjectCode 过滤参数列表，与"先选检测项目→过滤参数"等效；
            // 故未启用组件层 prefilter。详见 REQ-2026-011 §「没把握的地方」#5。
            <AssociationManager
              ariaLabel={t("cap.tab.assocParameter")}
              endpoint="/inspection-object-parameters"
              parentParam="inspectionObjectCode"
              parentCode={String((editing as Record<string, unknown>).code ?? "")}
              targetLabel={t("cap.parameter")}
              targetEndpoint="/inspection-parameters"
              targetParam="inspectionParameterCode"
              targetValueKey="code"
              targetTextKey="name"
              targetExtraTextKey="unit" // 显示 name · unit（「凝结时间 · min」）
              extraFields={[
                {
                  name: "qualificationLevel",
                  label: t("cap.field.qualificationLevel"),
                  type: "select",
                  options: ["QUALIFIED", "RESTRICTED"],
                  valueLabels: {
                    QUALIFIED: t("cap.level.QUALIFIED"),
                    RESTRICTED: t("cap.level.RESTRICTED"),
                  },
                  rowPrefix: { QUALIFIED: "*", RESTRICTED: "" },
                },
              ]}
              fnId="M06.F02.I07"
            />
          )}
          {editing && tab === "assocParameter" && resource === "standards" && (
            // @entry M06.F04.I04 检测标准-检测参数关联（prefilter：先选检测项目→过滤参数，UX 见 REQ-2026-011）
            <AssociationManager
              ariaLabel={t("cap.tab.assocParameter")}
              endpoint="/inspection-standard-parameters"
              parentParam="inspectionStandardCode"
              parentCode={String((editing as Record<string, unknown>).code ?? "")}
              targetLabel={t("cap.parameter")}
              targetEndpoint="/inspection-parameters"
              targetParam="inspectionParameterCode"
              targetValueKey="code"
              targetTextKey="name"
              targetExtraTextKey="unit" // 显示 name · unit
              prefilter={{
                label: t("cap.object"),
                endpoint: "/inspection-objects",
                valueKey: "code",
                textKey: "name",
                filterEndpoint: "/inspection-object-parameters",
                filterParamKey: "inspectionObjectCode",
                filterResultKey: "inspectionParameterCode",
              }}
              fnId="M06.F04.I04"
            />
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-sm border rounded hover:bg-gray-100"
            disabled={submitting}
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? t("cap.saving") : t("common.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default InspectionCapabilityFormModal;
