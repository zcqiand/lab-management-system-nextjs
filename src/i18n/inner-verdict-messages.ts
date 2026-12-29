// 六语内页波 verdict 词（verdict.*，refdata-i18n Task 12 ②UI 字典）。
// 闭集枚举 test_records.verdict 的展示文案；键集合由 zh-CN 对齐，见
// inner-messages.ts 合并口与 tests/lib/i18n.dom.test.ts 钉面。

const zhCN = {
  "verdict.pass": "合格",
  "verdict.fail": "不合格",
};

const zhTW: typeof zhCN = {
  "verdict.pass": "合格",
  "verdict.fail": "不合格",
};

const en: typeof zhCN = {
  "verdict.pass": "Pass",
  "verdict.fail": "Fail",
};

const ja: typeof zhCN = {
  "verdict.pass": "合格",
  "verdict.fail": "不合格",
};

const de: typeof zhCN = {
  "verdict.pass": "Bestanden",
  "verdict.fail": "Nicht bestanden",
};

const es: typeof zhCN = {
  "verdict.pass": "Conforme",
  "verdict.fail": "No conforme",
};

export const VERDICT_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
