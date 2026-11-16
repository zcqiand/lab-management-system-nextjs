// M05.F01.I01 汇总表 + M05.F01.I02 仪表盘容器（含 I03 核心指标 + I04 任务漏斗 + I05 见证跟踪）
//
// 数据源：
//   GET /api/report-names           报告名称下拉选项
//   GET /api/summary?categoryCode=   汇总表数据
//   GET /api/summary/stats          仪表盘核心指标 + 任务漏斗 + 见证取样跟踪
//
// UI 顺序：仪表盘容器(I02) → 核心指标(I03) → 任务漏斗(I04) → 见证跟踪(I05) → 报告类别筛选 + 汇总表(I01)
import { useEffect, useState } from "react";
import type {
  DashboardStats,
  InspectionReportName,
  SummaryColumn,
  SummaryData,
} from "@/api/endpoints/model";
import { reportNamesListReportNames } from "@/api/endpoints/report-names/report-names";
import {
  summaryGetDashboardStats,
  summaryGetReportSummary,
} from "@/api/endpoints/summary/summary";
import { PageLoading } from "@/components/app/page-loading";
import type { WitnessStats } from "@/lib/summary-witness";

// B 通道（2026-11-07 人裁）：witnessStats 在 shared DashboardStats 契约之外，
// BFF 路由层扩展字段——生成物类型不手改，用交集投影读取；shared 批后转正删除。
type StatsWithWitness = DashboardStats & { witnessStats?: WitnessStats };

const FUNNEL_LABELS: Array<{
  key: keyof DashboardStats["funnelByStage"];
  label: string;
}> = [
  { key: "pending_collect", label: "待取样" },
  { key: "received", label: "已收样" },
  { key: "testing", label: "试验中" },
  { key: "reporting", label: "报告编制" },
  { key: "reviewing", label: "待审核" },
  { key: "issued", label: "已签发" },
];

const MATERIAL_LABELS: Array<{
  key: keyof DashboardStats["qualifiedRateByMaterial"];
  label: string;
}> = [
  { key: "concrete", label: "混凝土" },
  { key: "rebar", label: "钢筋" },
  { key: "sand", label: "砂石" },
];

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

