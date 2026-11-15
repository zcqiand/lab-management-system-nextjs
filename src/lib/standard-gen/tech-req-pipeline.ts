// 标准推导生成管线 · P1 版本行通路与编排（批 B Task 2）。
// 编排序：机械门（curated = 现行 verified+reviewed 作双源 baseline）→
// append-only merge（同键任何状态已存在 → skip 计数，禁覆盖——裁定②推论，
// 防 runtime 限值形状回归）→ superseded 退役翻转（裁定③：换版=新 version 行，
// 旧行随标准 superseded 翻 rejected）。纯函数，无 IO 无 env（spec §4/§5）。

import {
  limitKey,
  runTechReqGate,
  type GateRejection,
  type TechReqCandidate,
  type TechReqSeedRow,
} from "@/lib/standard-gen/tech-req-gate";

export interface StandardsSeedRow {
  code: string;
  name: string;
  version: string;
  status: string;
  [k: string]: unknown;
}

export interface PipelineReport {
  acceptedNew: number;
  skippedExisting: number;
  medCount: number;
  retired: number;
  rejected: GateRejection[];
}

/** 同键 = DB PK 八键（obj|param|std|brand|model|spec|grade|sieve——V020 收尾缺口修复 2026-11-15；批C Task 1 ③单份实现收口：真身在 gate，此处 import 本地使用 + re-export 保持既有 import 面） */
export { limitKey };

/**
 * 裁定③退役翻转：status === "superseded" 的标准，名下 verified/reviewed 行翻
 * rejected、updated_at=now；active 不动；已 rejected/draft 不动（不重复翻、不翻草稿）。
 */
export function retireSuperseded(
  rows: TechReqSeedRow[],
  standards: StandardsSeedRow[],
  now: string,
): { rows: TechReqSeedRow[]; retired: number } {
  const supersededCodes = new Set(
    standards.filter((s) => s.status === "superseded").map((s) => s.code),
  );
  let retired = 0;
  const out = rows.map((row) => {
    if (
      supersededCodes.has(row.judgment_standard_code) &&
      (row.verification_status === "verified" || row.verification_status === "reviewed")
    ) {
      retired += 1;
      return { ...row, verification_status: "rejected", updated_at: now };
    }
    return row;
  });
  return { rows: out, retired };
}

/**
 * P1 编排：gate → append-only merge → retireSuperseded。
 * 新键 append：sort_order = 现行 max+10、created_at=updated_at=now、verified。
 */
export function runTechReqPipeline(
  candidates: TechReqCandidate[],
  currentRows: TechReqSeedRow[],
  standards: StandardsSeedRow[],
  now: string,
  opts?: { ratioParamAllowlist?: string[]; domain: string },
): { rows: TechReqSeedRow[]; report: PipelineReport; accepted: TechReqSeedRow[] } {
  const curated = currentRows.filter(
    (r) => r.verification_status === "verified" || r.verification_status === "reviewed",
  );
  const gate = runTechReqGate(candidates, curated, opts);

  const existingKeys = new Set(currentRows.map(limitKey));
  const maxSortOrder = currentRows.reduce((max, r) => Math.max(max, r.sort_order), 0);

  let acceptedNew = 0;
  let skippedExisting = 0;
  let nextSortOrder = maxSortOrder + 10;
  const appended: TechReqSeedRow[] = [];
  for (const row of gate.accepted) {
    const key = limitKey(row);
    // append-only：同键任何状态已存在 → skip；键集含批内已 append（批内同键不去重
    // 会产出互相矛盾的 verified 行——终审 I-1）
    if (existingKeys.has(key)) {
      skippedExisting += 1;
      continue;
    }
    existingKeys.add(key);
    acceptedNew += 1;
    appended.push({
      ...row,
      // V020（2026-11-15 方案 A 人批）：变体列 DB 侧 NOT NULL DEFAULT ''——
      // append 行携 null 时 seed:db upsert 显式 NULL 传参炸 NOT NULL（DEFAULT
      // 不兜底显式 NULL），写种子前 coerce null→''（'' 哨兵=不限维度）；
      // 终审 Important #2：sieve 同面（契约 sieve: string|null 放宽后不漏）
      brand: row.brand ?? "",
      model: row.model ?? "",
      grade: row.grade ?? "",
      spec: row.spec ?? "",
      sieve: row.sieve ?? "",
      sort_order: nextSortOrder,
      created_at: now,
      updated_at: now,
    });
    nextSortOrder += 10;
  }

  const merged = [...currentRows, ...appended];
  const { rows, retired } = retireSuperseded(merged, standards, now);

  return {
    rows,
    report: {
      acceptedNew,
      skippedExisting,
      medCount: gate.medCount,
      retired,
      rejected: gate.rejected,
    },
    accepted: gate.accepted,
  };
}
