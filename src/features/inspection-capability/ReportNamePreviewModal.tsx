"use client";
// 报告名称界面预览弹窗（2026-11-17 用户需求：预览界面包括样品界面，参数界面）。
// 按报告名拉两条链并上下两段堆叠渲染（用户裁定），全部只读 + mock 样品，
// 复用 ParamInterfacePreviewModal 同款 DynamicFormRenderer 渲染面：
// - 样品界面链：report-name-interfaces links（按 reportNameCode）→ 界面详情 config
// - 参数界面链：report-names 参数 links → param-interfaces links 归并
//   （reportNameCode 专属优先、null 通用兜底）→ 界面详情 config
// 零后端改动（全 SDK 现有端点）；data-fn=M06.F09.I02（样品界面链数据源行，
// SpecimenInterfaceList 预览同款先例，不新增 shared 树行）。
import { useEffect, useState } from "react";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import { buildPreviewProps, type PreviewInterfaceRow } from "./previewSampleMock";
import {
  reportNameInterfacesListReportNameInterfaces,
  reportNameInterfacesListReportNameInterfaceLinks,
} from "@/api/endpoints/report-name-interfaces/report-name-interfaces";
import { reportNamesListReportNameParameterLinks } from "@/api/endpoints/report-names/report-names";
import {
  paramInterfacesListParamInterfaces,
  paramInterfacesListParamInterfaceLinks,
} from "@/api/endpoints/param-interfaces/param-interfaces";
import { inspectionDictionaryListParameters } from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import type { ParamInterface } from "@/api/endpoints/model";
import { InlineLoading } from "@/components/app/inline-loading";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogDrag } from "@/hooks/use-dialog-drag";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useI18n } from "@/i18n/use-i18n";

type InterfaceRow = PreviewInterfaceRow & { code: string };

/** 单条参数界面项：参数码 + 参数名（卡头显示）+ 命中的界面（未命中 = 缺卡，渲染占位） */
type ParamEntry = {
  paramCode: string;
  paramName?: string;
  iface: ParamInterface | null;
};

