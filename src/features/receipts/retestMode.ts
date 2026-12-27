// 复验方式显示标签（2026-11-11 用户裁定：接样/录入/详情三面增加复验）。
// 值域 = RetestMode 契约枚举（src/api/endpoints/model/retestMode.ts）。
// 六语：显示走主目录 receipt.retest.*，未知值回退原样。
import { t as defaultT } from "@/i18n";

export const RETEST_MODE_LABELS: Record<string, string> = {
  none: "无",
  double: "双倍复验",
  original: "原样复验",
};

const RETEST_MODE_KEYS: Record<string, string> = {
  none: "receipt.retest.none",
  double: "receipt.retest.double",
  original: "receipt.retest.original",
};

export function retestModeLabel(
  mode?: string | null,
  translate: (key: string) => string = defaultT,
): string {
  if (!mode) return "—";
  const key = RETEST_MODE_KEYS[mode];
  return key ? translate(key) : mode;
}
