// 六语内页波组合目录（Wave A + Wave B1）。
// 按域模块拆文件以控制单文件体积；此处按语言合并，
// 由 messages.ts 展开进六语主目录，键集合与占位符对齐由 i18n 单测钉住。

import { COMMON_MESSAGES } from "./inner-common-messages";
import { SHELL_MESSAGES } from "./inner-shell-messages";
import { CONTRACTS_MESSAGES } from "./inner-contracts-messages";
import { DICT_MESSAGES } from "./inner-dict-messages";
import { FLOW_MESSAGES } from "./inner-flow-messages";
import { TASK_REPORT_MESSAGES } from "./inner-task-report-messages";
import { DASHBOARD_MESSAGES } from "./inner-dashboard-messages";
import { RECEIPT_LIST_MESSAGES } from "./inner-receipt-list-messages";
import { RECEIPT_FORM_MESSAGES } from "./inner-receipt-form-messages";
import { RECEIPT_DETAIL_MESSAGES } from "./inner-receipt-detail-messages";
import { VERDICT_MESSAGES } from "./inner-verdict-messages";
import { SAMPLE_DETAIL_MESSAGES } from "./inner-sample-detail-messages";
import { SAMPLE_MESSAGES } from "./inner-sample-messages";
import { SAMPLE_FORM_MESSAGES } from "./inner-sample-form-messages";
import { FLOW_CALC_MESSAGES } from "./inner-flow-calc-messages";
import { PREVIEW_MESSAGES } from "./inner-preview-messages";
import { CAPABILITY_COMMON_MESSAGES } from "./inner-capability-common-messages";
import { CAPABILITY_TREE_MESSAGES } from "./inner-capability-tree-messages";
import { ASSOCIATION_MESSAGES } from "./inner-association-messages";
import { CAPABILITY_LIST_MESSAGES } from "./inner-capability-list-messages";
import { INTERFACE_LIST_MESSAGES } from "./inner-interface-list-messages";
import { CALC_METHOD_MESSAGES } from "./inner-calc-method-messages";
import { TECH_REQ_MESSAGES } from "./inner-tech-req-messages";
import { DATA_ENTRY_MESSAGES } from "./inner-data-entry-messages";
import { DATA_ENTRY_SAMPLE_FIELDS_MESSAGES } from "./inner-data-entry-sample-fields-messages";
import { DYNAMIC_FORM_MESSAGES } from "./inner-dynamic-form-messages";
import { REPORT_PREVIEW_MESSAGES } from "./inner-report-preview-messages";

function merge<L extends "zh-CN" | "zh-TW" | "en" | "ja" | "de" | "es">(locale: L) {
  return {
    ...COMMON_MESSAGES[locale],
    ...SHELL_MESSAGES[locale],
    ...CONTRACTS_MESSAGES[locale],
    ...DICT_MESSAGES[locale],
    ...FLOW_MESSAGES[locale],
    ...TASK_REPORT_MESSAGES[locale],
    ...DASHBOARD_MESSAGES[locale],
    ...RECEIPT_LIST_MESSAGES[locale],
    ...RECEIPT_FORM_MESSAGES[locale],
    ...RECEIPT_DETAIL_MESSAGES[locale],
    ...VERDICT_MESSAGES[locale],
    ...SAMPLE_DETAIL_MESSAGES[locale],
    ...SAMPLE_MESSAGES[locale],
    ...SAMPLE_FORM_MESSAGES[locale],
    ...FLOW_CALC_MESSAGES[locale],
    ...PREVIEW_MESSAGES[locale],
    ...CAPABILITY_COMMON_MESSAGES[locale],
    ...CAPABILITY_TREE_MESSAGES[locale],
    ...ASSOCIATION_MESSAGES[locale],
    ...CAPABILITY_LIST_MESSAGES[locale],
    ...INTERFACE_LIST_MESSAGES[locale],
    ...CALC_METHOD_MESSAGES[locale],
    ...TECH_REQ_MESSAGES[locale],
    ...DATA_ENTRY_MESSAGES[locale],
    ...DATA_ENTRY_SAMPLE_FIELDS_MESSAGES[locale],
    ...DYNAMIC_FORM_MESSAGES[locale],
    ...REPORT_PREVIEW_MESSAGES[locale],
  };
}

export const INNER_MESSAGES = {
  "zh-CN": merge("zh-CN"),
  "zh-TW": merge("zh-TW"),
  en: merge("en"),
  ja: merge("ja"),
  de: merge("de"),
  es: merge("es"),
} as const;
