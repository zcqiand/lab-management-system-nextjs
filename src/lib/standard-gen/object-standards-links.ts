// 标准推导生成管线 · 项目↔标准挂链维护（REQ-2026-039 三裁：标准条款入库时需
// 维护项目↔标准 TESTING/JUDGMENT 挂链）。纯函数，无 IO 无 env（沿管线既有组织，
// CLI 薄包装注入写盘回调）。
//
// 三键 = inspection_object_code | inspection_standard_code | role（role ∈
// JUDGMENT | TESTING）——同 (obj,std) 允许双 role 并存（判定链/试验链各一条），
// 三键任一已存在即 skip（append-only 幂等，禁覆盖禁重复）。
// 新增行 stamp = LINK_SEED_STAMP（与既有种子行全量一致的固定时间戳，种子 diff
// 稳定不随挂钟漂移）。tech-req 侧补 role=JUDGMENT、calc 侧补 role=TESTING。

export type LinkRole = "JUDGMENT" | "TESTING";

/** 挂链种子行形状（shared/seeds/inspection_object_standards.json，无 id/sort_order 列） */
export interface ObjectStandardLinkRow {
  inspection_object_code: string;
  inspection_standard_code: string;
  role: LinkRole;
  remark: string | null;
  created_at: string;
  updated_at: string;
  [k: string]: unknown;
}

/** 新增挂链行的固定 stamp（与既有种子行 2026-01-01T00:00:00Z 全量一致） */
export const LINK_SEED_STAMP = "2026-01-01T00:00:00Z";

/** 挂链三键 */
export function objectStandardLinkKey(
  objectCode: string,
  standardCode: string,
  role: LinkRole,
): string {
  return `${objectCode}|${standardCode}|${role}`;
}

/**
 * 从落库行提取 (object, standard) 唯一对（保序，批内去重）。
 * stdField 由调用方给："judgment_standard_code"（tech-req）| "testing_standard_code"（calc）。
 */
export function collectLinkPairs<T extends { inspection_object_code: string }>(
  rows: T[],
  stdField: keyof T,
): Array<[string, string]> {
  const seen = new Set<string>();
  const pairs: Array<[string, string]> = [];
  for (const row of rows) {
    const objectCode = row.inspection_object_code;
    const standardCode = row[stdField];
    if (typeof standardCode !== "string" || standardCode === "") continue;
    const dedupe = `${objectCode}|${standardCode}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    pairs.push([objectCode, standardCode]);
  }
  return pairs;
}

/**
 * 三键幂等 append-only 补链：pairs 逐条查重，缺则按 role 追加新行（尾部、
 * stamp=LINK_SEED_STAMP、remark=null），在则 skip 计数。原行原序逐键不动。
 * 账 21 前置护栏（批 R2）：knownStandardCodes 给出时，pair 引用不在字典的
 * 标准码 → throw fail-fast（码不在字典即拒绝，防错位链经补链通道渗入挂链表）。
 * 缺省不启用（既有调用零破坏）。护栏先于任何写入动作。
 */
export function ensureObjectStandardLinks(
  links: ObjectStandardLinkRow[],
  pairs: Array<[string, string]>,
  role: LinkRole,
  knownStandardCodes?: ReadonlySet<string>,
): {
  rows: ObjectStandardLinkRow[];
  added: number;
  skipped: number;
  addedPairs: Array<[string, string]>;
} {
  if (knownStandardCodes) {
    for (const [, standardCode] of pairs) {
      if (!knownStandardCodes.has(standardCode)) {
        throw new Error(
          `standards-存在性护栏（账 21）: 标准码 "${standardCode}" 不在标准字典——禁挂新错位链，请先入字典或修正行码`,
        );
      }
    }
  }
  const existing = new Set(
    links.map((r) =>
      objectStandardLinkKey(
        r.inspection_object_code,
        r.inspection_standard_code,
        r.role as LinkRole,
      ),
    ),
  );
  const rows = [...links];
  const addedPairs: Array<[string, string]> = [];
  let skipped = 0;
  for (const [objectCode, standardCode] of pairs) {
    const key = objectStandardLinkKey(objectCode, standardCode, role);
    if (existing.has(key)) {
      skipped += 1;
      continue;
    }
    existing.add(key);
    addedPairs.push([objectCode, standardCode]);
    rows.push({
      inspection_object_code: objectCode,
      inspection_standard_code: standardCode,
      role,
      remark: null,
      created_at: LINK_SEED_STAMP,
      updated_at: LINK_SEED_STAMP,
    });
  }
  return { rows, added: addedPairs.length, skipped, addedPairs };
}

/**
 * --write 分支编排：先落业务行（writeRows——判定/计算行回写，失败即抛、
 * 成功后不回滚），再对 writtenRows 按三键补缺挂链，缺链>0 才 writeLinks
 * （零缺链不触碰种子文件）。挂链写失败 → 异常上抛（fail-fast 禁静默吞），
 * 已落库业务行保持不动（无回滚动作）。dry-run 分支不走本函数——CLI 直接用
 * ensureObjectStandardLinks 算 would-add 清单打印，零写入。
 */
export function writeRowsThenMaintainLinks<
  R extends { inspection_object_code: string } & Record<string, unknown>,
>(params: {
  writtenRows: R[];
  stdField: keyof R;
  links: ObjectStandardLinkRow[];
  role: LinkRole;
  knownStandardCodes?: ReadonlySet<string>;
  writeRows: () => void;
  writeLinks: (rows: ObjectStandardLinkRow[]) => void;
}): { added: number; skipped: number } {
  // ① 先落业务行（判定/计算行）——此步成功后不回滚
  params.writeRows();
  // ② 补缺挂链（护栏经 knownStandardCodes 透传；失败异常上抛，①的落库结果不动）
  const ensured = ensureObjectStandardLinks(
    params.links,
    collectLinkPairs(params.writtenRows, params.stdField),
    params.role,
    params.knownStandardCodes,
  );
  if (ensured.added > 0) {
    params.writeLinks(ensured.rows);
  }
  return { added: ensured.added, skipped: ensured.skipped };
}
