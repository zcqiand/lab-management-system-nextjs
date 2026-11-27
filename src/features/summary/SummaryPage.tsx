// M05.F01.I01 汇总表 + M05.F01.I02 仪表盘容器（含 I03 核心指标 + I04 任务漏斗 + I05 见证跟踪）
//
// 数据源：
//   GET /api/report-names           报告名称下拉选项
//   GET /api/summary?categoryCode=   汇总表数据
//   GET /api/summary/stats          仪表盘核心指标 + 任务漏斗 + 见证取样跟踪
//
// UI 顺序：仪表盘容器(I02) → 核心指标(I03) → 任务漏斗(I04) → 见证跟踪(I05) → 报告类别筛选 + 汇总表(I01)
// I03/I04 展示段抽到 DashboardOverview 共享（landing `/` 复用同面板，2026-11-27）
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
import { DashboardOverview, pct } from "@/features/summary/DashboardOverview";
import type { WitnessStats } from "@/lib/summary-witness";

// B 通道（2026-11-07 人裁）：witnessStats 在 shared DashboardStats 契约之外，
// BFF 路由层扩展字段——生成物类型不手改，用交集投影读取；shared 批后转正删除。
type StatsWithWitness = DashboardStats & { witnessStats?: WitnessStats };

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
          {/* —— M05.F01.I03 核心指标 + M05.F01.I04 任务漏斗（展示段共享自 DashboardOverview） —— */}
          <DashboardOverview stats={stats} />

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