export function ReportNamePreviewModal({
  code,
  name,
  onClose,
  fnId = "M06.F09.I02",
}: {
  code: string;
  name?: string;
  onClose: () => void;
  /** data-fn 锚点（缺省样品界面链数据源行） */
  fnId?: string;
}) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [specimenRows, setSpecimenRows] = useState<InterfaceRow[]>([]);
  const [paramEntries, setParamEntries] = useState<ParamEntry[]>([]);
  // 刷新钮（2026-11-27 统一对话框头）：bump 重跑六端点预览装载 effect
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 界面真身走列表全量回显客户端 join（hub 无 GET /:code 详情端点；
      // 量级 param-interfaces 39 行 / report-name-interfaces 5 行，全量拉零成本）
      const BIG = 10000;
      try {
        const [rniLinks, rniList, rnParams, piLinks, piList, paramList] =
          await Promise.all([
            reportNameInterfacesListReportNameInterfaceLinks({ reportNameCode: code }),
            reportNameInterfacesListReportNameInterfaces({ page: 1, pageSize: BIG }),
            reportNamesListReportNameParameterLinks({ reportNameCode: code }),
            paramInterfacesListParamInterfaceLinks(),
            paramInterfacesListParamInterfaces({ page: 1, pageSize: BIG }),
            // 参数字典（卡排序真源，2026-11-18 用户裁定：参数界面段按检测参数排序）
            inspectionDictionaryListParameters({ page: 1, pageSize: BIG }),
          ]);
        // 样品界面：报告名 ↔ 界面 links ∩ 界面列表
        const sriCodes = new Set(
          (rniLinks?.items ?? []).map((l) => l.reportNameInterfaceCode),
        );
        const specimen = (rniList?.items ?? []).filter((r) => sriCodes.has(r.code));
        // 参数界面：报告名 ↔ 参数 links → param-interface links 归并 ∩ 界面列表
        const paramCodes0 = (rnParams?.items ?? []).map((l) => l.inspectionParameterCode);
        const piByCode = new Map((piList?.items ?? []).map((r) => [r.code, r]));
        // 参数名真源（检测参数字典）——卡头显示参数名（2026-11-18 用户裁定：
        // 卡头原取界面名，同界面多参数（cement-flexural × IP-0555/0557）两卡一模一样）
        const nameByCode = new Map((paramList?.items ?? []).map((p) => [p.code, p.name]));
        // 排序：参数 sort_order 升序（msw 回显序不可控，显式排），码次序兜底
        const sortBy = new Map(
          (paramList?.items ?? []).map((p) => [
            p.code,
            p.sortOrder ?? Number.MAX_SAFE_INTEGER,
          ]),
        );
        const paramCodes = [...paramCodes0].sort(
          (a, b) =>
            (sortBy.get(a) ?? Number.MAX_SAFE_INTEGER) -
              (sortBy.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b),
        );
        const entries: ParamEntry[] = paramCodes.map((pc) => {
          const candidates = (piLinks?.items ?? []).filter(
            (l) => l.inspectionParameterCode === pc,
          );
          // 归并：报告名专属 link 优先，其余取通用（reportNameCode 空）兜底
          const hit =
            candidates.find((l) => l.reportNameCode === code) ??
            candidates.find((l) => !l.reportNameCode);
          return {
            paramCode: pc,
            paramName: nameByCode.get(pc),
            iface: hit ? (piByCode.get(hit.paramInterfaceCode) ?? null) : null,
          };
        });
        if (cancelled) return;
        setSpecimenRows(
          specimen.map((r) => ({
            code: r.code,
            name: r.name ?? undefined,
            version: r.version,
            config: (r.config ?? null) as PreviewInterfaceRow["config"],
          })),
        );
        setParamEntries(entries);
        setLoading(false);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, reloadTick]);

  const missing = paramEntries.filter((e) => !e.iface).length;
  // 标题栏拖拽（2026-11-18 用户需求）+ 最大化/恢复（2026-11-27 用户需求）
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("preview.reportAria", { name: name ?? code })}
      data-fn={fnId}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
    >
      <div
        style={panelStyle}
        className={`bg-white shadow-xl w-full p-5 flex flex-col space-y-4 ${
          maximized
            ? "h-full max-h-full max-w-none rounded-none"
            : "rounded-lg max-w-4xl max-h-[85vh]"
        }`}
      >
        <div
          onPointerDown={onHeaderPointerDown}
          className="flex items-center justify-between cursor-move select-none shrink-0"
        >
          <h3 className="text-lg font-semibold">
            {/* 2026-11-18 用户裁定：名称与码分离（「钢筋力学性能RN-102-1」连排不合规） */}
            {t("preview.reportTitle", { name: name ?? code, code })}
          </h3>
          <DialogHeaderActions
            onClose={onClose}
            maximized={maximized}
            onToggleMaximize={toggleMaximize}
            onRefresh={() => setReloadTick((n) => n + 1)}
          />
        </div>
        {/* 内容区自滚，标题栏/底栏固定（2026-11-27 用户反馈：滚动条只滚内容不滚标题栏） */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-4">
          {error && (
            <div role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded">
              {error}
            </div>
          )}
          {loading ? (
            <div className="py-4">
              <InlineLoading />
            </div>
          ) : (
            <>
              {/* 样品界面段 */}
              <section aria-label={t("preview.specimenLabel")}>
                <h4 className="text-sm font-semibold text-gray-700 border-b pb-1 mb-2">
                  {t("preview.specimenLabel")}
                </h4>
                {specimenRows.length === 0 ? (
                  <div className="text-xs text-gray-400 py-2">
                    {t("preview.noSpecimen")}
                  </div>
                ) : (
                  specimenRows.map((r) => <InterfaceCard key={r.code} row={r} />)
                )}
              </section>
              {/* 参数界面段 */}
              <section aria-label={t("preview.paramLabel")}>
                <h4 className="text-sm font-semibold text-gray-700 border-b pb-1 mb-2">
                  {t("preview.paramLabel")}
                </h4>
                {paramEntries.length === 0 ? (
                  <div className="text-xs text-gray-400 py-2">
                    {t("preview.noParams")}
                  </div>
                ) : (
                  <>
                    {paramEntries
                      .filter((e) => e.iface)
                      .map((e, i) => (
                        <InterfaceCard
                          key={e.paramCode}
                          seq={i + 1}
                          row={{
                            code: e.iface!.code,
                            name: e.iface!.name ?? undefined,
                            parameterName: e.paramName,
                            version: e.iface!.version,
                            config: (e.iface!.config ?? null) as Record<
                              string,
                              unknown
                            > | null,
                          }}
                        />
                      ))}
                    {missing > 0 && (
                      <div className="text-xs text-gray-400 py-2">
                        {t("preview.missingParams", { count: missing })}
                      </div>
                    )}
                  </>
                )}
              </section>
            </>
          )}
        </div>
        <div className="flex justify-end pt-1 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-sm border rounded hover:bg-gray-50"
          >
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 单张界面卡（2026-11-18 用户裁定：外层壳 code · vN 头+外框摘除，只留内层界面卡；
 * 序号仅参数界面段（2026-11-19 用户裁定：样品段无序号）——参数段自 1 连续编号） */
function InterfaceCard({ row, seq }: { row: InterfaceRow; seq?: number }) {
  const { t } = useI18n();
  return (
    <div className="mb-3 flex items-start gap-2">
      {seq !== undefined && (
        <span
          aria-label={t("preview.seqAria", { seq })}
          className="text-xs text-gray-400 mt-1 shrink-0 w-5 text-right"
        >
          {seq}.
        </span>
      )}
      <div className="flex-1 min-w-0 pointer-events-none">
        <DynamicFormRenderer {...buildPreviewProps(row)} />
      </div>
    </div>
  );
}

export default ReportNamePreviewModal;
