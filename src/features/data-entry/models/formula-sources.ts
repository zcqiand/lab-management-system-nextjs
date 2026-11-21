// 批F3：formula 求值源双源合并。
// 键二分：ident 在卡输入列 field 集内 -> 卡内 dirty 值优先（Number 化，
// 空/非数 -> undefined）-> 跨参数记录兜底；否则 IP 形 -> 跨参数记录；
// 都缺 -> undefined（禁兜 0，缺失语义由算法层警告承担）。

export type Column = { field: string; mode?: string };
export type CardConfig = { fields: Array<{ type: string; columns?: Column[] }> };
type DirtyBag = Record<string, Record<string, unknown>>;

const asNumber = (v: unknown): number | undefined => {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
};

export function buildFormulaCrossValues(args: {
  paramCode: string;
  formula: string;
  cardConfig?: CardConfig;
  dirtyInputs: DirtyBag;
  record?: { ext?: Record<string, unknown> } | null;
  paramResultValue: (code: string) => number | undefined;
}): Record<string, number | undefined> {
  const out: Record<string, number | undefined> = {};
  const idents = formulaIdentsOf(args.formula);
  const columns = args.cardConfig?.fields?.[0]?.columns ?? [];
  const inputFields = new Set(
    columns.filter((c) => c.mode === "input").map((c) => c.field),
  );
  const bag = args.dirtyInputs?.totalTable ?? {};
  for (const ident of idents) {
    if (inputFields.has(ident)) {
      const cells = bag[ident];
      const cell = Array.isArray(cells) ? cells[0] : undefined;
      const v = asNumber(cell);
      if (v !== undefined) {
        out[ident] = v;
        continue;
      }
    }
    const rec = args.paramResultValue(ident);
    out[ident] = rec !== undefined ? rec : undefined;
  }
  return out;
}

// ident 提取与 calc-engine parser 同则：IP 码连字吸并（IP-0622 一枚 token）。
function formulaIdentsOf(formula: string): string[] {
  const out: string[] = [];
  for (const mt of formula.matchAll(/[A-Za-z_][A-Za-z0-9_]*(?:-[0-9]+)?/g)) {
    const tok = mt[0];
    if (!out.includes(tok)) out.push(tok);
  }
  return out;
}
