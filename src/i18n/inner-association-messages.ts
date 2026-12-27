// 六语内页波 B2a-ii 词模块（assoc.*）：AssociationManager 通用关联管理器。
// 2026-12-27 Phase 1：只翻译 UI chrome；默认 zh-CN 与既有字面量逐字一致。

const zhCN = {
  "assoc.common": "通用",
  "assoc.error.unknownEndpoint": "未知关联端点：{endpoint}",
  "assoc.error.filterSetFailed": "加载过滤集合失败",
  "assoc.error.addFailed": "添加失败",
  "assoc.error.removeFailed": "移除失败",
  "assoc.empty": "暂无关联",
  "assoc.removeAria": "移除 {code}",
  "assoc.remove": "移除",
  "assoc.selectPrefilterAria": "选择{label}",
  "assoc.selectPrefilter": "选择{label}",
  "assoc.selectTarget": "选择{label}",
  "assoc.selectPrefilterFirst": "请先选择{label}",
  "assoc.any": "不限",
  "assoc.pick": "（选）",
  "assoc.add": "添加",
} as const;

type K = keyof typeof zhCN;

const zhTW: Record<K, string> = {
  "assoc.common": "通用",
  "assoc.error.unknownEndpoint": "未知關聯端點：{endpoint}",
  "assoc.error.filterSetFailed": "載入過濾集合失敗",
  "assoc.error.addFailed": "新增失敗",
  "assoc.error.removeFailed": "移除失敗",
  "assoc.empty": "暫無關聯",
  "assoc.removeAria": "移除 {code}",
  "assoc.remove": "移除",
  "assoc.selectPrefilterAria": "選擇{label}",
  "assoc.selectPrefilter": "選擇{label}",
  "assoc.selectTarget": "選擇{label}",
  "assoc.selectPrefilterFirst": "請先選擇{label}",
  "assoc.any": "不限",
  "assoc.pick": "（選）",
  "assoc.add": "新增",
};

const en: Record<K, string> = {
  "assoc.common": "General",
  "assoc.error.unknownEndpoint": "Unknown link endpoint: {endpoint}",
  "assoc.error.filterSetFailed": "Failed to load filter set",
  "assoc.error.addFailed": "Failed to add",
  "assoc.error.removeFailed": "Failed to remove",
  "assoc.empty": "No links",
  "assoc.removeAria": "Remove {code}",
  "assoc.remove": "Remove",
  "assoc.selectPrefilterAria": "Select {label}",
  "assoc.selectPrefilter": "Select {label}",
  "assoc.selectTarget": "Select {label}",
  "assoc.selectPrefilterFirst": "Please select {label} first",
  "assoc.any": "Any",
  "assoc.pick": "(select)",
  "assoc.add": "Add",
};

const ja: Record<K, string> = {
  "assoc.common": "共通",
  "assoc.error.unknownEndpoint": "不明な関連エンドポイント：{endpoint}",
  "assoc.error.filterSetFailed": "フィルタセットの読み込みに失敗しました",
  "assoc.error.addFailed": "追加に失敗しました",
  "assoc.error.removeFailed": "削除に失敗しました",
  "assoc.empty": "関連がありません",
  "assoc.removeAria": "{code} を削除",
  "assoc.remove": "削除",
  "assoc.selectPrefilterAria": "{label}を選択",
  "assoc.selectPrefilter": "{label}を選択",
  "assoc.selectTarget": "{label}を選択",
  "assoc.selectPrefilterFirst": "先に{label}を選択してください",
  "assoc.any": "制限なし",
  "assoc.pick": "（選択）",
  "assoc.add": "追加",
};

const de: Record<K, string> = {
  "assoc.common": "Allgemein",
  "assoc.error.unknownEndpoint": "Unbekannter Verknüpfungsendpunkt: {endpoint}",
  "assoc.error.filterSetFailed": "Filtersatz konnte nicht geladen werden",
  "assoc.error.addFailed": "Hinzufügen fehlgeschlagen",
  "assoc.error.removeFailed": "Entfernen fehlgeschlagen",
  "assoc.empty": "Keine Verknüpfungen",
  "assoc.removeAria": "{code} entfernen",
  "assoc.remove": "Entfernen",
  "assoc.selectPrefilterAria": "{label} auswählen",
  "assoc.selectPrefilter": "{label} auswählen",
  "assoc.selectTarget": "{label} auswählen",
  "assoc.selectPrefilterFirst": "Bitte zuerst {label} auswählen",
  "assoc.any": "Alle",
  "assoc.pick": "(wählen)",
  "assoc.add": "Hinzufügen",
};

const es: Record<K, string> = {
  "assoc.common": "General",
  "assoc.error.unknownEndpoint": "Endpoint de vinculación desconocido: {endpoint}",
  "assoc.error.filterSetFailed": "Error al cargar el conjunto de filtros",
  "assoc.error.addFailed": "Error al añadir",
  "assoc.error.removeFailed": "Error al eliminar",
  "assoc.empty": "Sin vinculaciones",
  "assoc.removeAria": "Eliminar {code}",
  "assoc.remove": "Eliminar",
  "assoc.selectPrefilterAria": "Seleccionar {label}",
  "assoc.selectPrefilter": "Seleccionar {label}",
  "assoc.selectTarget": "Seleccionar {label}",
  "assoc.selectPrefilterFirst": "Seleccione primero {label}",
  "assoc.any": "Todos",
  "assoc.pick": "(elegir)",
  "assoc.add": "Añadir",
};

export const ASSOCIATION_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
