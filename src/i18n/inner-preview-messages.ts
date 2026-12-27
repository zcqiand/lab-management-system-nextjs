// 六语内页波 B2a 预览弹窗词（preview.*）：参数界面预览 / 报告名称界面预览 / 预览 mock 参数名。

const zhCN = {
  "preview.paramLabel": "参数界面",
  "preview.paramAria": "{label}预览",
  "preview.title": "预览 — {name}",
  "preview.reportAria": "报告名称界面预览 — {name}",
  "preview.reportTitle": "预览 — {name}（{code}）",
  "preview.specimenLabel": "样品界面",
  "preview.noSpecimen": "未绑定样品界面",
  "preview.noParams": "未关联检测参数",
  "preview.missingParams": "{count} 个参数未配置参数界面",
  "preview.seqAria": "界面序号 {seq}",
  "preview.paramName": "预览参数",
} as const;

type K = keyof typeof zhCN;

const zhTW: Record<K, string> = {
  "preview.paramLabel": "參數介面",
  "preview.paramAria": "{label}預覽",
  "preview.title": "預覽 — {name}",
  "preview.reportAria": "報告名稱介面預覽 — {name}",
  "preview.reportTitle": "預覽 — {name}（{code}）",
  "preview.specimenLabel": "樣品介面",
  "preview.noSpecimen": "未綁定樣品介面",
  "preview.noParams": "未關聯檢測參數",
  "preview.missingParams": "{count} 個參數未配置參數介面",
  "preview.seqAria": "介面序號 {seq}",
  "preview.paramName": "預覽參數",
};

const en: Record<K, string> = {
  "preview.paramLabel": "Parameter Interface",
  "preview.paramAria": "{label} Preview",
  "preview.title": "Preview — {name}",
  "preview.reportAria": "Report Name Interface Preview — {name}",
  "preview.reportTitle": "Preview — {name} ({code})",
  "preview.specimenLabel": "Sample Interface",
  "preview.noSpecimen": "No sample interface bound",
  "preview.noParams": "No test parameters linked",
  "preview.missingParams": "{count} parameter(s) have no parameter interface configured",
  "preview.seqAria": "Interface #{seq}",
  "preview.paramName": "Preview Parameter",
};

const ja: Record<K, string> = {
  "preview.paramLabel": "パラメータ画面",
  "preview.paramAria": "{label}プレビュー",
  "preview.title": "プレビュー — {name}",
  "preview.reportAria": "報告書名インターフェースプレビュー — {name}",
  "preview.reportTitle": "プレビュー — {name}（{code}）",
  "preview.specimenLabel": "サンプル画面",
  "preview.noSpecimen": "サンプル画面が未バインドです",
  "preview.noParams": "試験項目が紐付けられていません",
  "preview.missingParams": "{count} 件のパラメータにパラメータ画面が未設定です",
  "preview.seqAria": "画面番号 {seq}",
  "preview.paramName": "プレビューパラメータ",
};

const de: Record<K, string> = {
  "preview.paramLabel": "Parameteroberfläche",
  "preview.paramAria": "{label} Vorschau",
  "preview.title": "Vorschau — {name}",
  "preview.reportAria": "Berichtsnamen-Oberfläche Vorschau — {name}",
  "preview.reportTitle": "Vorschau — {name} ({code})",
  "preview.specimenLabel": "Probenoberfläche",
  "preview.noSpecimen": "Keine Probenoberfläche gebunden",
  "preview.noParams": "Keine Prüfparameter verknüpft",
  "preview.missingParams": "{count} Parameter ohne Parameteroberfläche",
  "preview.seqAria": "Oberflächennr. {seq}",
  "preview.paramName": "Vorschauparameter",
};

const es: Record<K, string> = {
  "preview.paramLabel": "Interfaz de parámetros",
  "preview.paramAria": "Vista previa de {label}",
  "preview.title": "Vista previa — {name}",
  "preview.reportAria": "Vista previa de interfaz de nombre de informe — {name}",
  "preview.reportTitle": "Vista previa — {name} ({code})",
  "preview.specimenLabel": "Interfaz de muestra",
  "preview.noSpecimen": "Sin interfaz de muestra vinculada",
  "preview.noParams": "Sin parámetros de prueba vinculados",
  "preview.missingParams": "{count} parámetro(s) sin interfaz de parámetros configurada",
  "preview.seqAria": "Interfaz n.º {seq}",
  "preview.paramName": "Parámetro de vista previa",
};

export const PREVIEW_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
