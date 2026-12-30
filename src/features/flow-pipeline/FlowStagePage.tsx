import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuthStore } from "@/state/authStore";
import { contractsListContracts } from "@/api/endpoints/contracts/contracts";
import { reportNamesListReportNames } from "@/api/endpoints/report-names/report-names";
import { receiptsListReceipts } from "@/api/endpoints/receipts/receipts";
import { PageLoading } from "@/components/app/page-loading";
import { InlineLoading } from "@/components/app/inline-loading";
import type {
  Contract,
  FlowAction,
  FlowStatus,
  InspectionReportName,
  ReceiptsListReceiptsParams,
  SampleReceipt,
} from "@/api/endpoints/model";
import { ACT_BY_STAGE, FLOW_STAGE_ORDER, flowStageLabel } from "./flow-stages";
import { pickI18n } from "@/i18n/pick-i18n";
import { useI18n } from "@/i18n/use-i18n";

const PAGE_SIZE = 10;

const LEGACY_CATEGORY_CODES = [
  "steel",
  "cement",
  "concrete",
  "sand",
  "gravel",
  "rebar_mech",
  "rebar_weld",
] as const;

/**
 * receipts list 的查询参数（shared 契约 ReceiptsListReceiptsParams 之外的后端支持项）：
 * filter（三态过滤）/ lastSubmittedBy（「我提交的」撤回视图）在后端 route 已实现，
 * 但尚未进 shared tsp —— 先在消费侧以交集类型显式声明（非字面量兜底，见汇报）。
 */
type ReceiptListQuery = ReceiptsListReceiptsParams & {
  filter?: string;
  lastSubmittedBy?: string;
};

function ResultLabel({ result }: { result?: string }) {
  const { t } = useI18n();
  if (result === "pass")
    return <span className="text-green-600">{t("flow.result.pass")}</span>;
  if (result === "fail")
    return <span className="text-red-600">{t("flow.result.fail")}</span>;
  return <span className="text-gray-400">—</span>;
}

export type StageFilter = "all" | "not_yet" | "submitted";

export interface FlowStagePageProps {
  /** 页面标题（如「报告审核」） */
  title: string;
  /** 本页面对应的流程阶段（不填则显示全部，不按阶段过滤；act 动作按 receiving 端点） */
  stage?: FlowStatus;
  /** 三态过滤器：有 stage 时默认 not_yet，无 stage 时默认 all */
  defaultFilter?: StageFilter;
  /** 标题右侧说明文字 */
  subtitle?: string;
  /** 标题栏右侧的自定义按钮（如「新建接样」） */
  toolbar?: (refresh: () => Promise<void>) => ReactNode;
  /** 每行「操作」列的自定义按钮（如「编辑」「录入结果」） */
  rowActions?: (r: SampleReceipt, refresh: () => Promise<void>) => ReactNode;
  /** 额外的数据列 */
  extraColumns?: { header: string; render: (r: SampleReceipt) => ReactNode }[];
  /** 提交按钮文案（默认「提交」） */
  submitLabel?: string;
  /** 是否允许提交（归档页默认关闭） */
  canSubmit?: boolean;
  /** 是否允许退回（接样页为首环节默认关闭） */
  canReturn?: boolean;
  /** 功能 ID（用于 data-fn 入口标记），格式 Mxx.Fyy.Izz */
  dataFn?: string;
  /** 三态过滤器的 data-fn ID，如 M03.F01.I06 */
  filterDataFn?: string;
  /** 行级「查看详情」按钮的 data-fn ID，如 M03.F05.I02 */
  viewDataFn?: string;
  /** 行级「提交/退回」按钮的 data-fn ID，如 M03.F05.I07（审核通过/批准/发放/归档等共用） */
  actionDataFn?: string;
  /** 下一阶段的自定义标签（批R53-UI 起头部小字撤除，此字段保留兼容已传消费方） */
  nextStageLabel?: string;
}

