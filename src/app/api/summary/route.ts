// M05.F01 报告汇总。
// GET /api/summary?categoryCode=<RN|ALL> → {summaryName, columns, rows}
// （形状与 lab-msw summaryExtraHandlers 一致；SummaryPage 直读 columns+rows）
// B1 Phase3 9a 批4：数据源 msw fixtures 数组 → PG（db-queries summary 域）。

import { NextRequest, NextResponse } from "next/server";
import { listSummaryReceiptsDb, isDbUnavailable } from "@/lib/db-queries";
import { qp } from "@/lib/api-helpers";
import { requireTenant } from "@/lib/auth/require-tenant";

export async function GET(req: NextRequest) {
  // token 化（2026-09-23 P3）：行级 tenant_id 过滤，按 token 租户
  const auth = requireTenant(req);
  if (auth instanceof NextResponse) return auth;
  const categoryCode = qp(req).get("categoryCode") ?? "ALL";
  try {
    const items = await listSummaryReceiptsDb(
      auth.tenantId,
      categoryCode === "ALL" ? undefined : categoryCode,
    );
    return NextResponse.json({
      summaryName: `报告汇总（${categoryCode}）`,
      columns: [
        { key: "commissionCode", label: "委托编号" },
        { key: "categoryCode", label: "报告类别" },
        { key: "projectName", label: "工程名称" },
        { key: "flowStatus", label: "流程状态" },
        { key: "result", label: "结论" },
        { key: "reportCode", label: "报告编号" },
      ],
      rows: items.map((r) => {
        const rec = r as {
          commissionCode?: string;
          categoryCode?: string;
          projectName?: string;
          flowStatus?: string;
          result?: string;
          reportCode?: string;
        };
        return {
          commissionCode: rec.commissionCode ?? "",
          categoryCode: rec.categoryCode ?? "",
          projectName: rec.projectName ?? "",
          flowStatus: rec.flowStatus ?? "",
          result: rec.result ?? "",
          reportCode: rec.reportCode ?? "",
        };
      }),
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
