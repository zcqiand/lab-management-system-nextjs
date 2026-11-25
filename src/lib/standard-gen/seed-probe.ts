// 批 P1-B：通用 seeds↔DB 逐字段探针纯函数。probe:seeds CLI
// （scripts/probe-seeds.ts）用它比对种子 JSON 行与 DB 行。
// 归一语义（钉死，测试面六钉）：
//  - 键 = keyFields 顺序 join("|")
//  - 比对字段集 = 种子行键集（DB 侧多余列如 tenant/created_at 不参与）
//  - 值归一：双侧 null/undefined 判等；双侧可 Number() 且至少一侧 number →
//    Number 等价；否则严格 String 相等（"30.0" ≈ 30，"0" ≠ null）
// 输出按 key 再 field 排序（fail 面 = CLI 侧 exit 1）。
export type Row = Record<string, unknown>;

export type ProbeDiff = {
  key: string;
  field: string | null;
  kind: "MISSING_IN_DB" | "MISSING_IN_SEED" | "FIELD_MISMATCH";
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

function valueEqual(a: unknown, b: unknown): boolean {
  const aNil = a === null || a === undefined;
  const bNil = b === null || b === undefined;
  if (aNil || bNil) return aNil && bNil;
  const aEpoch = epochOf(a);
  const bEpoch = epochOf(b);
  if (aEpoch !== null && bEpoch !== null) return aEpoch === bEpoch;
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
  const dbByKey = new Map<string, Row>();
  for (const r of dbRows) dbByKey.set(rowKey(r, keyFields), r);

  const diffs: ProbeDiff[] = [];
  const seen = new Set<string>();
  const seedFields = new Set<string>();
  for (const r of seedRows) {
    for (const k of Object.keys(r)) seedFields.add(k);
  }

  for (const s of seedRows) {
    const key = rowKey(s, keyFields);
    seen.add(key);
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
