"use client";
// REF src/features/inspection-capability/AssociationManager.tsx 移植。
// TSOT Phase C2：legacy apiClient/API_ROUTES 全部替换为 orval 生成函数。
// REF 字面 junction/主表路由 → 契约端点的分发表在文件顶部（键封闭，4 类 junction
// + 3 张主表）；组件 Props 形状保持不变（调用方 ReportNameList / ParamInterfaceList
// 不感知迁移）。unlink 按 SSOT 走 @body（不再带 query 双发）。
import { useEffect, useState } from "react";
import { InlineLoading } from "@/components/app/inline-loading";
import { useI18n } from "@/i18n/use-i18n";
import {
  inspectionDictionaryLinkObjectParameter,
  inspectionDictionaryLinkObjectStandard,
  inspectionDictionaryLinkStandardParameter,
  inspectionDictionaryListObjectParameterLinks,
  inspectionDictionaryListObjects,
  inspectionDictionaryListObjectStandardLinks,
  inspectionDictionaryListParameters,
  inspectionDictionaryListStandardParameterLinks,
  inspectionDictionaryListStandards,
  inspectionDictionaryUnlinkObjectParameter,
  inspectionDictionaryUnlinkObjectStandard,
  inspectionDictionaryUnlinkStandardParameter,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import {
  paramInterfacesLinkParamInterface,
  paramInterfacesListParamInterfaceLinks,
  paramInterfacesUnlinkParamInterface,
} from "@/api/endpoints/param-interfaces/param-interfaces";
import {
  reportNamesLinkObjectReportName,
  reportNamesListReportNames,
  reportNamesLinkReportNameParameter,
  reportNamesLinkReportNameStandard,
  reportNamesListObjectReportNameLinks,
  reportNamesListReportNameParameterLinks,
  reportNamesListReportNameStandardLinks,
  reportNamesUnlinkObjectReportName,
  reportNamesUnlinkReportNameParameter,
  reportNamesUnlinkReportNameStandard,
} from "@/api/endpoints/report-names/report-names";
import {
  reportNameInterfacesLinkReportNameInterface,
  reportNameInterfacesListReportNameInterfaceLinks,
  reportNameInterfacesUnlinkReportNameInterface,
} from "@/api/endpoints/report-name-interfaces/report-name-interfaces";
import type {
  InspectionDictionaryListObjectParameterLinksParams,
  InspectionDictionaryListObjectStandardLinksParams,
  InspectionDictionaryListStandardParameterLinksParams,
  InspectionDictionaryUnlinkObjectParameterBody,
  InspectionDictionaryUnlinkObjectStandardBody,
  ObjectParameterLink,
  ObjectReportNameLink,
  ObjectStandardLink,
  ParamInterfaceLink,
  ParamInterfacesUnlinkParamInterfaceBody,
  ReportNameInterfaceLink,
  ReportNameInterfacesListReportNameInterfaceLinksParams,
  ReportNameInterfacesUnlinkReportNameInterfaceBody,
  ReportNameParameterLink,
  ReportNameStandardLink,
  ReportNamesListObjectReportNameLinksParams,
  ReportNamesListReportNameParameterLinksParams,
  ReportNamesListReportNameStandardLinksParams,
  ReportNamesUnlinkObjectReportNameBody,
  ReportNamesUnlinkReportNameParameterBody,
  ReportNamesUnlinkReportNameStandardBody,
  StandardParameterLink,
} from "@/api/endpoints/model";

type Row = Record<string, string>;

/** 8 类 junction 的契约 link CRUD（list 已按 parentCode 过滤）。 */
const JUNCTION_API: Record<
  string,
  {
    list: (parentCode: string) => Promise<Row[]>;
    add: (payload: Row) => Promise<unknown>;
    remove: (payload: Row) => Promise<unknown>;
  }
> = {
  // 项目↔参数（含资质级别）——InspectionCapabilityFormModal「关联检测参数」页签用
  "/inspection-object-parameters": {
    list: (parentCode) =>
      inspectionDictionaryListObjectParameterLinks({
        inspectionObjectCode: parentCode,
      } satisfies InspectionDictionaryListObjectParameterLinksParams).then(
        (r) => (r.items ?? []) as unknown as Row[],
      ),
    add: (p) =>
      inspectionDictionaryLinkObjectParameter(p as unknown as ObjectParameterLink),
    remove: (p) =>
      inspectionDictionaryUnlinkObjectParameter(
        p as unknown as InspectionDictionaryUnlinkObjectParameterBody,
      ),
  },
  // 项目↔标准（含 role 检测/判定依据）——InspectionCapabilityFormModal「关联检测标准」页签用
  "/inspection-object-standards": {
    list: (parentCode) =>
      inspectionDictionaryListObjectStandardLinks({
        inspectionObjectCode: parentCode,
      } satisfies InspectionDictionaryListObjectStandardLinksParams).then(
        (r) => (r.items ?? []) as unknown as Row[],
      ),
    add: (p) =>
      inspectionDictionaryLinkObjectStandard(p as unknown as ObjectStandardLink),
    remove: (p) =>
      inspectionDictionaryUnlinkObjectStandard(
        p as unknown as InspectionDictionaryUnlinkObjectStandardBody,
      ),
  },
  "/inspection-object-report-names": {
    list: (parentCode) =>
      reportNamesListObjectReportNameLinks({
        reportNameCode: parentCode,
      } satisfies ReportNamesListObjectReportNameLinksParams).then(
        // ObjectReportNameLink（纯可选性接口）与 Row 无结构重叠，
        // 需经 unknown 中转（同款 add/remove 的 as unknown as 惯例）
        (r) => (r.items ?? []) as unknown as Row[],
      ),
    add: (p) => reportNamesLinkObjectReportName(p as unknown as ObjectReportNameLink),
    remove: (p) =>
      reportNamesUnlinkObjectReportName(
        p as unknown as ReportNamesUnlinkObjectReportNameBody,
      ),
  },
  "/inspection-report-name-standards": {
    list: (parentCode) =>
      reportNamesListReportNameStandardLinks({
        reportNameCode: parentCode,
      } satisfies ReportNamesListReportNameStandardLinksParams).then(
        (r) => (r.items ?? []) as unknown as Row[],
      ),
    add: (p) => reportNamesLinkReportNameStandard(p as unknown as ReportNameStandardLink),
    remove: (p) =>
      reportNamesUnlinkReportNameStandard(
        p as unknown as ReportNamesUnlinkReportNameStandardBody,
      ),
  },
  "/inspection-report-name-parameters": {
    list: (parentCode) =>
      reportNamesListReportNameParameterLinks({
        reportNameCode: parentCode,
      } satisfies ReportNamesListReportNameParameterLinksParams).then(
        (r) => (r.items ?? []) as unknown as Row[],
      ),
    add: (p) =>
      reportNamesLinkReportNameParameter(p as unknown as ReportNameParameterLink),
    remove: (p) =>
      reportNamesUnlinkReportNameParameter(
        p as unknown as ReportNamesUnlinkReportNameParameterBody,
      ),
  },
  "/inspection-parameter-param-interfaces": {
    list: (parentCode) =>
      paramInterfacesListParamInterfaceLinks({
        paramInterfaceCode: parentCode,
      }).then((r) => (r.items ?? []) as unknown as Row[]),
    add: (p) => paramInterfacesLinkParamInterface(p as unknown as ParamInterfaceLink),
    remove: (p) =>
      paramInterfacesUnlinkParamInterface(
        p as unknown as ParamInterfacesUnlinkParamInterfaceBody,
      ),
  },
  // 样品界面↔报告名称（M06.F09.I06/I07）——SpecimenInterfaceList「关联报告名称」页签用
  "/inspection-report-name-interfaces": {
    list: (parentCode) =>
      reportNameInterfacesListReportNameInterfaceLinks({
        reportNameInterfaceCode: parentCode,
      } satisfies ReportNameInterfacesListReportNameInterfaceLinksParams).then(
        (r) => (r.items ?? []) as unknown as Row[],
      ),
    add: (p) =>
      reportNameInterfacesLinkReportNameInterface(
        p as unknown as ReportNameInterfaceLink,
      ),
    remove: (p) =>
      reportNameInterfacesUnlinkReportNameInterface(
        p as unknown as ReportNameInterfacesUnlinkReportNameInterfaceBody,
      ),
  },
  // 标准↔参数——InspectionCapabilityFormModal「关联检测标准→关联检测参数」页签用
  //（M06.F04.I04；2026-11-16 修复：JUNCTION_API 漏登记此键 → live 红条「未知关联端点」）
  "/inspection-standard-parameters": {
    list: (parentCode) =>
      inspectionDictionaryListStandardParameterLinks({
        inspectionStandardCode: parentCode,
      } satisfies InspectionDictionaryListStandardParameterLinksParams).then(
        (r) => (r.items ?? []) as unknown as Row[],
      ),
    add: (p) =>
      inspectionDictionaryLinkStandardParameter(p as unknown as StandardParameterLink),
    remove: (p) =>
      inspectionDictionaryUnlinkStandardParameter(p as unknown as StandardParameterLink),
  },
};

/** 下拉数据源主表（契约 list 端点，1 页大页拉全量）。 */
const MASTER_LIST: Record<string, () => Promise<Row[]>> = {
  "/inspection-objects": () =>
    inspectionDictionaryListObjects({ page: 1, pageSize: 1000 }).then(
      (r) => (r.items ?? []) as unknown as Row[],
    ),
  "/inspection-standards": () =>
    inspectionDictionaryListStandards({ page: 1, pageSize: 1000 }).then(
      (r) => (r.items ?? []) as unknown as Row[],
    ),
  "/inspection-parameters": () =>
    inspectionDictionaryListParameters({ page: 1, pageSize: 1000 }).then(
      (r) => (r.items ?? []) as unknown as Row[],
    ),
  // 报告名称主表——样品界面「关联报告名称」页签 target 下拉（REQ-2026-042）
  "/report-names": () =>
    reportNamesListReportNames({ page: 1, pageSize: 1000 }).then(
      (r) => (r.items ?? []) as unknown as Row[],
    ),
};

interface ExtraField {
  name: string;
  label: string;
  type?: "text" | "select";
  options?: string[];
  valueLabels?: Record<string, string>; // 枚举值 → 中文呈现（值仍存英文枚举）
  rowPrefix?: Record<string, string>; // 枚举值 → 行内前缀（如【检测依据】/*），有则不再显示后缀
  /**
   * 是否按此字段值分组渲染（替代 rowPrefix）
   * - 设 true：用 valueLabels[role] 作为组标题（如"检测依据"），组内行不再有前缀
   * - 适用于 role 字段（JUDGMENT/TESTING 分组），比行内前缀更可读
   */
  groupBy?: boolean;
  /**
   * 主表源下拉（MASTER_LIST 键，如 /inspection-standards /report-names）。
   * 设了则选项来自主表全量（value=code，label=name——主表列集统一 code/name）。
   */
  sourceEndpoint?: string;
  /**
   * 作用域字段（2026-11-19 用户裁定「增加检测标准，报告名称」）：
   * - 留空=通用：add payload omit 空串键（防止通用 link 被写成绑定空码）
   * - remove payload 不携带（ParamInterfacesUnlinkParamInterfaceBody 双键契约）
   * - 行渲染解析主表名称，未绑显示「通用」
   */
  scope?: boolean;
}

/**
 * prefilter：在 target 下拉之前加一层过滤（如 先选「检测项目」再选「检测参数」）。
 * 工作机制：选 prefilter 值 → 按 filterEndpoint 反查 filterResultKey 集合 → 用来过滤 target 下拉。
 * 实际写入目标的 payload 不含 prefilter 字段——prefilter 只是 UI 收敛手段，不改 API 契约。
 */
interface PrefilterConfig {
  /** prefilter 下拉的标签，如 "检测项目" */
  label: string;
  /** prefilter 列表来源（当前唯一用法：/inspection-objects） */
  endpoint: string;
  /** prefilter 选项 value 字段，如 code */
  valueKey: string;
  /** prefilter 选项显示字段，如 name */
  textKey: string;
  /** prefilter 选中后，用来反查允许 target 集合的 endpoint（当前唯一用法：/inspection-object-parameters） */
  filterEndpoint: string;
  /** 反查时用的 query param key（prefilter value 字段名），如 inspectionObjectCode */
  filterParamKey: string;
  /** 反查结果里 target code 的字段名，如 inspectionParameterCode */
  filterResultKey: string;
}

interface Props {
  ariaLabel: string;
  endpoint: string; // 如 /inspection-object-report-names（查 JUNCTION_API）
  parentParam: string; // 如 reportNameCode
  parentCode: string;
  targetLabel: string; // 如 "检测参数"
  targetEndpoint: string; // 如 /inspection-parameters（查 MASTER_LIST）
  targetParam: string; // 如 inspectionParameterCode
  targetValueKey: string; // 目标下拉 value 字段（通常 code）
  targetTextKey: string; // 目标下拉 显示字段（通常 name）
  /** 额外附加显示字段（如标准的 name），会跟在主文本后以 " · value" 形式追加 */
  targetExtraTextKey?: string;
  extraFields?: ExtraField[]; // role / qualificationLevel+sortOrder
  /** 可选：先选 prefilter 再选 target；设了就启用两级下拉 */
  prefilter?: PrefilterConfig;
  /**
   * 可选：行渲染追加「· 对象名」。开启后会额外拉 object-parameter links 和
   * /api/inspection/objects 全量构建 parameterCode → objectNames[] 映射。
   * 用于"参数跨多对象"场景（如报告名称/参数界面的关联参数页签），让用户看到该参数所归属的检测项目。
   * 同一参数跨多对象时按对象名顺序拼接「· A · B」。默认 false（不拉不渲染）。
   */
  showParameterObjects?: boolean;
  fnId?: string; // data-fn 锚点
}

export function AssociationManager(props: Props) {
  const {
    ariaLabel,
    endpoint,
    parentParam,
    parentCode,
    targetLabel,
    targetEndpoint,
    targetParam,
    targetValueKey,
    targetTextKey,
    targetExtraTextKey,
    extraFields = [],
    prefilter,
    showParameterObjects = false,
    fnId,
  } = props;
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[]>([]);
  // REQ-2026-040：junction list 加载门控——未决渲染行内「加载中...」，
  // 数据/错误到达才渲染（「暂无关联」空态替身不再抢跑，B6 语义收口）
  const [rowsLoading, setRowsLoading] = useState(true);
  const [targets, setTargets] = useState<Row[]>([]);
  const [prefilterOptions, setPrefilterOptions] = useState<Row[]>([]);
  const [prefilterSelected, setPrefilterSelected] = useState("");
  const [allowedTargetCodes, setAllowedTargetCodes] = useState<Set<string> | null>(null);
  const [parameterObjectNames, setParameterObjectNames] = useState<Map<string, string[]>>(
    new Map(),
  );
  // 作用域字段的主表选项缓存（键=sourceEndpoint；下拉与行渲染共用）
  const [scopeMasterRows, setScopeMasterRows] = useState<Record<string, Row[]>>({});
  const [selected, setSelected] = useState("");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 作用域字段行渲染：解析主表名称；未绑（空/缺键）=通用
  const scopeDisplay = (f: ExtraField, r: Row) => {
    const code = r[f.name];
    if (!code) return t("assoc.common");
    const hit = (scopeMasterRows[f.sourceEndpoint ?? ""] ?? []).find(
      (t) => String(t.code ?? "") === code,
    );
    return String(hit?.name ?? code);
  };

  const loadAll = () => {
    const junction = JUNCTION_API[endpoint];
    if (!junction) {
      setError(t("assoc.error.unknownEndpoint", { endpoint }));
      setRows([]);
      setRowsLoading(false);
      return;
    }
    // REQ-2026-040：error 分支（错误条）在 JSX 上先于 loading 门控；错误到达时
    // loading 随 finally 结束，不永久卡加载
    setRowsLoading(true);
    junction
      .list(parentCode)
      .then((items) => setRows(items))
      .catch(() => setError("common.loadFailed"))
      .finally(() => setRowsLoading(false));
    const listTargets = MASTER_LIST[targetEndpoint];
    if (listTargets) {
      listTargets()
        .then((items) => setTargets(items))
        .catch(() => {});
    }
    if (prefilter) {
      const listPrefilter = MASTER_LIST[prefilter.endpoint];
      if (listPrefilter) {
        listPrefilter()
          .then((items) => setPrefilterOptions(items))
          .catch(() => {});
      }
    }
    // 作用域字段：拉主表全量做下拉选项 + code→name 行渲染解析
    for (const f of extraFields) {
      const listMaster = f.sourceEndpoint ? MASTER_LIST[f.sourceEndpoint] : undefined;
      if (listMaster) {
        listMaster()
          .then((items) =>
            setScopeMasterRows((m) => ({ ...m, [f.sourceEndpoint!]: items })),
          )
          .catch(() => {});
      }
    }
    if (showParameterObjects) {
      // 拉 object-parameter links + /api/inspection/objects 全量构建 parameterCode → objectNames[] 映射
      Promise.all([
        inspectionDictionaryListObjectParameterLinks({}),
        inspectionDictionaryListObjects({ page: 1, pageSize: 1000 }),
      ])
        .then(([iop, io]) => {
          const objectNameByCode = new Map<string, string>();
          for (const o of (io.items ?? []) as unknown as Row[]) {
            const c = String(o.code ?? "");
            if (c) objectNameByCode.set(c, String(o.name ?? c));
          }
          const m = new Map<string, string[]>();
          for (const r of (iop.items ?? []) as unknown as Row[]) {
            const p = String(r.inspectionParameterCode ?? "");
            const o = String(r.inspectionObjectCode ?? "");
            if (!p || !o) continue;
            const arr = m.get(p) ?? [];
            const name = objectNameByCode.get(o) ?? o;
            if (!arr.includes(name)) arr.push(name);
            m.set(p, arr);
          }
          setParameterObjectNames(m);
        })
        .catch(() => setParameterObjectNames(new Map()));
    } else {
      setParameterObjectNames(new Map());
    }
  };
  // 仅在父级/target/prefilter 端点切换时重新加载；selected/extra/prefilterSelected 是纯本地表单态，不触发重拉。
  // prefilter 是配置块，调用方按字面量传入；整对象进 deps 会在父级每次 render 都重拉。改按 sub-field 触发。
  // showParameterObjects 是布尔配置，加进 deps 触发一次性拉取（行渲染只读 parameterObjectNames）。
  /* eslint-disable react-hooks/exhaustive-deps -- prefilter 是配置块 */
  useEffect(loadAll, [
    endpoint,
    parentParam,
    parentCode,
    targetEndpoint,
    prefilter?.endpoint,
    showParameterObjects,
  ]);

  // prefilter 选中后，反查允许的 target 集合（当前唯一形态：检测项目 → object-parameter links）
  useEffect(() => {
    if (!prefilter) {
      setAllowedTargetCodes(null);
      return;
    }
    if (!prefilterSelected) {
      setAllowedTargetCodes(null);
      setSelected("");
      return;
    }
    inspectionDictionaryListObjectParameterLinks({
      inspectionObjectCode: prefilterSelected,
    })
      .then((res) => {
        const codes = new Set<string>();
        for (const r of (res.items ?? []) as unknown as Row[]) {
          const c = r[prefilter.filterResultKey];
          if (c) codes.add(String(c));
        }
        setAllowedTargetCodes(codes);
        setSelected(""); // 过滤集变了，target 选中清空
      })
      .catch(() => setError("assoc.error.filterSetFailed"));
  }, [
    prefilterSelected,
    prefilter?.filterEndpoint,
    prefilter?.filterParamKey,
    prefilter?.filterResultKey,
  ]);
  /* eslint-enable react-hooks/exhaustive-deps */

  const add = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    const junction = JUNCTION_API[endpoint];
    if (!junction) {
      setError(t("assoc.error.unknownEndpoint", { endpoint }));
      setBusy(false);
      return;
    }
    const payload: Row = {
      [parentParam]: parentCode,
      [targetParam]: selected,
      ...extra,
    };
    // 作用域字段留空=通用：omit 空串键（防止通用 link 被写成绑定空码）
    for (const f of extraFields) {
      if (f.scope && !payload[f.name]) delete payload[f.name];
    }
    try {
      const body = (await junction.add(payload)) as unknown;
      if (
        body &&
        typeof body === "object" &&
        "message" in (body as { message?: string })
      ) {
        setError((body as { message: string }).message);
      } else {
        setSelected("");
        setExtra({});
        loadAll();
      }
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "assoc.error.addFailed",
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async (targetCode: string, row: Row) => {
    setBusy(true);
    setError(null);
    const junction = JUNCTION_API[endpoint];
    if (!junction) {
      setError(t("assoc.error.unknownEndpoint", { endpoint }));
      setBusy(false);
      return;
    }
    const payload: Row = {
      [parentParam]: parentCode,
      [targetParam]: targetCode,
    };
    for (const f of extraFields) {
      // 作用域不进 unlink body（ParamInterfacesUnlinkParamInterfaceBody 双键契约）
      if (f.scope) continue;
      const v = row[f.name];
      if (v !== undefined) payload[f.name] = v;
    }
    try {
      // 契约 unlink 是 @body 语义（REQ-2026-001 SSOT），不再双发 query。
      await junction.remove(payload);
      loadAll();
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "assoc.error.removeFailed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-fn={fnId} aria-label={ariaLabel} className="space-y-3">
      {error && (
        <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
          {t(error)}
        </div>
      )}
      <ul className="text-sm divide-y">
        {rowsLoading ? (
          <li className="px-1 py-2">
            <InlineLoading />
          </li>
        ) : (
          <>
            {rows.length === 0 && (
              <li className="px-1 py-2 text-gray-400">{t("assoc.empty")}</li>
            )}
            {(() => {
              // 找出第一个声明 groupBy 的字段（通常只一个：role）
              const groupingField = extraFields.find((f) => f.groupBy);
              if (groupingField) {
                // 按 groupingField 值聚合行；空值排到最后
                const groups = new Map<string, Row[]>();
                for (const r of rows) {
                  const k = r[groupingField.name] ?? "";
                  const arr = groups.get(k) ?? [];
                  arr.push(r);
                  groups.set(k, arr);
                }
                const orderedKeys = [...groups.keys()].sort((a, b) => {
                  if (!a) return 1;
                  if (!b) return -1;
                  return a.localeCompare(b);
                });
                const out: React.ReactNode[] = [];
                for (const key of orderedKeys) {
                  if (key) {
                    out.push(
                      <li
                        key={`__hdr_${key}`}
                        className="px-1 pt-3 pb-1 text-xs font-semibold text-gray-700 bg-gray-50 border-b"
                        data-group-hdr={key}
                      >
                        {groupingField.valueLabels?.[key] ?? key}
                      </li>,
                    );
                  }
                  for (const r of groups.get(key) ?? []) {
                    const code = r[targetParam] ?? "";
                    const target = targets.find((t) => t[targetValueKey] === code);
                    const display = target?.[targetTextKey] ?? code;
                    const extraText = targetExtraTextKey
                      ? target?.[targetExtraTextKey]
                      : undefined;
                    out.push(
                      <li
                        key={code + extraFields.map((f) => r[f.name] ?? "").join("#")}
                        className="flex items-center justify-between px-1 py-2"
                      >
                        <span>
                          {display}
                          {extraText && extraText !== display ? ` · ${extraText}` : ""}
                          {showParameterObjects &&
                            (parameterObjectNames.get(code) ?? [])
                              .map((n) => ` · ${n}`)
                              .join("")}
                          {extraFields
                            .filter((f) => !f.rowPrefix && !f.groupBy)
                            .map((f) =>
                              f.scope
                                ? ` · ${f.label}: ${scopeDisplay(f, r)}`
                                : ` · ${f.label}: ${f.valueLabels?.[r[f.name] ?? ""] ?? r[f.name] ?? ""}`,
                            )
                            .join("")}
                        </span>
                        <button
                          type="button"
                          aria-label={t("assoc.removeAria", { code })}
                          disabled={busy}
                          onClick={() => remove(code, r)}
                          className="text-red-600 hover:underline disabled:opacity-40"
                        >
                          {t("assoc.remove")}
                        </button>
                      </li>,
                    );
                  }
                }
                return out;
              }
              // 非分组模式保持原 rowPrefix 行为
              return rows.map((r) => {
                const code = r[targetParam] ?? "";
                const target = targets.find((t) => t[targetValueKey] === code);
                const display = target?.[targetTextKey] ?? code;
                const extraText = targetExtraTextKey
                  ? target?.[targetExtraTextKey]
                  : undefined;
                return (
                  <li
                    key={code + extraFields.map((f) => r[f.name] ?? "").join("#")}
                    className="flex items-center justify-between px-1 py-2"
                  >
                    <span>
                      {extraFields
                        .filter((f) => f.rowPrefix)
                        .map((f) => f.rowPrefix?.[r[f.name] ?? ""] ?? "")
                        .join("")}
                      {display}
                      {extraText && extraText !== display ? ` · ${extraText}` : ""}
                      {showParameterObjects &&
                        (parameterObjectNames.get(code) ?? [])
                          .map((n) => ` · ${n}`)
                          .join("")}
                      {extraFields
                        .filter((f) => !f.rowPrefix)
                        .map((f) =>
                          f.scope
                            ? ` · ${f.label}: ${scopeDisplay(f, r)}`
                            : ` · ${f.label}: ${f.valueLabels?.[r[f.name] ?? ""] ?? r[f.name] ?? ""}`,
                        )
                        .join("")}
                    </span>
                    <button
                      type="button"
                      aria-label={t("assoc.removeAria", { code })}
                      disabled={busy}
                      onClick={() => remove(code, r)}
                      className="text-red-600 hover:underline disabled:opacity-40"
                    >
                      {t("assoc.remove")}
                    </button>
                  </li>
                );
              });
            })()}
          </>
        )}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        {prefilter && (
          <label className="text-sm">
            <span className="text-xs text-gray-600">{prefilter.label}</span>
            <select
              aria-label={t("assoc.selectPrefilterAria", { label: prefilter.label })}
              value={prefilterSelected}
              onChange={(e) => setPrefilterSelected(e.target.value)}
              className="ml-1 border rounded px-2 py-1"
            >
              <option value="">
                {t("assoc.selectPrefilter", { label: prefilter.label })}
              </option>
              {prefilterOptions.map((o) => (
                <option
                  key={o[prefilter.valueKey] ?? ""}
                  value={o[prefilter.valueKey] ?? ""}
                >
                  {o[prefilter.textKey] ?? ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm">
          <span className="text-xs text-gray-600">{targetLabel}</span>
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            disabled={!!prefilter && !prefilterSelected}
            className="ml-1 border rounded px-2 py-1 disabled:opacity-50"
          >
            <option value="">
              {!prefilter
                ? t("assoc.selectTarget", { label: targetLabel })
                : prefilterSelected
                  ? t("assoc.selectTarget", { label: targetLabel })
                  : t("assoc.selectPrefilterFirst", { label: prefilter.label })}
            </option>
            {targets
              .filter(
                (t) =>
                  !allowedTargetCodes ||
                  allowedTargetCodes.has(String(t[targetValueKey] ?? "")),
              )
              .map((t) => {
                const extra = targetExtraTextKey ? t[targetExtraTextKey] : undefined;
                return (
                  <option key={t[targetValueKey] ?? ""} value={t[targetValueKey] ?? ""}>
                    {t[targetTextKey] ?? ""}
                    {extra && extra !== t[targetTextKey] ? ` · ${extra}` : ""}
                  </option>
                );
              })}
          </select>
        </label>
        {extraFields.map((f) => (
          <label key={f.name} className="text-sm">
            <span className="text-xs text-gray-600">{f.label}</span>
            {f.sourceEndpoint ? (
              <select
                value={extra[f.name] ?? ""}
                onChange={(e) => setExtra({ ...extra, [f.name]: e.target.value })}
                className="ml-1 border rounded px-2 py-1"
              >
                <option value="">{t("assoc.any")}</option>
                {(scopeMasterRows[f.sourceEndpoint] ?? []).map((o) => (
                  <option key={String(o.code ?? "")} value={String(o.code ?? "")}>
                    {String(o.name ?? o.code ?? "")}
                  </option>
                ))}
              </select>
            ) : f.type === "select" ? (
              <select
                value={extra[f.name] ?? ""}
                onChange={(e) => setExtra({ ...extra, [f.name]: e.target.value })}
                className="ml-1 border rounded px-2 py-1"
              >
                <option value="">{t("assoc.pick")}</option>
                {(f.options ?? []).map((o) => (
                  <option key={o} value={o}>
                    {f.valueLabels?.[o] ?? o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={extra[f.name] ?? ""}
                onChange={(e) => setExtra({ ...extra, [f.name]: e.target.value })}
                className="ml-1 border rounded px-2 py-1"
              />
            )}
          </label>
        ))}
        <button
          type="button"
          onClick={add}
          disabled={busy || !selected}
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
        >
          {t("assoc.add")}
        </button>
      </div>
    </div>
  );
}

export default AssociationManager;
