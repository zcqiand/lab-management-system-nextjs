// 仪表盘概览面板（2026-11-27 用户需求：landing 换仪表盘）——
// 核心指标（M05.F01.I03）+ 任务状态（M05.F01.I04）两块的可复用面板。
// 「见证取样跟踪」（I05）与「试验报告汇总表」（I01）UI 已全量退役
// （2026-11-28 用户指令：SummaryPage 一并摘除，仪表盘只留 I03+I04）。
//
// 数据源：GET /api/summary/stats（面板自拉 = DashboardOverviewPanel；
// SummaryPage 复用展示段 = <DashboardOverview stats={stats} />）。
import { useEffect, useState } from "react";
import type { DashboardStats } from "@/api/endpoints/model";
import { summaryGetDashboardStats } from "@/api/endpoints/summary/summary";
import { PageLoading } from "@/components/app/page-loading";
import { useI18n } from "@/i18n/use-i18n";

function funnelLabels(translate: (key: string) => string): Array<{
  key: keyof DashboardStats["funnelByStage"];
  label: string;
}> {
  return [
    { key: "pending_collect", label: translate("dash.stage.pending_collect") },
    { key: "received", label: translate("dash.stage.received") },
    { key: "testing", label: translate("dash.stage.testing") },
    { key: "reporting", label: translate("dash.stage.reporting") },
    { key: "reviewing", label: translate("dash.stage.reviewing") },
    { key: "issued", label: translate("dash.stage.issued") },
  ];
}

function materialLabels(translate: (key: string) => string): Array<{
  key: keyof DashboardStats["qualifiedRateByMaterial"];
  label: string;
}> {
  return [
    { key: "concrete", label: translate("dash.material.concrete") },
    { key: "rebar", label: translate("dash.material.rebar") },
    { key: "sand", label: translate("dash.material.sand") },
  ];
}

export function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

/** 展示段（受控）：I03 核心指标 + I04 任务漏斗。stats 未就绪时漏斗显示载入中。 */
export function DashboardOverview({ stats }: { stats: DashboardStats | null }) {
  const { t } = useI18n();
  const materials = materialLabels(t);
  return (
    <>
      {/* —— M05.F01.I03 核心指标卡 —— */}
      <section
        data-fn="M05.F01.I03"
        data-testid="dashboard-metrics"
        className="space-y-3"
      >
        <h2 className="text-base font-semibold">{t("dash.metricsTitle")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <MetricCard
            testid="metric-today-tests"
            label={t("dash.todayTests")}
            value={stats?.todayTestCount ?? "—"}
            unit={t("dash.unit")}
          />
          <MetricCard
            testid="metric-output"
            label={t("dash.reportOutput")}
            customValue={
              stats ? (
                <div className="text-sm" data-testid="metric-output-detail">
                  <div>
                    {t("dash.generated")}
                    <b>{stats.reportOutputByStatus.generated}</b>
                  </div>
                  <div>
                    {t("dash.pendingReview")}
                    <b>{stats.reportOutputByStatus.pending}</b>
                  </div>
                  <div>
                    {t("dash.issued")}
                    <b>{stats.reportOutputByStatus.issued}</b>
                  </div>
                </div>
              ) : (
                "—"
              )
            }
          />
          <MetricCard
            testid="metric-qualified-rate"
            label={t("dash.qualifiedRate")}
            customValue={
              stats ? (
                <ul className="text-sm space-y-1" data-testid="metric-qualified-detail">
                  {materials.map((m) => {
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
      <section data-fn="M05.F01.I04" data-testid="dashboard-funnel" className="space-y-3">
        <h2 className="text-base font-semibold">{t("dash.funnelTitle")}</h2>
        {stats ? (
          <FunnelChart counts={stats.funnelByStage} />
        ) : (
          <div className="text-sm text-slate-500">{t("dash.loading")}</div>
        )}
      </section>
    </>
  );
}

/** 自拉面板：landing `/` 用——自己拉 stats，失败显错误条（规约 5：不静默）。 */
export function DashboardOverviewPanel() {
  const { t } = useI18n();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await summaryGetDashboardStats();
        if (!cancelled) setStats(res);
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="text-sm text-red-600 border border-red-300 bg-red-50 rounded p-2"
        >
          {t("dash.error", { message: error })}
        </div>
      ) : null}
      {loading && !error ? <PageLoading /> : <DashboardOverview stats={stats} />}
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
  const { t } = useI18n();
  const labels = funnelLabels(t);
  const total = labels.reduce((acc, s) => acc + counts[s.key], 0);
  if (total === 0) {
    return (
      <div
        data-testid="funnel-empty"
        className="text-sm text-slate-500 border rounded p-4 bg-white"
      >
        {t("dash.noTasks")}
      </div>
    );
  }
  // 漏斗视觉：按段比例画水平条，宽度逐段递减
  const stageCount = labels.length;
  return (
    <div data-testid="funnel-bars" className="border rounded bg-white p-4 space-y-2">
      {labels.map((s, i) => {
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
                {t("common.itemsCount", { count })}
              </div>
            </div>
          </div>
        );
      })}
      <div className="text-xs text-slate-500 pt-1">
        {t("dash.total", { count: total })}
      </div>
    </div>
  );
}
