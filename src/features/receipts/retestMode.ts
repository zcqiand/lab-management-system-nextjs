// 复验方式显示标签（2026-11-11 用户裁定：接样/录入/详情三面增加复验）。
// 值域 = RetestMode 契约枚举（src/api/endpoints/model/retestMode.ts）。
export const RETEST_MODE_LABELS: Record<string, string> = {
  none: "无",
  double: "双倍复验",
  original: "原样复验",
};

export function retestModeLabel(mode?: string | null): string {
  if (!mode) return "—";
  return RETEST_MODE_LABELS[mode] ?? mode;
}
