// 种子不变式（2026-11-11 用户裁定）：每个报告名称的判定依据（role=JUDGMENT）
// 只挂一个标准——接样单派生（flow-matrix）与接样表单候选随之单值，
// 详情页「判定依据」不再拼一长串。检测依据（TESTING）允许多条（试验方法分参数）。
import { describe, expect } from "vitest";
import { loadSharedSeedCamel } from "../helpers/shared-seeds";
import { fnTest } from "../fn";

describe("种子不变式：报告名称判定依据单值", () => {
  fnTest(["M03.F02.I01"], "每个报告名称 role=JUDGMENT 的挂链标准 ≤ 1", () => {
    const inspectionReportNameStandards = loadSharedSeedCamel(
      "inspection_report_name_standards",
    ) as unknown as Array<{
      role: string;
      reportNameCode: string;
      inspectionStandardCode: string;
    }>;
    const byRn = new Map<string, string[]>();
    for (const l of inspectionReportNameStandards) {
      if (l.role !== "JUDGMENT") continue;
      const arr = byRn.get(l.reportNameCode) ?? [];
      arr.push(l.inspectionStandardCode);
      byRn.set(l.reportNameCode, arr);
    }
    const violations = [...byRn.entries()].filter(([, stds]) => stds.length > 1);
    expect(
      violations.map(([rn, stds]) => `${rn}: ${stds.join(", ")}`),
      "以下报告名称挂了多个判定依据（应只保留一个主产品标准）",
    ).toEqual([]);
  });
});
