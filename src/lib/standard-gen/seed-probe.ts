// 批 P1-B：通用 seeds↔DB 逐字段探针纯函数。probe:seeds CLI
// （scripts/probe-seeds.ts）用它比对种子 JSON 行与 DB 行。
// 归一语义（钉死，测试面九钉）：
//  - 键 = keyFields 顺序 join("|")
//  - 比对字段集 = 种子行键集（DB 侧多余列如 tenant/created_at 不参与）
//  - 值归一：双侧 null/undefined 判等；双侧可 Number() 且至少一侧 number →
//    Number 等价；否则严格 String 相等（"30.0" ≈ 30，"0" ≠ null）
//  - 对象/数组列（jsonb）：canonical JSON（键排序递归）深比——String() 化
//    "[object Object]" 恒等是假阴性洞（批 P1 终审 Critical 面修）
//  - 键在任一侧 >1 行 → 单条 DUPLICATE_KEY（双侧计数），该键不逐字段配对、
//    不判 MISSING——静默折叠（Map 后写覆盖 + seen 抑制）曾使缺行漂移不可见
// 输出按 key 再 field 排序（fail 面 = CLI 侧 exit 1）。
export type Row = Record<string, unknown>;

export type ProbeDiff = {
  key: string;
  field: string | null;
  kind: "MISSING_IN_DB" | "MISSING_IN_SEED" | "FIELD_MISMATCH" | "DUPLICATE_KEY";
  seed: unknown;
  db: unknown;
};

function rowKey(row: Row, keyFields: string[]): string {
  return keyFields.map((f) => String(row[f])).join("|");
}

/** 时间戳归一：DB timestamptz 回 Date 对象，种子是 ISO 串；同刻异形（Z vs .000Z）判等。 */
function epochOf(v: unknown): number | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getTime();
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/** canonical JSON：键排序递归深比（对象/数组列专用；标量仍走 valueEqual 归一）。 */
function canonicalJson(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (typeof v === "object") {
    if (v instanceof Date) return JSON.stringify(v.toISOString());
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

function isPlainish(v: unknown): boolean {
  return v !== null && v !== undefined && !(v instanceof Date) && typeof v === "object";
}

function valueEqual(a: unknown, b: unknown): boolean {
  const aNil = a === null || a === undefined;
  const bNil = b === null || b === undefined;
  if (aNil || bNil) return aNil && bNil;
  const aEpoch = epochOf(a);
  const bEpoch = epochOf(b);
  if (aEpoch !== null && bEpoch !== null) return aEpoch === bEpoch;
  if (isPlainish(a) || isPlainish(b)) return canonicalJson(a) === canonicalJson(b);
  const aNum =
    typeof a === "number" ||
    (typeof a === "string" && a.trim() !== "" && Number.isFinite(Number(a)));
  const bNum =
    typeof b === "number" ||
    (typeof b === "string" && b.trim() !== "" && Number.isFinite(Number(b)));
  if ((typeof a === "number" || typeof b === "number") && aNum && bNum) {
    return Number(a) === Number(b);
  }
  return String(a) === String(b);
}

export function probeTable(
  seedRows: Row[],
  dbRows: Row[],
  keyFields: string[],
): ProbeDiff[] {
  // 键重复检测先行：任一侧 >1 行 → DUPLICATE_KEY 单条 diff（双侧计数），
  // 该键不逐字段配对也不判 MISSING（配对对象歧义，静默折叠是假阴性洞）。
  const countBy = (rows: Row[]): Map<string, number> => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const k = rowKey(r, keyFields);
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const seedCount = countBy(seedRows);
  const dbCount = countBy(dbRows);
  const duplicated = new Set<string>();
  for (const [k, n] of seedCount) if (n > 1) duplicated.add(k);
  for (const [k, n] of dbCount) if (n > 1) duplicated.add(k);

  const dbByKey = new Map<string, Row>();
  for (const r of dbRows) dbByKey.set(rowKey(r, keyFields), r);

  const diffs: ProbeDiff[] = [];
  for (const key of duplicated) {
    diffs.push({
      key,
      field: null,
      kind: "DUPLICATE_KEY",
      seed: seedCount.get(key) ?? 0,
      db: dbCount.get(key) ?? 0,
    });
  }

  const seen = new Set<string>();
  const seedFields = new Set<string>();
  for (const r of seedRows) {
    for (const k of Object.keys(r)) seedFields.add(k);
  }

  for (const s of seedRows) {
    const key = rowKey(s, keyFields);
    seen.add(key);
    if (duplicated.has(key)) continue;
    const d = dbByKey.get(key);
    if (!d) {
      diffs.push({ key, field: null, kind: "MISSING_IN_DB", seed: null, db: null });
      continue;
    }
    for (const field of [...seedFields].sort()) {
      if (!Object.prototype.hasOwnProperty.call(s, field)) continue;
      if (!valueEqual(s[field], d[field])) {
        diffs.push({
          key,
          field,
          kind: "FIELD_MISMATCH",
          seed: s[field],
          db: d[field] ?? null,
        });
      }
    }
  }
  for (const d of dbRows) {
    const key = rowKey(d, keyFields);
    if (!seen.has(key)) {
      diffs.push({ key, field: null, kind: "MISSING_IN_SEED", seed: null, db: null });
    }
  }
  return diffs.sort((a, b) =>
    a.key === b.key
      ? String(a.field).localeCompare(String(b.field))
      : a.key.localeCompare(b.key),
  );
}

// 批R20 Task 2：probe:seeds --std 双零假绿门（挂账转正，用户 2026-11-26 人裁）。
// --std 过滤后 seed/db 双侧皆零 = 码不在种子也不在 DB——静默 exit 0 曾假绿
// （spaced 变体 / 码号真形查证缺口）。任一侧非零 = 真 diff 面，交给 probeTable。
export function assertStdSurface(
  seedCount: number,
  dbCount: 0 | number,
  std: string,
): void {
  if (seedCount === 0 && dbCount === 0) {
    throw new Error(
      `双零假绿防护：std=${std} 在种子与 DB 均零行——查 spaced 变体/码号真形（codes:check / corpus:dump 实证）`,
    );
  }
}
