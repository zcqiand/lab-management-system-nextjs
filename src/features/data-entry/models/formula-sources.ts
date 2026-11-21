// 批F3：formula 求值源双源合并（r75 修正版）。
// 键二分语义：ident 在卡输入列 field 集内 -> 卡内值优先（ext 平袋 /
// renderer 击键面，Number 化，空/非数 -> undefined）-> 跨参数记录兜底；
// 否则 IP 形 -> 跨参数记录；都缺 -> undefined（禁兜 0，缺失语义由算法层警告承担）。
// 实况接线：卡内 dirty 值在 renderer 本地 values，页面只见 onChange 回传的
// ext 平袋（dataBufs[k]）——无 totalTable 嵌套袋（首版假设错误已翻正）。

export type Column = { field: string; mode?: string };
// 兼容 FormSchema（columns?: number | SchemaTableColumn[]）与卡 config 原始形。
export type CardConfig = {
  fields: Array<{ field?: string; columns?: number | Column[] | null }>;
};

const asNumber = (v: unknown): number | undefined => {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
};

// 取格统一口径：直接键，或 table 袋层级 bag[tableField][ident]，值取行首元素。
// 真形状：values/ext.totalTable = {V44: [11], ...}（table 字段名 totalTable，
// rows=1 行数组）。嵌套扫描收窄到已知 table 字段名（终审 Minor 2）——ext 袋
// 混入其它嵌套对象时不再按 Object.values 顺序静默取错源。
function readCell(
  bag: Record<string, unknown> | null | undefined,
  ident: string,
  tableFields: string[] = [],
): unknown {
  if (!bag) return undefined;
  const direct = bag[ident];
  if (direct !== undefined) return Array.isArray(direct) ? direct[0] : direct;
  for (const tf of tableFields) {
    const v = bag[tf];
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const inner = (v as Record<string, unknown>)[ident];
      if (inner !== undefined) return Array.isArray(inner) ? inner[0] : inner;
    }
  }
  return undefined;
}

// ident 提取与 calc-engine parser 同则：IP 码连字吸并（IP-0622 一枚 token）。
export function formulaIdentsOf(formula: string): string[] {
  const out: string[] = [];
  for (const mt of formula.matchAll(/[A-Za-z_][A-Za-z0-9_]*(?:-[0-9]+)?/g)) {
    const tok = mt[0];
    if (!out.includes(tok)) out.push(tok);
  }
  return out;
}

// 导出仅为双源等价守卫测试（终审 Minor 5）——renderer 路径喂 parseFormSchema
// 产物、页面路径喂原始 config，两集分叉=一拍滞后复活。
export function inputFieldSet(cardConfig?: CardConfig | null): Set<string> {
  const columns = cardConfig?.fields?.[0]?.columns;
  const list = Array.isArray(columns) ? columns : [];
  return new Set(list.filter((c) => c.mode === "input").map((c) => c.field));
}

// 已知 table 字段名（columns 为列数组的 fields 条目）——嵌套取格只认这些袋键。
function tableFieldNames(cardConfig?: CardConfig | null): string[] {
  const out: string[] = [];
  for (const f of cardConfig?.fields ?? []) {
    if (f.field && Array.isArray(f.columns)) out.push(f.field);
  }
  return out;
}

// 页面侧：ext 平袋（dataBufs[k] ?? record.ext）优先，跨参数记录兜底。
export function buildFormulaCrossValues(args: {
  formula: string;
  cardConfig?: CardConfig | null;
  extBag?: Record<string, unknown> | null;
  paramResultValue: (code: string) => number | undefined;
}): Record<string, number | undefined> {
  const out: Record<string, number | undefined> = {};
  const idents = formulaIdentsOf(args.formula);
  const inputFields = inputFieldSet(args.cardConfig);
  const tables = tableFieldNames(args.cardConfig);
  for (const ident of idents) {
    if (inputFields.has(ident)) {
      const v = asNumber(readCell(args.extBag, ident, tables));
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

// renderer 侧：击键面（本地 values）覆盖卡输入列，页面 crossValues 兜底——
// 消掉「onChange 回传 ext 再触发页面重算」的一拍滞后。
export function mergeFormulaCrossValues(args: {
  formula: string;
  cardConfig?: CardConfig | null;
  liveValues: Record<string, unknown>;
  fallback: Record<string, number | undefined>;
}): Record<string, number | undefined> {
  const out: Record<string, number | undefined> = {};
  const idents = formulaIdentsOf(args.formula);
  const inputFields = inputFieldSet(args.cardConfig);
  const tables = tableFieldNames(args.cardConfig);
  for (const ident of idents) {
    if (inputFields.has(ident)) {
      const v = asNumber(readCell(args.liveValues, ident, tables));
      if (v !== undefined) {
        out[ident] = v;
        continue;
      }
    }
    out[ident] = args.fallback[ident];
  }
  return out;
}
