// 批 P1-A：护栏计数快照纯函数。counts:snapshot CLI（scripts/counts-snapshot.ts）
// 用它产 tests/seeds/seed-counts.snapshot.json；护栏测试改读快照后，全局计数钉
// 不再手改——种子变了不重生成快照即红（自洽测试）。
// 纯函数零副作用：同 vitest 测试与 CLI 共 import（seed-paths.ts 同纪律）。
export type Row = Record<string, unknown>;

export type SeedCounts = {
  parameters: { total: number };
  object_parameters: { total: number };
  standard_parameters: { total: number };
  technical_requirements: { total: number; by_standard: Record<string, number> };
  calculation_methods: { total: number; by_standard: Record<string, number> };
};

/** by_standard：按指定键分组计数，键排序后写入（JSON 键序确定 → 快照幂等）。 */
function byStandard(rows: Row[], field: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const key = String(r[field] ?? "?");
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const out: Record<string, number> = {};
  for (const k of Object.keys(counts).sort()) out[k] = counts[k] ?? 0;
  return out;
}

export function buildSeedCounts(input: {
  parameters: Row[];
  objectParameters: Row[];
  standardParameters: Row[];
  technicalRequirements: Row[];
  calculationMethods: Row[];
}): SeedCounts {
  return {
    parameters: { total: input.parameters.length },
    object_parameters: { total: input.objectParameters.length },
    standard_parameters: { total: input.standardParameters.length },
    technical_requirements: {
      total: input.technicalRequirements.length,
      by_standard: byStandard(input.technicalRequirements, "judgment_standard_code"),
    },
    calculation_methods: {
      total: input.calculationMethods.length,
      by_standard: byStandard(input.calculationMethods, "testing_standard_code"),
    },
  };
}
