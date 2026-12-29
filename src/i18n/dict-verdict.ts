// dictVerdict —— ②UI 字典：verdict 闭集枚举映射（refdata-i18n Task 12，签名
// plan 钉死）。闭集：合格/符合→verdict.pass；不合格/不符合→verdict.fail；
// 未知值（—/空串/自由文本）原样返回不抛错——录入新产生记录的自由文本暂回退
// 原文（spec ② 已知边界，种子静态 demo 可接受）。flow_status 映射走既有
// flowStageLabel（flow.stage.* 六语目录，见 src/lib/flow-labels.ts）。
import { MESSAGES } from "./messages";

const VERDICT_KEY_BY_VALUE: Record<string, "verdict.pass" | "verdict.fail"> = {
  合格: "verdict.pass",
  符合: "verdict.pass",
  不合格: "verdict.fail",
  不符合: "verdict.fail",
};

export function dictVerdict(value: string, locale: string): string {
  const key = VERDICT_KEY_BY_VALUE[value];
  if (!key) return value;
  const entry = (MESSAGES as Record<string, Record<string, string>>)[locale];
  return entry?.[key] ?? value;
}
