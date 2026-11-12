// 标准推导生成管线 · P2 计算方法通路与编排（批C Task 5）。
// 编排序：机械门（calc-method-gate）→ append-only merge（同键任何状态已存在 →
// skip 计数，禁覆盖——批B裁定②推论同源）。纯函数，无 IO 无 env（spec §4.2/§5）。

import {
  calcMethodKey,
  runCalcMethodGate,
  type CalcMethodCandidate,
  type CalcMethodGateOptions,
  type CalcMethodSeedRow,
} from "@/lib/standard-gen/calc-method-gate";
import type { GateRejection } from "@/lib/standard-gen/tech-req-gate";

// 重导出（消费仓测试 import 路径锚 pipeline 模块；TS2459：仅 import 不重导出，外部取不到）
export type { CalcMethodCandidate, CalcMethodSeedRow };

export interface CalcMethodPipelineReport {
  acceptedNew: number;
  skippedExisting: number;
  medCount: number;
  rejected: GateRejection[];
}

/**
 * append-only merge（泛型，Task 8 P3 interfaces 复用）：
 * 同键（任何状态）已存在 → skip 计数、原行逐键不动；新键 → stamp(row, now) 后 append。
 * Ruling（ledger Task 5）：泛型 T 无 sort_order（P3 interfaces 行 7 键无此列）——
 * sort_order=max+10 与 created_at/updated_at 都在调用方 stamp 闭包内落，本函数只做
 * 键集判重与计数。批内同键不去重检查由 gate/pipeline 侧 candidates 语义承担（P2 门
 * 逐条独立，重复 candidate 若同键会双双 append——P3 消费时用 Set 预去重，见 Task 8）。
 */
export function mergeAppendOnly<T, R>(
  candidates: T[],
  currentRows: R[],
  keyOf: (row: T | R) => string,
  now: string,
  stamp: (row: T, now: string) => R,
): { rows: R[]; acceptedNew: number; skippedExisting: number } {
  const existingKeys = new Set(currentRows.map(keyOf));
  const appended: R[] = [];
  let acceptedNew = 0;
  let skippedExisting = 0;
  for (const row of candidates) {
    const key = keyOf(row);
    if (existingKeys.has(key)) {
      skippedExisting += 1;
      continue;
    }
    existingKeys.add(key);
    acceptedNew += 1;
    appended.push(stamp(row, now));
  }
  return {
    rows: [...currentRows, ...appended],
    acceptedNew,
    skippedExisting,
  };
}

/** P2 编排：gate → mergeAppendOnly（stamp 落 sort_order=max+10 与时间戳）。 */
export function runCalcMethodPipeline(
  candidates: CalcMethodCandidate[],
  currentRows: CalcMethodSeedRow[],
  now: string,
  opts: CalcMethodGateOptions,
): { rows: CalcMethodSeedRow[]; report: CalcMethodPipelineReport } {
  const gate = runCalcMethodGate(candidates, opts);
  const maxSortOrder = currentRows.reduce((max, r) => Math.max(max, r.sort_order), 0);
  const merge = mergeAppendOnly(
    gate.accepted,
    currentRows,
    calcMethodKey,
    now,
    (row, stampNow) => ({
      ...row,
      sort_order: maxSortOrder + 10,
      created_at: stampNow,
      updated_at: stampNow,
    }),
  );
  return {
    rows: merge.rows,
    report: {
      acceptedNew: merge.acceptedNew,
      skippedExisting: merge.skippedExisting,
      medCount: gate.medCount,
      rejected: gate.rejected,
    },
  };
}