export function SummaryPage() {
  const [reportNames, setReportNames] = useState<InspectionReportName[]>([]);
  const [categoryCode, setCategoryCode] = useState<string>("ALL");
  const [data, setData] = useState<SummaryData | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // B6 加载态：报告名称源是否已落定（空列表是合法结果，不能只看 reportNames.length）
  const [namesReady, setNamesReady] = useState(false);
  // B6 修复 R1：stats 源是否已落定（成败都算落定）——stats 失败不与共享 error 混用，
  // 否则切 categoryCode 时汇总表 effect 开头 setError(null) 清掉 error，stats 永不重试
  // 仍 null → 门控恒真 → 整页 PageLoading 永久卡死
  const [statsReady, setStatsReady] = useState(false);

  // 拉报告名称下拉（一次性）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await reportNamesListReportNames();
        if (!cancelled) setReportNames(res.items ?? []);
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        // B6 加载态：无论成败都要落定，否则整页门控卡死
        if (!cancelled) setNamesReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 拉仪表盘 stats（一次性）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await summaryGetDashboardStats();
        if (!cancelled) setStats(res);
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        // B6 修复 R1：无论成败都要落定，参照 namesReady 的落定语义
        if (!cancelled) setStatsReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 拉汇总表（categoryCode 变化时）
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await summaryGetReportSummary({ categoryCode });
        if (!cancelled) setData(res);
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [categoryCode]);

  // REQ-2026-040：三源（报告名称/仪表盘 stats/汇总表）ready 聚合翻转——refetch（切
  // categoryCode）期间 loading 真值门控整页回加载态，旧数字不可见（B6 出过数据后
  // refetch 不回退的行为已翻转）；stats 落定位 statsReady 门控（失败也算落定，
  // B6 修复 R1 语义保留——stats 失败不与共享 error 混用，否则切 categoryCode 时
  // setError(null) 清错后 stats 永不重试仍 null → 门控恒真永久卡死，见上方 effect 注）
  const sourcesPending = !namesReady || !statsReady || data === null;

  return (
    // @entry M05.F01.I02 — 仪表盘容器（包裹 I03/I04 + 汇总表）
    // @entry M05.F01.I06 — 仪表盘统计基础端点（ADR-0033 阶段二自 M05.F02.I01 改挂）
    <div className="space-y-6" data-fn="M05.F01.I02">
      {/* REQ-2026-040 §2 裁定 3：错误条先于加载门控渲染——错误不算数据，加载态随之结束 */}
      {error ? (
        <div
          role="alert"
          className="text-sm text-red-600 border border-red-300 bg-red-50 rounded p-2"
        >
          错误：{error}
        </div>
      ) : null}

      {loading || (sourcesPending && !error) ? (
        <PageLoading />
      ) : (
        <>
          {/* —— M05.F01.I03 核心指标卡 —— */}
          <section
            data-fn="M05.F01.I03"
            data-testid="dashboard-metrics"
            className="space-y-3"
          >
            <h2 className="text-base font-semibold">核心指标</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <MetricCard
                testid="metric-today-tests"
                label="今日试验总数"
                value={stats?.todayTestCount ?? "—"}
                unit="项"
              />
              <MetricCard
                testid="metric-output"
                label="报告产出量"
                customValue={
                  stats ? (
                    <div className="text-sm" data-testid="metric-output-detail">
                      <div>
                        已生成：<b>{stats.reportOutputByStatus.generated}</b>
                      </div>
                      <div>
                        待审核：<b>{stats.reportOutputByStatus.pending}</b>
                      </div>
                      <div>
                        已签发：<b>{stats.reportOutputByStatus.issued}</b>
                      </div>
                    </div>
                  ) : (
                    "—"
                  )
                }
              />
              <MetricCard
                testid="metric-qualified-rate"
                label="检测合格率"
                customValue={
                  stats ? (
                    <ul
                      className="text-sm space-y-1"
                      data-testid="metric-qualified-detail"
                    >
                      {MATERIAL_LABELS.map((m) => {
                        const e = stats.qualifiedRateByMaterial[m.key];
                        return (
                          <li key={m.key}>
                            {m.label}：<b>{pct(e.rate)}</b>
                            <span className="text-xs text-slate-500 ml-1">
                              ({e.pass}/{e.total})
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    "—"
                  )
                }
              />
            </div>
          </section>

          {/* —— M05.F01.I04 任务状态漏斗 —— */}
          <section
            data-fn="M05.F01.I04"
            data-testid="dashboard-funnel"
            className="space-y-3"
          >
            <h2 className="text-base font-semibold">试验任务状态</h2>
            {stats ? (
              <FunnelChart counts={stats.funnelByStage} />
            ) : (
              <div className="text-sm text-slate-500">载入中…</div>
            )}
          </section>

          {/* —— M05.F01.I05 见证取样跟踪 —— */}
          <section
            data-fn="M05.F01.I05"
            data-testid="witness-tracking"
            className="space-y-3"
          >
            <h2 className="text-base font-semibold">见证取样跟踪</h2>
            {(() => {
              const w = (stats as StatsWithWitness | null)?.witnessStats;
              if (!w) return <div className="text-sm text-slate-500">载入中…</div>;
              return (
                <div data-testid="witness-tracking-body" className="space-y-2">
                  <div className="border rounded bg-white p-4 flex items-center gap-4">
                    <div className="text-sm text-slate-600">
                      需见证 <b className="tabular-nums">{w.requireWitness}</b> 单
                    </div>
                    <div className="text-sm text-slate-600">
                      已见证 <b className="tabular-nums">{w.witnessed}</b> 单
                    </div>
                    <div className="text-sm text-slate-600" data-testid="witness-rate">
                      见证率 <b className="text-lg tabular-nums">{pct(w.witnessRate)}</b>
                    </div>
                  </div>
                  <div
                    className="border rounded bg-white overflow-x-auto"
                    data-testid="witness-details"
                  >
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-slate-50">
                          <th className="text-left px-2 py-1 border-b font-medium">
                            委托书编号
                          </th>
                          <th className="text-left px-2 py-1 border-b font-medium">
                            工程名称
                          </th>
                          <th className="text-left px-2 py-1 border-b font-medium">
                            见证单位
                          </th>
                          <th className="text-left px-2 py-1 border-b font-medium">
                            见证人
                          </th>
                          <th className="text-left px-2 py-1 border-b font-medium">
                            见证状态
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {w.details.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="text-center text-slate-500 px-2 py-4"
                            >
                              暂无需见证接样单
                            </td>
                          </tr>
                        ) : (
                          w.details.map((d, i) => (
                            <tr key={i} className="border-b last:border-b-0">
                              <td className="px-2 py-1">{d.commissionCode}</td>
                              <td className="px-2 py-1">{d.projectName}</td>
                              <td className="px-2 py-1">{d.witnessUnit}</td>
                              <td className="px-2 py-1">{d.witness}</td>
                              <td className="px-2 py-1">
                                {d.witnessed ? (
                                  <span className="text-green-700">已到位</span>
                                ) : (
                                  <span className="text-amber-700">未到位</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* —— M05.F01.I01 汇总表 —— */}
          <section
            data-fn="M05.F01.I01"
            data-testid="summary-table-section"
            className="space-y-3"
          >
            <h2 className="text-base font-semibold">试验报告汇总表</h2>
            <div className="flex items-center gap-3">
              <label htmlFor="summary-category" className="text-sm font-medium">
                报告类别
              </label>
              <select
                id="summary-category"
                data-testid="summary-category-select"
                className="border rounded px-2 py-1 text-sm bg-white"
                value={categoryCode}
                onChange={(e) => setCategoryCode(e.target.value)}
              >
                <option value="ALL">全部（汇总）</option>
                {reportNames.map((rn) => (
                  <option key={rn.code} value={rn.code}>
                    {rn.code} — {rn.name}
                    {rn.summaryName ? `（${rn.summaryName}）` : ""}
                  </option>
                ))}
              </select>
            </div>

            {data ? (
              <div className="border rounded bg-white overflow-x-auto">
                <div className="px-3 py-2 text-sm font-medium border-b bg-slate-50">
                  {data.summaryName || "试验报告汇总表"}
                  <span className="ml-2 text-xs text-slate-500">
                    （{data.rows.length} 行）
                  </span>
                </div>
                <table className="w-full text-sm" data-testid="summary-table">
                  <thead>
                    <tr>
                      {data.columns.map((c: SummaryColumn) => (
                        <th
                          key={c.key}
                          className="text-left px-2 py-1 border-b font-medium"
                        >
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={data.columns.length}
                          className="text-center text-slate-500 px-2 py-4"
                        >
                          无数据
                        </td>
                      </tr>
                    ) : (
                      data.rows.map((row, i) => (
                        <tr key={i} className="border-b last:border-b-0">
                          {data.columns.map((c) => (
                            <td key={c.key} className="px-2 py-1">
                              {row[c.key] ?? ""}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}

// ——— MetricCard 子组件 ———
function MetricCard({
  label,
  value,
  unit,
  customValue,
  testid,
}: {
  label: string;
  value?: string | number;
  unit?: string;
  customValue?: React.ReactNode;
  testid: string;
}) {
  return (
    <div data-testid={testid} className="border rounded bg-white p-4 shadow-sm">
      <div className="text-xs text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="mt-2">
        {customValue ?? (
          <span className="text-2xl font-semibold tabular-nums">
            {value}
            {unit ? <span className="text-sm text-slate-500 ml-1">{unit}</span> : null}
          </span>
        )}
      </div>
    </div>
  );
}

// ——— FunnelChart 子组件（水平条形 + 累计计数）———
function FunnelChart({ counts }: { counts: DashboardStats["funnelByStage"] }) {
  const total = FUNNEL_LABELS.reduce((acc, s) => acc + counts[s.key], 0);
  if (total === 0) {
    return (
      <div
        data-testid="funnel-empty"
        className="text-sm text-slate-500 border rounded p-4 bg-white"
      >
        当前无任务
      </div>
    );
  }
  // 漏斗视觉：按段比例画水平条，宽度逐段递减
  const stageCount = FUNNEL_LABELS.length;
  return (
    <div data-testid="funnel-bars" className="border rounded bg-white p-4 space-y-2">
      {FUNNEL_LABELS.map((s, i) => {
        const count = counts[s.key];
        // 漏斗宽度：从 100% 线性递减到 50%（视觉漏斗感）
        const widthPct = 100 - (i * 50) / (stageCount - 1);
        const ratio = count / total;
        return (
          <div
            key={s.key}
            data-testid={`funnel-stage-${s.key}`}
            className="flex items-center gap-3"
          >
            <div className="w-20 text-xs text-slate-600 shrink-0">{s.label}</div>
            <div className="flex-1 h-7 bg-slate-100 rounded relative overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all"
                style={{ width: `${(ratio * widthPct).toFixed(2)}%` }}
              />
              <div className="absolute inset-0 flex items-center justify-end pr-2 text-xs tabular-nums">
                {count} 项
              </div>
            </div>
          </div>
        );
      })}
      <div className="text-xs text-slate-500 pt-1">合计 {total} 项</div>
    </div>
  );
}
