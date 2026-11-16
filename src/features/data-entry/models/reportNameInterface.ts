// 2026-11-10 人裁：样品信息扩展属性界面的真源 = inspection_report_name_interfaces
// （schema 驱动，参考 param_interfaces 同构）+ links（report_name_code ↔ interface）。
// inspection_report_names.ext_fields 已随契约退役——本 hook 是唯一取数入口。
import { useCallback, useEffect, useState } from "react";
import {
  reportNameInterfacesListReportNameInterfaceLinks,
  reportNameInterfacesListReportNameInterfaces,
} from "@/api/endpoints/report-name-interfaces/report-name-interfaces";
import type { ReportNameInterface, ReportNameInterfaceLink } from "@/api/endpoints/model";
import { parseFormSchema } from "./schema";

/** 扩展属性补录的字段定义（2026-11-10：来源改为报告名称界面 schema 的 fields，
 * 由 schema 形状 { field, label, type: input/number/select, required?, options? } 映射——
 * orval ExtFieldDef 已随契约退役）。 */
export interface ExtFieldDefLike {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "select";
  required?: boolean;
  options?: string[];
  tag?: string;
}

const SCHEMA_TYPE_TO_EXT: Record<string, ExtFieldDefLike["type"]> = {
  input: "text",
  select: "select",
  number: "number",
  textarea: "text",
};

/** 非 hook 版：报告名称 → 扩展属性补录字段（ExtFieldDefLike 形状）；
 * 未挂界面 / 异常 → 空数组。 */
export async function reportNameInterfaceExtFields(
  reportNameCode: string,
): Promise<ExtFieldDefLike[]> {
  try {
    const [ifceRes, linkRes] = await Promise.all([
      reportNameInterfacesListReportNameInterfaces({ page: 1, pageSize: 200 }),
      reportNameInterfacesListReportNameInterfaceLinks(),
    ]);
    const linked = (linkRes.items ?? [])
      .filter((l) => l.reportNameCode === reportNameCode)
      .map((l) => l.reportNameInterfaceCode);
    const ifce = (ifceRes.items ?? []).find((i) => linked.includes(i.code));
    const schema = parseFormSchema(ifce?.config);
    if (!schema) return [];
    return schema.fields.map((f) => ({
      key: f.field,
      label: f.label,
      type: SCHEMA_TYPE_TO_EXT[f.type] ?? "text",
      required: f.required,
      options: f.options,
    }));
  } catch {
    return [];
  }
}

export interface ReportNameInterfaceBundle {
  interfaces: ReportNameInterface[];
  links: ReportNameInterfaceLink[];
  /** 源（界面字典 + links）加载中（REQ-2026-040 T5 透出，T6 消费）——
   * 消费方据以做区域级门控，禁静默空渲染 */
  loading: boolean;
  /** reportNameCode → 表单结构 config；未挂界面返回 undefined */
  configFor: (reportNameCode: string) => Record<string, unknown> | undefined;
  /** reportNameCode → 挂载的界面定义；未挂返回 undefined */
  interfaceFor: (reportNameCode: string) => ReportNameInterface | undefined;
}

export function useReportNameInterfaces(): ReportNameInterfaceBundle {
  const [interfaces, setInterfaces] = useState<ReportNameInterface[]>([]);
  const [links, setLinks] = useState<ReportNameInterfaceLink[]>([]);
  // REQ-2026-040 T5：加载态初始 true，源落定（成功/错误）才 false
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [ifceRes, linkRes] = await Promise.all([
          reportNameInterfacesListReportNameInterfaces({ page: 1, pageSize: 200 }),
          reportNameInterfacesListReportNameInterfaceLinks(),
        ]);
        if (!alive) return;
        setInterfaces(ifceRes.items ?? []);
        setLinks(linkRes.items ?? []);
      } catch {
        // 界面字典缺失不阻塞主流程（扩展属性面板退化为空）
        if (!alive) return;
        setInterfaces([]);
        setLinks([]);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const configFor = useCallback(
    (reportNameCode: string) => {
      const linked = links
        .filter((l) => l.reportNameCode === reportNameCode)
        .map((l) => l.reportNameInterfaceCode);
      const ifce = interfaces.find((i) => linked.includes(i.code));
      return ifce?.config;
    },
    [interfaces, links],
  );

  const interfaceFor = useCallback(
    (reportNameCode: string) => {
      const linked = links
        .filter((l) => l.reportNameCode === reportNameCode)
        .map((l) => l.reportNameInterfaceCode);
      return interfaces.find((i) => linked.includes(i.code));
    },
    [interfaces, links],
  );

  return { interfaces, links, loading, configFor, interfaceFor };
}
