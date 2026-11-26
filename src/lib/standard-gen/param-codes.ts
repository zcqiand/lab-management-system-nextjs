// 批 P1-C：参数码号空闲查证纯函数。codes:check CLI
// （scripts/param-codes-check.ts）消费；退役段真源 =
// src/data/param-code-registry.json（首版回填人批 2026-11-26）。
// 立码指纹（HISTORY 批R15）：字典 max+1 可能落在退役区间内——空闲查证必须
// 查退役段全段，不止现役值集。
export type RetiredRange = {
  start: string;
  end: string;
  batch: string;
  reason: string;
};

export type CodeVerdict = {
  code: string;
  num: number | null;
  verdict: "FREE" | "COLLISION" | "RETIRED" | "GAP" | "MALFORMED";
};

const CODE_RE = /^IP-(\d{3,4})$/;

/**
 * --codes 旗标后取词：遇下一个 -- 开头旗标停；形状坏令牌**原样透传**（交
 * checkParamCodes 判 MALFORMED——CLI 曾在此正则预滤，MALFORMED 判定不可达、
 * 潦草候选静默 exit 0，批 P1 终审 Important 3）。
 */
export function collectCodeArgs(argv: string[]): string[] {
  const idx = argv.indexOf("--codes");
  if (idx < 0) return [];
  const out: string[] = [];
  for (const a of argv.slice(idx + 1)) {
    if (a.startsWith("--")) break;
    out.push(a);
  }
  return out;
}

function parseNum(code: string): number | null {
  const m = CODE_RE.exec(code);
  return m ? Number(m[1]) : null;
}

function inRetired(num: number, retired: RetiredRange[]): boolean {
  return retired.some((r) => {
    const lo = parseNum(r.start);
    const hi = parseNum(r.end);
    return lo !== null && hi !== null && num >= lo && num <= hi;
  });
}

/**
 * 判定序：MALFORMED → COLLISION（在位优先于退役）→ RETIRED → GAP（≤ 现役 max
 * 且未在位未退役=号段空洞）→ FREE（> max 且空闲非退役）。
 */
export function checkParamCodes(
  codes: string[],
  existingCodes: string[],
  retired: RetiredRange[],
): CodeVerdict[] {
  const existing = new Set(existingCodes);
  const maxExisting = existingCodes.reduce((max, c) => {
    const n = parseNum(c);
    return n !== null && n > max ? n : max;
  }, 0);
  return codes.map((code) => {
    const num = parseNum(code);
    if (num === null) return { code, num: null, verdict: "MALFORMED" as const };
    if (existing.has(code)) return { code, num, verdict: "COLLISION" as const };
    if (inRetired(num, retired)) return { code, num, verdict: "RETIRED" as const };
    if (num <= maxExisting) return { code, num, verdict: "GAP" as const };
    return { code, num, verdict: "FREE" as const };
  });
}

/**
 * 现役 max+1 起连号取 count 个，逐候选过「非在位 + 非退役」闸（跳退役段）。
 * free 不足 count → throw（message 带已得数）。
 */
export function nextFreeParamCodes(
  count: number,
  existingCodes: string[],
  retired: RetiredRange[],
): string[] {
  const existing = new Set(existingCodes);
  let candidate =
    existingCodes.reduce((max, c) => {
      const n = parseNum(c);
      return n !== null && n > max ? n : max;
    }, 0) + 1;
  const out: string[] = [];
  while (out.length < count) {
    const code = `IP-${String(candidate).padStart(4, "0")}`;
    if (!existing.has(code) && !inRetired(candidate, retired)) out.push(code);
    candidate += 1;
    if (candidate > 9999) {
      throw new Error(`nextFreeParamCodes: 号段耗尽（已得 ${out.length}/${count}）`);
    }
  }
  return out;
}
