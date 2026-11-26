// 批 P2-F 前置：四 import CLI 报告形状异构，buildImportSummary 按 tool 显式
// switch 归一到 ImportSummary——changelog:draft（scripts/changelog-draft.ts）
// 只吃这个机读面。缺字段/类型不符 throw 不猜 0（禁兜底纪律同源）。
// 现行报告形状真源：tech-req-pipeline.ts / calc-method-pipeline.ts /
// interface-config-gate.ts / specimen-config-pipeline.ts 各 report 块。

export type ImportTool =
  "tech-req" | "calc-method" | "interface-config" | "specimen-config";

export type ImportSummary = {
  tool: ImportTool;
  acceptedNew: number;
  skippedExisting: number;
  medCount: number;
  rejectedCount: number;
  /** tech-req 退役翻转计数（retireSuperseded 返回型=number）；其余工具 0。 */
  retiredCount: number;
  supersededCodes: string[];
};

type Report = Record<string, unknown>;

function reqNum(report: Report, field: string): number {
  const v = report[field];
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new Error(`import-summary: 报告缺数值字段 ${field}（实得 ${String(v)}）`);
  }
  return v;
}

function reqArray(report: Report, field: string): unknown[] {
  const v = report[field];
  if (!Array.isArray(v)) {
    throw new Error(`import-summary: 报告缺数组字段 ${field}`);
  }
  return v;
}

function reqSection(report: Report, field: string): Report {
  const v = report[field];
  if (v === null || typeof v !== "object" || Array.isArray(v)) {
    throw new Error(`import-summary: 报告缺对象段 ${field}`);
  }
  return v as Report;
}

function codesFrom(rows: unknown[], field: string): string[] {
  return [...new Set(rows.map((r) => String((r as Report)[field])))];
}

export function buildImportSummary(tool: ImportTool, report: Report): ImportSummary {
  switch (tool) {
    case "tech-req": {
      return {
        tool,
        acceptedNew: reqNum(report, "acceptedNew"),
        skippedExisting: reqNum(report, "skippedExisting"),
        medCount: reqNum(report, "medCount"),
        rejectedCount: reqArray(report, "rejected").length,
        retiredCount: reqNum(report, "retired"),
        supersededCodes: [],
      };
    }
    case "calc-method": {
      return {
        tool,
        acceptedNew: reqNum(report, "acceptedNew"),
        skippedExisting: reqNum(report, "skippedExisting"),
        medCount: reqNum(report, "medCount"),
        rejectedCount: reqArray(report, "rejected").length,
        retiredCount: 0,
        supersededCodes: [],
      };
    }
    case "interface-config": {
      return {
        tool,
        acceptedNew: reqNum(report, "acceptedNew"),
        skippedExisting: reqNum(report, "skippedExisting"),
        medCount: reqNum(report, "medCount"),
        rejectedCount: reqArray(report, "rejected").length,
        retiredCount: 0,
        supersededCodes: codesFrom(reqArray(report, "superseded"), "code"),
      };
    }
    case "specimen-config": {
      const ifaces = reqSection(report, "interfaces");
      const links = reqSection(report, "links");
      const dicts = reqSection(report, "dicts");
      return {
        tool,
        acceptedNew: reqNum(ifaces, "acceptedNew"),
        skippedExisting: reqNum(ifaces, "skippedExisting"),
        // specimen 无 MED 置信面；medCount 位承载需人过目面计数
        // （links.updated 数字 + dicts.updated 数组长 + sortOrderFlags 数组长
        // ——dicts.updated 是 SpecimenDictChange[]，与 links.updated 异型）。
        medCount:
          reqNum(links, "updated") +
          reqArray(dicts, "updated").length +
          reqArray(dicts, "sortOrderFlags").length,
        // 拒收在 gate 不在 report——CLI 接线传 {...report, rejected: gate.rejected}；
        // 缺面 throw 报阻不记零拒收（终审 I-1）。
        rejectedCount: reqArray(report, "rejected").length,
        retiredCount: 0,
        supersededCodes: codesFrom(reqArray(ifaces, "superseded"), "code"),
      };
    }
  }
}
