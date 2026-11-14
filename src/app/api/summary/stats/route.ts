// GET /api/summary/stats → 仪表盘统计（lab-msw summaryExtraHandlers 同款形状）
//
// 既有（pre-I03/I04）：
//   contractCount / receiptCount / sampleCount
//   reportCountByStatus:{draft, reviewing, issued}
//   pendingTaskCount
//
// 新增 M05.F01.I03 核心指标：
//   todayTestCount           今日试验总数（createdAt 或 testStartDate 为今日）
//   qualifiedRateByMaterial  按材料类型合格率（concrete/rebar/sand）
//   reportOutputByStatus     报告产出量（{generated, pending, issued}）
//
// 新增 M05.F01.I04 任务漏斗：
//   funnelByStage:{pending_collect, received, testing, reporting, reviewing, issued}
//
// 新增 M05.F01.I05 见证取样跟踪（B 通道：契约外加字段，shared 批后转正）：
//   witnessStats:{requireWitness, witnessed, witnessRate, details[]}
//
// B1 Phase3 9a 批4：数据源 msw fixtures 数组 → PG（db-queries summary 域）；
// JS 聚合逻辑原样保留，材料映射改为查 PG inspection_report_names。

import { NextRequest, NextResponse } from "next/server";
import { getSummaryStatsDb, isDbUnavailable } from "@/lib/db-queries";
import { requireTenant } from "@/lib/auth/require-tenant";
import { computeWitnessStats } from "@/lib/summary-witness";
import type {
  WitnessStatsInputContract,
  WitnessStatsInputReceipt,
} from "@/lib/summary-witness";

// 材料类型映射：categoryCode → inspectionReportNames.summaryName → 关键词匹配
const MATERIAL_KEYWORDS: Record<string, string[]> = {
  concrete: ["混凝土", "水泥"],
  rebar: ["钢筋", "钢材", "焊接", "机械连接", "连接"],
  sand: ["砂", "碎（卵）石", "轻集料", "颗粒级配"],
};

async function buildMaterialMap(): Promise<Map<string, string>> {
  const { db, schema } = await import("@/db");
  const rows = (await db.select().from(schema.inspectionReportNames)) as Array<
    Record<string, unknown>
  >;
  return new Map(rows.map((r) => [String(r["code"]), String(r["summaryName"] ?? "")]));
}

function materialOf(
  categoryCode: string,
  summaryNames: Map<string, string>,
): keyof typeof MATERIAL_KEYWORDS | null {
  const name = summaryNames.get(categoryCode) ?? "";
  for (const [k, kws] of Object.entries(MATERIAL_KEYWORDS)) {
    if (kws.some((kw) => name.includes(kw))) {
      return k as keyof typeof MATERIAL_KEYWORDS;
    }
  }
  return null;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  // token 化（2026-09-23 P3）：行级 tenant_id 过滤，按 token 租户
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const todayStr = today();
    const stats = await getSummaryStatsDb(auth.tenantId);
    const rows = stats.receipts;
    const contracts = stats.contracts;
    const summaryNames = await buildMaterialMap();
    const byStatus = (s: string) => rows.filter((r) => r["flowStatus"] === s).length;

    // ─── I03 核心指标 ───
    // 今日试验总数：createdAt 起头 OR testStartDate 是今日
    const todayTestCount = rows.filter((r) => {
      const c = String(r["createdAt"] ?? "");
      const t = String(r["testStartDate"] ?? "");
      return c.startsWith(todayStr) || t === todayStr;
    }).length;

    // 检测合格率（按材料）
    const qualifiedRateByMaterial: Record<
      string,
      { total: number; pass: number; rate: number }
    > = {
      concrete: { total: 0, pass: 0, rate: 0 },
      rebar: { total: 0, pass: 0, rate: 0 },
      sand: { total: 0, pass: 0, rate: 0 },
    };
    for (const r of rows) {
      const cat = String(r["categoryCode"] ?? "");
      const mat = materialOf(cat, summaryNames);
      if (!mat) continue;
      const e = qualifiedRateByMaterial[mat];
      if (!e) continue;
      e.total += 1;
      if (r["result"] === "pass") e.pass += 1;
    }
    for (const k of Object.keys(qualifiedRateByMaterial)) {
      const e = qualifiedRateByMaterial[k];
      if (!e) continue;
      e.rate = e.total > 0 ? Math.round((e.pass / e.total) * 1000) / 1000 : 0;
    }

    // 报告产出量：按 reportCode + flowStatus 切分
    const generatedCount = rows.filter((r) => Boolean(r["reportCode"])).length;
    const pendingCount = byStatus("review") + byStatus("approval");
    const issuedCount =
      byStatus("issuance") + byStatus("archived") + byStatus("completed");
    const reportOutputByStatus = {
      generated: generatedCount,
      pending: pendingCount,
      issued: issuedCount,
    };

    // ─── I04 任务漏斗（6 段）───
    // pending_collect: flowStatus='receiving'
    // received:        flowStatus='task_assignment'（接样完成 → 等分配）
    // testing:         flowStatus='data_entry' 且无 reportCode
    // reporting:       flowStatus='data_entry' 且 reportCode 已有
    // reviewing:       flowStatus='review' 或 'approval'
    // issued:          flowStatus='issuance'/'archived'/'completed'
    const dataEntryNoReport = rows.filter(
      (r) => r["flowStatus"] === "data_entry" && !r["reportCode"],
    ).length;
    const dataEntryWithReport = rows.filter(
      (r) => r["flowStatus"] === "data_entry" && r["reportCode"],
    ).length;
    const funnelByStage = {
      pending_collect: byStatus("receiving"),
      received: byStatus("task_assignment"),
      testing: dataEntryNoReport,
      reporting: dataEntryWithReport,
      reviewing: byStatus("review") + byStatus("approval"),
      issued: issuedCount,
    };

    // ─── 既有形状（向后兼容 I02 老测试）───
    return NextResponse.json({
      contractCount: contracts.length,
      receiptCount: rows.length,
      sampleCount: stats.sampleCount,
      reportCountByStatus: {
        draft:
          byStatus("receiving") + byStatus("task_assignment") + byStatus("data_entry"),
        reviewing: byStatus("review") + byStatus("approval"),
        issued: issuedCount,
      },
      pendingTaskCount:
        byStatus("task_assignment") + byStatus("data_entry") + byStatus("review"),
      // M05.F01.I03
      todayTestCount,
      qualifiedRateByMaterial,
      reportOutputByStatus,
      // M05.F01.I04
      funnelByStage,
      // M05.F01.I05 见证取样跟踪（rows 已按 token 租户过滤，helper 租户无关）
      witnessStats: computeWitnessStats(
        rows as unknown as WitnessStatsInputReceipt[],
        contracts as unknown as WitnessStatsInputContract[],
      ),
    });
  } catch (e) {
    if (isDbUnavailable(e)) {
      return NextResponse.json(
        { code: "SERVICE_UNAVAILABLE", message: "数据库不可用" },
        { status: 503 },
      );
    }
    throw e;
  }
}
