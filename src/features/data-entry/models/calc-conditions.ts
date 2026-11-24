// 负值物理有效性守卫旗标解析（2026-11-24 人批「② +① 执行」，spec 裁定 2/4）。
// calc_methods 行 conditions JSON 串 `{"resultNonNegative":true}` → 请求体旗标。
// 判定逻辑与 rules src/lib/calc-conditions.ts parseNonNegativeFlag 逐字面镜像：
// 只认 `=== true`（禁兜底，env-no-fallback 同纪律）；脏值宽读 off 不抛错
// （请求组装路径，脏 JSON 不得炸录入卡）。
export function resultNonNegativeOf(conditions: string | null | undefined): boolean {
  if (!conditions) return false;
  try {
    const parsed: unknown = JSON.parse(conditions);
    return (
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as Record<string, unknown>).resultNonNegative === true
    );
  } catch {
    return false;
  }
}
