// 六语内页波 B2b 词模块（dynamicForm.*）：动态表单渲染器通用采集卡与表格 chrome。

const zhCN = {
  "dynamicForm.techReqLabel": "技术要求{unit}：",
  "dynamicForm.resultLabel": "检测结果{unit}",
  "dynamicForm.techReqAria": "技术要求",
  "dynamicForm.resultPlaceholder": "录入检测结果",
  "dynamicForm.notEntered": "未录入",
  "dynamicForm.unrated": "未评定",
  "dynamicForm.seq": "序号",
  "dynamicForm.specimenAria": "试件 {index} {label}",
  "dynamicForm.rowColAria": "第 {row} 行 {col}",
  "dynamicForm.evalFailed": "求值失败",
  "dynamicForm.pendingDeps": "待依赖参数录入：{msg}",
  "dynamicForm.warningWrap": "（{warning}）",
} as const;

type K = keyof typeof zhCN;

const zhTW: Record<K, string> = {
  "dynamicForm.techReqLabel": "技術要求{unit}：",
  "dynamicForm.resultLabel": "檢測結果{unit}",
  "dynamicForm.techReqAria": "技術要求",
  "dynamicForm.resultPlaceholder": "錄入檢測結果",
  "dynamicForm.notEntered": "未錄入",
  "dynamicForm.unrated": "未評定",
  "dynamicForm.seq": "序號",
  "dynamicForm.specimenAria": "試件 {index} {label}",
  "dynamicForm.rowColAria": "第 {row} 行 {col}",
  "dynamicForm.evalFailed": "求值失敗",
  "dynamicForm.pendingDeps": "待依賴參數錄入：{msg}",
  "dynamicForm.warningWrap": "（{warning}）",
};

const en: Record<K, string> = {
  "dynamicForm.techReqLabel": "Technical requirement{unit}:",
  "dynamicForm.resultLabel": "Test result{unit}",
  "dynamicForm.techReqAria": "Technical requirement",
  "dynamicForm.resultPlaceholder": "Enter test result",
  "dynamicForm.notEntered": "Not entered",
  "dynamicForm.unrated": "Not rated",
  "dynamicForm.seq": "No.",
  "dynamicForm.specimenAria": "Specimen {index} {label}",
  "dynamicForm.rowColAria": "Row {row} {col}",
  "dynamicForm.evalFailed": "Evaluation failed",
  "dynamicForm.pendingDeps": "Waiting for dependent parameters: {msg}",
  "dynamicForm.warningWrap": "({warning})",
};

const ja: Record<K, string> = {
  "dynamicForm.techReqLabel": "技術要件{unit}：",
  "dynamicForm.resultLabel": "検査結果{unit}",
  "dynamicForm.techReqAria": "技術要件",
  "dynamicForm.resultPlaceholder": "検査結果を入力",
  "dynamicForm.notEntered": "未入力",
  "dynamicForm.unrated": "未判定",
  "dynamicForm.seq": "No.",
  "dynamicForm.specimenAria": "供試体 {index} {label}",
  "dynamicForm.rowColAria": "{row} 行目 {col}",
  "dynamicForm.evalFailed": "評価に失敗しました",
  "dynamicForm.pendingDeps": "依存パラメータの入力を待っています：{msg}",
  "dynamicForm.warningWrap": "（{warning}）",
};

const de: Record<K, string> = {
  "dynamicForm.techReqLabel": "Technische Anforderung{unit}:",
  "dynamicForm.resultLabel": "Prüfergebnis{unit}",
  "dynamicForm.techReqAria": "Technische Anforderung",
  "dynamicForm.resultPlaceholder": "Prüfergebnis eingeben",
  "dynamicForm.notEntered": "Nicht erfasst",
  "dynamicForm.unrated": "Nicht bewertet",
  "dynamicForm.seq": "Nr.",
  "dynamicForm.specimenAria": "Prüfkörper {index} {label}",
  "dynamicForm.rowColAria": "Zeile {row} {col}",
  "dynamicForm.evalFailed": "Auswertung fehlgeschlagen",
  "dynamicForm.pendingDeps": "Warten auf abhängige Parameter: {msg}",
  "dynamicForm.warningWrap": "({warning})",
};

const es: Record<K, string> = {
  "dynamicForm.techReqLabel": "Requisito técnico{unit}:",
  "dynamicForm.resultLabel": "Resultado de prueba{unit}",
  "dynamicForm.techReqAria": "Requisito técnico",
  "dynamicForm.resultPlaceholder": "Ingresar resultado de prueba",
  "dynamicForm.notEntered": "Sin registrar",
  "dynamicForm.unrated": "Sin calificar",
  "dynamicForm.seq": "N.º",
  "dynamicForm.specimenAria": "Probeta {index} {label}",
  "dynamicForm.rowColAria": "Fila {row} {col}",
  "dynamicForm.evalFailed": "Error de evaluación",
  "dynamicForm.pendingDeps": "Esperando parámetros dependientes: {msg}",
  "dynamicForm.warningWrap": "({warning})",
};

export const DYNAMIC_FORM_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
