import type {
  ParamInterface as ParamInterfaceRow,
  ParamInterfaceLink,
} from "@/api/endpoints/model";

/**
 * 把「参数↔界面」关联派发成「参数 → 界面 schema」查找表（ADR-0056：
 * component_path 与 link.config 均已随契约退役，返回 interfaceCode + schema config + version）。
 *
 * 作用域特异性优先（2026-11-10 第二波裁定，不再引 sortOrder）：
 * 1. inspectionStandardCode 精确命中当前检测依据；
 * 2. reportNameCode 命中当前报告类别；
 * 3. 无作用域（通用）兜底。
 * 同层多条 → 取先登记者（稳定序）；link 指向不存在的界面 → 忽略；
 * 外报告作用域不作兜底，避免串卡。
 *
 * 复验双倍（2026-11-20 收敛批）：retestMode=double 时不再查 `-retest` 变体行
 * （4 张变体卡已退役），改为对命中界面 config 深拷贝翻倍——table rows / series
 * count ×2（缺省基线=渲染器缺省 2），其余字段原样；原 seed config 不被污染。
 */
export interface ResolvedParamInterface {
  /** 界面 code（调试/预览用；渲染本身只认 config） */
  interfaceCode: string;
  /** 表单结构 schema（渲染器唯一输入） */
  config?: Record<string, unknown>;
  /** 表单结构版本 */
  version?: number;
}

/** series 族字段类型（与 seeds 守卫 T3 的 SERIES 集同源；count 是试件数唯一源） */
const SERIES_TYPES = new Set(["number_series", "input_series", "select_series"]);

/**
 * 复验双倍：table rows 与 series count ×2，缺省按渲染器缺省 2 起翻；其余字段原样。
 * 深拷贝返回——原 seed config 不被原地污染（守卫：resolveInterfaceByParam.test.ts）。
 */
function doubleConfig(
  config?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!config) return config;
  const cloned = structuredClone(config);
  const fields = (cloned.fields ?? []) as Array<Record<string, unknown>>;
  for (const f of fields) {
    const type = typeof f.type === "string" ? f.type : "";
    if (SERIES_TYPES.has(type)) {
      f.count = (typeof f.count === "number" ? f.count : 2) * 2;
    } else if (type === "table") {
      f.rows = (typeof f.rows === "number" ? f.rows : 2) * 2;
    }
  }
  return cloned;
}

export function resolveInterfaceByParam(
  interfaces: ParamInterfaceRow[],
  links: ParamInterfaceLink[],
  categoryCode?: string,
  standardCode?: string,
  /** 复验方式：double 时命中界面 config 深拷贝翻倍（rows/count ×2）；original/none 原样 */
  retestMode?: string,
): Record<string, ResolvedParamInterface> {
  const byCode = new Map(interfaces.map((i) => [i.code, i]));
  const byParam = new Map<string, ParamInterfaceLink[]>();
  for (const l of links) {
    if (!byCode.has(l.paramInterfaceCode)) continue;
    const arr = byParam.get(l.inspectionParameterCode) ?? [];
    arr.push(l);
    byParam.set(l.inspectionParameterCode, arr);
  }
  const out: Record<string, ResolvedParamInterface> = {};
  for (const [paramCode, list] of byParam) {
    const stdMatched = standardCode
      ? list.filter((l) => l.inspectionStandardCode === standardCode)
      : [];
    const reportMatched = categoryCode
      ? list.filter((l) => l.reportNameCode === categoryCode)
      : [];
    const generic = list.filter((l) => !l.reportNameCode && !l.inspectionStandardCode);
    const pool = stdMatched.length
      ? stdMatched
      : reportMatched.length
        ? reportMatched
        : generic;
    if (pool.length === 0) continue;
    const link = pool[0];
    if (!link) continue;
    const best = byCode.get(link.paramInterfaceCode);
    if (!best) continue;
    out[paramCode] = {
      interfaceCode: best.code,
      config: retestMode === "double" ? doubleConfig(best.config) : best.config,
      version: best.version,
    };
  }
  return out;
}
