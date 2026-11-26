// 批R20 Task 3:queue schema + 校验纯函数。账 7 Phase 3(E runner)纯侧。
// 校验纪律照 batch-plan:收集全部错误一次返回,错误前缀 queue:。
// Task 4 decideItem / Task 5 buildSpawnPlan+isFresh 同文件追加。

export type QueueTool = "tech-req" | "calc-method" | "interface-config";

export type QueueCandidate = {
  tool: QueueTool;
  candidatesPath: string;
  regressionPath?: string; // calc-method 必带(校验层强制);其余 tool 出现即报错(防呆)
};

export type QueueItem = {
  std: string;
  domain: string;
  candidates: QueueCandidate[];
};

export type ImportQueue = { batch: string; items: QueueItem[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/**
 * 校验 queue 文件形状,收集全部错误一次返回(错误前缀 queue:)。
 * domain 允许值不做白名单——管线侧 own fail-fast,runner 不重复维护域表。
 */
export function validateQueue(raw: unknown): string[] {
  const errs: string[] = [];
  if (!isRecord(raw)) {
    return ["queue: 顶层必须是对象"];
  }
  if (!nonEmptyString(raw.batch)) {
    errs.push("queue: batch 必须为非空串");
  }
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    errs.push("queue: items 必须为非空数组");
    return errs; // items 非数组无法继续逐项——已收集的错误足够定位
  }
  raw.items.forEach((it, i) => {
    const at = `queue: items[${i}]`;
    if (!isRecord(it)) {
      errs.push(`${at} 必须为对象`);
      return;
    }
    if (!nonEmptyString(it.std)) errs.push(`${at}.std 必须为非空串`);
    if (!nonEmptyString(it.domain)) errs.push(`${at}.domain 必须为非空串`);
    if (!Array.isArray(it.candidates) || it.candidates.length === 0) {
      errs.push(`${at}.candidates 必须为非空数组`);
      return;
    }
    it.candidates.forEach((c, j) => {
      const cat = `${at}.candidates[${j}]`;
      if (!isRecord(c)) {
        errs.push(`${cat} 必须为对象`);
        return;
      }
      if (
        c.tool !== "tech-req" &&
        c.tool !== "calc-method" &&
        c.tool !== "interface-config"
      ) {
        errs.push(`${cat}.tool 必须为 tech-req|calc-method|interface-config`);
      }
      if (!nonEmptyString(c.candidatesPath)) {
        errs.push(`${cat}.candidatesPath 必须为非空串`);
      }
      if (c.tool === "calc-method" && !nonEmptyString(c.regressionPath)) {
        errs.push(`${cat}.regressionPath: calc-method 必带回回归锚文件`);
      }
      if (c.tool !== "calc-method" && c.regressionPath !== undefined) {
        errs.push(`${cat}.regressionPath: 仅 calc-method 允许带(防呆)`);
      }
    });
    // 同 item 重复 tool candidate 报错(终审 minor#7)——buildSpawnPlan 按
    // summaryPath 过滤会让同工具跑两轮全流程(幂等面无数据损害但报告同工具双行)。
    const tools = it.candidates
      .filter(isRecord)
      .map((c) => c.tool)
      .filter((t): t is string => typeof t === "string");
    const seen = new Set<string>();
    for (const t of tools) {
      if (seen.has(t)) {
        errs.push(`${at}.candidates: 重复 tool ${t}(同 item 一工具一候选)`);
      }
      seen.add(t);
    }
  });
  return errs;
}

// ── 批R20 Task 4:停点决策纯函数 ──
import type { ImportSummary } from "./import-summary";

// 判据(任一命中即停,理由逐条入 stopReasons):
//  rejectedCount>0      拒收=旗标面/公式翻向人裁①候选
//  medCount>0           MED 旗标
//  supersededCodes 非空 真实换版=人裁②
//  retiredCount>0       退役翻转=语义变更面,保守停
// 全零 -> proceed;空 summaries 防御性 proceed(validateQueue 已保证非空)。
export type StopDecision = { proceed: true } | { proceed: false; stopReasons: string[] };

export function decideItem(summaries: ImportSummary[]): StopDecision {
  const reasons: string[] = [];
  for (const s of summaries) {
    if (s.rejectedCount > 0)
      reasons.push(`${s.tool}: rejectedCount=${s.rejectedCount}（停点语义）`);
    if (s.medCount > 0) reasons.push(`${s.tool}: medCount=${s.medCount}（停点语义）`);
    if (s.supersededCodes.length > 0)
      reasons.push(
        `${s.tool}: supersededCodes=${s.supersededCodes.join(",")}（真实换版=人裁②）`,
      );
    if (s.retiredCount > 0)
      reasons.push(`${s.tool}: retiredCount=${s.retiredCount}（退役翻转保守停）`);
  }
  return reasons.length === 0
    ? { proceed: true }
    : { proceed: false, stopReasons: reasons };
}

// ── 批R20 Task 5:spawn 计划构造(纯面) ──
// TOOL_SCRIPT 映射 npm script 名;probeTable 仅 tech-req/calc 的 write 相带
// (interface-config 无 --std 探针面);summaryPath 写相与 dry 相同文件。
export const TOOL_SCRIPT: Record<QueueTool, string> = {
  "tech-req": "tech-req:import",
  "calc-method": "calc-method:import",
  "interface-config": "interface-config:import",
};

export const TOOL_PROBE_TABLE: Partial<Record<QueueTool, string>> = {
  "tech-req": "inspection_technical_requirements",
  "calc-method": "inspection_calculation_methods",
};

export type SpawnPlanStep = {
  phase: "dry-run" | "write";
  npmArgs: string[];
  summaryPath: string;
  probeTable?: string;
};

export function buildSpawnPlan(item: QueueItem): SpawnPlanStep[] {
  const steps: SpawnPlanStep[] = [];
  for (const c of item.candidates) {
    const base: string[] = [
      "run",
      TOOL_SCRIPT[c.tool],
      "--",
      c.candidatesPath,
      "--domain",
      item.domain,
    ];
    if (c.tool === "calc-method") {
      base.push("--regression", c.regressionPath as string);
    }
    const probe = TOOL_PROBE_TABLE[c.tool];
    const summaryPath = `${c.tool}-import-summary.json`;
    steps.push({ phase: "dry-run", npmArgs: [...base], summaryPath });
    steps.push({
      phase: "write",
      npmArgs: [...base, "--write"],
      summaryPath,
      ...(probe ? { probeTable: probe } : {}),
    });
  }
  return steps;
}

/** summary mtime 新鲜度:after>before 才算本步产物(防读陈旧 summary 假绿)。 */
export function isFresh(before: number, after: number): boolean {
  return after > before;
}

/** shell:true 拼命令行的参数消毒:含空白/引号/cmd 元字符(& | < > ^ %)的参数包双引号
 *  (引号转义)。冒烟 B 实锤:--std GB/T 11945-2019 不包引号被 shell 拆成 --std GB/T;
 *  终审 Important#1:cmd.exe 下 & 不包引号会拆命令行(_work/pcs&ri.json 先例)。
 *  % 在引号内仍会 env 展开,但只是变量替换非命令执行,数据损害路径不存在。 */
export function toShellArg(a: string): string {
  return /[\s"&|<>^%]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a;
}