/** v2.0：流程阶段通用页面——
 * 接样管理 → 任务安排 → 数据录入 → 报告审核 → 报告批准 → 报告发放 → 报告归档
 * 单一流程线；前进=提交（支持批量），后退=退回（支持批量）；
 * 「我提交的（可撤回）」区块列出本人已提交至下一环节且未被处理的单据，支持批量撤回。
 */
// @entry M03.F05.I02 报告审核 查看详情按钮
// @entry M03.F05.I07 报告审核 审核通过/退回按钮
// @entry M03.F06.I02 报告批准 查看详情按钮
// @entry M03.F06.I05 报告批准 批准/退回按钮
// @entry M03.F07.I02 报告发放 查看详情按钮
// @entry M03.F07.I05 报告发放 发放/退回按钮
// @entry M03.F08.I02 报告归档 查看详情按钮
// @entry M03.F08.I05 报告归档 归档/退回按钮
export function FlowStagePage({
  title,
  stage,
  defaultFilter,
  subtitle,
  toolbar,
  rowActions,
  extraColumns = [],
  submitLabel,
  canSubmit,
  canReturn,
  dataFn,
  filterDataFn,
  viewDataFn,
  actionDataFn,
}: FlowStagePageProps) {
  const { t, locale } = useI18n();
  const user = useAuthStore((s) => s.user);
  // operator 取登录态（id/username 二选一）；缺失不兜底字面量（ADR-0019）——
  // runFlow 入口 fail-fast 提示，按钮照常可点但动作被拦。
  const operator = user?.id ?? user?.username ?? null;
  const navigate = useRouter();

  const stageIdx = stage ? FLOW_STAGE_ORDER.indexOf(stage) : -1;
  const nextStage = stage
    ? (FLOW_STAGE_ORDER[stageIdx + 1] as FlowStatus | undefined)
    : undefined;
  const prevStage = stage
    ? (FLOW_STAGE_ORDER[stageIdx - 1] as FlowStatus | undefined)
    : undefined;
  const allowSubmit = canSubmit ?? Boolean(nextStage);
  const allowReturn = canReturn ?? Boolean(prevStage);

  const [list, setList] = useState<SampleReceipt[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // REQ-2026-040 §3 规约 3：首屏即视为加载中（fetch 开始前不闪空态）
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  // 三态过滤器：全部/未提交/已提交；接样页（无 stage）默认全部，其他页面默认未提交
  const [filter, setFilter] = useState<StageFilter>(() => {
    if (defaultFilter !== undefined) return defaultFilter;
    return stage ? "not_yet" : "all";
  });

  // 「我提交的（可撤回)」——已提交至下一环节且最近提交人为本人
  const [submittedList, setSubmittedList] = useState<SampleReceipt[]>([]);
  // REQ-2026-040 T7 R3：「我提交的（可撤回）」子表按加载真值门控——fetch 前
  // 不闪「暂无可撤回的单据」空态（初始 true；无下一阶段/无操作人分支也要落定）
  const [submittedLoading, setSubmittedLoading] = useState(true);
  const [submittedSelected, setSubmittedSelected] = useState<Set<string>>(new Set());

  // 报告名称（中文简称）/ 合同编号 查找表
  const [reportNames, setReportNames] = useState<InspectionReportName[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  useEffect(() => {
    reportNamesListReportNames({ page: 1, pageSize: 200 })
      .then((r) => setReportNames(Array.isArray(r?.items) ? r.items : []))
      .catch(() => setReportNames([]));
    contractsListContracts({ page: 1, pageSize: 200 })
      .then((r) => setContracts(Array.isArray(r?.items) ? r.items : []))
      .catch(() => setContracts([]));
  }, []);
  // 老种子数据 categoryCode 仍是 MaterialType 编码（steel/concrete/...），非 RN-xxx，
  // 查不到 report-name 时按六语目录回退，保证列显示本地化简称。
  const legacyCategoryLabel = (code: string): string | undefined =>
    (LEGACY_CATEGORY_CODES as readonly string[]).includes(code)
      ? t(`flow.category.${code}`)
      : undefined;
  const reportNameLabel = (code?: string) => {
    if (!code) return "—";
    return (
      reportNames.find((r) => r.code === code)?.name ?? legacyCategoryLabel(code) ?? code
    );
  };
  const contractCode = (id?: string) =>
    (id && contracts.find((c) => c.id === id)?.contractCode) || id || "—";

  const fetchStage = useCallback(
    async (p: number, kw: string) => {
      setLoading(true);
      setError(null);
      try {
        const params: ReceiptListQuery = {
          page: p,
          pageSize: PAGE_SIZE,
        };
        if (stage) params.flowStatus = stage;
        if (kw) params.keyword = kw;
        if (filter !== "all") params.filter = filter;
        const res = await receiptsListReceipts(params);
        // 防御：非 JSON 响应（如 HTML fallback 页）时 items 为 undefined
        setList(Array.isArray(res?.items) ? res.items : []);
        setTotal(res?.total ?? 0);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : t("common.loadFailed"));
      } finally {
        setLoading(false);
      }
    },
    [stage, filter, t],
  );

  const fetchSubmitted = useCallback(async () => {
    if (!nextStage || !operator) {
      setSubmittedList([]);
      setSubmittedLoading(false);
      return;
    }
    setSubmittedLoading(true);
    try {
      const params: ReceiptListQuery = {
        page: 1,
        pageSize: 100,
        flowStatus: nextStage,
        lastSubmittedBy: operator,
      };
      const res = await receiptsListReceipts(params);
      setSubmittedList(Array.isArray(res?.items) ? res.items : []);
    } catch {
      setSubmittedList([]);
    } finally {
      setSubmittedLoading(false);
    }
  }, [nextStage, operator]);

  const refresh = useCallback(async () => {
    setSelected(new Set());
    setSubmittedSelected(new Set());
    await Promise.all([fetchStage(page, keyword), fetchSubmitted()]);
  }, [fetchStage, fetchSubmitted, page, keyword]);

  useEffect(() => {
    fetchStage(page, keyword);
    fetchSubmitted();
    setSelected(new Set());
    setSubmittedSelected(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, stage, filter]);

  const handleSearch = () => {
    setPage(1);
    fetchStage(1, keyword);
  };

  const runFlow = async (action: FlowAction, ids: string[]) => {
    if (ids.length === 0) return;
    if (!operator) {
      setError(t("flow.notLoggedIn"));
      return;
    }
    setProcessing(true);
    setError(null);
    setNotice(null);
    try {
      // M03 7 阶段全 act 模式（ADR-0035）：按本页 stage 调对应 act 端点，
      // 后端 stage-guard 校验单据必须停在本阶段；响应是 FlowActionResult[] 裸数组。
      // completed 是终态只读视图（无 act 端点，7 阶段全 act 模式不含它），
      // 收窄到 Exclude<FlowStatus, "completed"> 与 ACT_BY_STAGE 键集对齐。
      const act =
        ACT_BY_STAGE[(stage ?? "receiving") as Exclude<FlowStatus, "completed">];
      const results = await act({ action, ids, operator });
      const failed = results.filter((r) => !r.ok);
      const okCount = results.length - failed.length;
      const actionLabel = t(`flow.action.${action}`);
      if (okCount > 0)
        setNotice(t("flow.actionNotice", { action: actionLabel, count: okCount }));
      if (failed.length > 0) setError(failed.map((f) => f.message).join("；"));
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("common.operationFailed"));
    } finally {
      setProcessing(false);
    }
  };

  const toggle = (set_: Set<string>, id: string, apply: (s: Set<string>) => void) => {
    const next = new Set(set_);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    apply(next);
  };

  const allChecked = list.length > 0 && list.every((r) => selected.has(r.id));
  const toggleAll = () => {
    setSelected(allChecked ? new Set() : new Set(list.map((r) => r.id)));
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const finalSubmitLabel = submitLabel ?? t("flow.action.submit");
  const colSpan = 11 + extraColumns.length;

  return (
    <div className="space-y-4" data-fn={dataFn}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">{title}</h2>
          {/* 批R53-UI（2026-12-01 用户反馈「小字显得多余」）：状态元数据小字整行
              撤除——当前环节/提交后进入/退回至 是流程线的重复自述；subtitle 机制
              保留，仅供纯说明性文案（如数据录入页操作指引） */}
          {subtitle ? <p className="text-xs text-gray-500 mt-1">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-2">{toolbar?.(refresh)}</div>
      </div>

      <div className="flex items-center gap-2 bg-white p-3 rounded shadow-sm">
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as StageFilter);
            setPage(1);
          }}
          data-fn={filterDataFn}
          className="border rounded px-2 py-1.5 text-sm"
        >
          <option value="all">{t("flow.filter.all")}</option>
          <option value="not_yet">{t("flow.filter.notYet")}</option>
          <option value="submitted">{t("flow.filter.submitted")}</option>
        </select>
        <input
          placeholder={t("flow.searchPlaceholder")}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          className="border rounded px-3 py-1.5 text-sm flex-1 min-w-[200px]"
        />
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
      {notice && (
        <div role="status" className="text-green-700 text-sm bg-green-50 p-2 rounded">
          {notice}
        </div>
      )}

      {(allowSubmit || allowReturn) && (
        <div className="flex items-center gap-2 bg-white p-3 rounded shadow-sm text-sm">
          <span className="text-gray-600">
            {t("flow.selectedCount", { count: selected.size })}
          </span>
          {allowSubmit && (
            <button
              disabled={selected.size === 0 || processing}
              onClick={() => runFlow("submit", [...selected])}
              className="px-3 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {t("flow.batchSubmit", { label: finalSubmitLabel })}
            </button>
          )}
          {allowReturn && (
            <button
              disabled={selected.size === 0 || processing}
              onClick={() => runFlow("return", [...selected])}
              className="px-3 py-1.5 bg-orange-500 text-white rounded hover:bg-orange-600 disabled:opacity-50"
            >
              {t("flow.batchReturn")}
            </button>
          )}
        </div>
      )}

      {/* REQ-2026-040：数据区（列表+分页）由 loading 真值门控——首载与 refetch（换环节/
          三态过滤/搜索）期间一律 PageLoading，旧行不可见（B6 `loading && list.length === 0`
          保旧行为已翻转）；chrome（标题/过滤条/错误条/通知条/批量操作条）恒渲染，
          error 条排在门控之前（规约 5：错误不算数据，加载态随之结束） */}
      {loading ? (
        <PageLoading />
      ) : (
        <>
          <div className="bg-white rounded shadow overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left w-8">
                    <input
                      type="checkbox"
                      aria-label={t("common.selectAll")}
                      checked={allChecked}
                      onChange={toggleAll}
                    />
                  </th>
                  <th className="px-4 py-2 text-left">{t("flow.col.commissionDate")}</th>
                  <th className="px-4 py-2 text-left">{t("flow.col.reportName")}</th>
                  <th className="px-4 py-2 text-left">{t("flow.col.contractCode")}</th>
                  <th className="px-4 py-2 text-left">{t("flow.col.commissionCode")}</th>
                  <th className="px-4 py-2 text-left">{t("flow.col.reportCode")}</th>
                  <th className="px-4 py-2 text-left">{t("flow.col.testCategory")}</th>
                  <th className="px-4 py-2 text-left">{t("flow.col.receivedBy")}</th>
                  {extraColumns.map((c) => (
                    <th key={c.header} className="px-4 py-2 text-left">
                      {c.header}
                    </th>
                  ))}
                  <th className="px-4 py-2 text-left">{t("flow.col.result")}</th>
                  <th className="px-4 py-2 text-left">{t("common.status")}</th>
                  <th className="px-4 py-2 text-right">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && (
                  <tr>
                    <td colSpan={colSpan} className="px-4 py-8 text-center text-gray-400">
                      {t("flow.emptyStage", {
                        stage: stage ? flowStageLabel(stage, t) : t("flow.filter.all"),
                      })}
                    </td>
                  </tr>
                )}
                {list.map((r) => (
                  <tr key={r.id} className="border-t hover:bg-gray-50">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={t("common.selectRow", { name: r.commissionCode })}
                        checked={selected.has(r.id)}
                        onChange={() => toggle(selected, r.id, setSelected)}
                      />
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{r.commissionDate}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {reportNameLabel(r.categoryCode)}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {contractCode(r.contractId)}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{r.commissionCode}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{r.reportCode ?? "—"}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {/* refdata-i18n 孪生消费点：两列经 pickI18n 按 locale 取值 */}
                      {pickI18n(r.testCategory, r.testCategoryI18n, locale) || "—"}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {pickI18n(r.receivedBy, r.receivedByI18n, locale)}
                    </td>
                    {extraColumns.map((c) => (
                      <td key={c.header} className="px-4 py-2">
                        {c.render(r)}
                      </td>
                    ))}
                    <td className="px-4 py-2">
                      <ResultLabel result={r.result} />
                    </td>
                    <td className="px-4 py-2">{flowStageLabel(r.flowStatus, t)}</td>
                    <td className="px-4 py-2 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => navigate.push(`/receipts/${r.id}`)}
                        data-fn={viewDataFn}
                        className="px-2 py-1 text-gray-600 hover:underline"
                      >
                        {t("common.viewDetail")}
                      </button>
                      {rowActions?.(r, refresh)}
                      {allowSubmit && (
                        <button
                          disabled={processing}
                          onClick={() => runFlow("submit", [r.id])}
                          data-fn={actionDataFn}
                          className="px-2 py-1 text-blue-600 hover:underline"
                        >
                          {finalSubmitLabel}
                        </button>
                      )}
                      {allowReturn && (
                        <button
                          disabled={processing}
                          onClick={() => runFlow("return", [r.id])}
                          className="px-2 py-1 text-orange-600 hover:underline"
                        >
                          {t("flow.action.return")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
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
        </>
      )}

      {nextStage && (
        <div className="bg-white rounded shadow overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
            <div>
              <span className="text-sm font-semibold text-gray-700">
                {t("flow.submitted.title")}
              </span>
              <span className="text-xs text-gray-500 ml-2">
                {t("flow.submitted.desc", { stage: flowStageLabel(nextStage, t) })}
              </span>
            </div>
            <button
              disabled={submittedSelected.size === 0 || processing}
              onClick={() => runFlow("withdraw", [...submittedSelected])}
              className="px-3 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-700 disabled:opacity-50"
            >
              {t("flow.batchWithdraw", { count: submittedSelected.size })}
            </button>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {submittedLoading ? (
                <tr>
                  <td className="px-4 py-4 text-center">
                    <InlineLoading />
                  </td>
                </tr>
              ) : (
                <>
                  {submittedList.length === 0 && (
                    <tr>
                      <td className="px-4 py-4 text-center text-gray-400">
                        {t("flow.submitted.none")}
                      </td>
                    </tr>
                  )}
                  {submittedList.map((r) => (
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="px-4 py-2 w-8">
                        <input
                          type="checkbox"
                          aria-label={t("common.selectWithdrawable", {
                            name: r.commissionCode,
                          })}
                          checked={submittedSelected.has(r.id)}
                          onChange={() =>
                            toggle(submittedSelected, r.id, setSubmittedSelected)
                          }
                        />
                      </td>
                      <td className="px-4 py-2">{r.commissionCode}</td>
                      <td className="px-4 py-2">{r.reportCode ?? "—"}</td>
                      <td className="px-4 py-2 text-gray-500">
                        {t("flow.submitted.current", {
                          stage: flowStageLabel(r.flowStatus, t),
                        })}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <button
                          disabled={processing}
                          onClick={() => runFlow("withdraw", [r.id])}
                          className="px-2 py-1 text-gray-600 hover:underline"
                        >
                          {t("flow.action.withdraw")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default FlowStagePage;
