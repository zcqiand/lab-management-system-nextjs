// 六语内页波 B2b 词模块（reportPreview.*）：报告预览弹窗与 print 渲染链错误面。

const zhCN = {
  "reportPreview.title": "报告预览",
  "reportPreview.error.printUnreachable": "打印服务不可达",
  "reportPreview.error.templateUnregistered": "模板未登记",
  "reportPreview.error.previewFailed": "预览失败",
  "reportPreview.iframePreviewTitle": "报告预览 PDF",
  "reportPreview.iframePrintTitle": "报告打印 PDF",
  "reportPreview.noTemplate.line1": "当前报告类别（{code}）暂无报告模板。",
  "reportPreview.noTemplate.line2":
    "模板版式与 AcroForm 域归 print 渲染服务登记面（PDF_TEMPLATES 与 print 仓 TemplateRegistry 一一对应），增删模板先落 print 仓再回前端改名单。",
  "reportPreview.generating": "生成预览中...",
} as const;

type K = keyof typeof zhCN;

const zhTW: Record<K, string> = {
  "reportPreview.title": "報告預覽",
  "reportPreview.error.printUnreachable": "列印服務不可達",
  "reportPreview.error.templateUnregistered": "範本未登記",
  "reportPreview.error.previewFailed": "預覽失敗",
  "reportPreview.iframePreviewTitle": "報告預覽 PDF",
  "reportPreview.iframePrintTitle": "報告列印 PDF",
  "reportPreview.noTemplate.line1": "當前報告類別（{code}）暫無報告範本。",
  "reportPreview.noTemplate.line2":
    "範本版式與 AcroForm 域歸 print 渲染服務登記面（PDF_TEMPLATES 與 print 倉 TemplateRegistry 一一對應），增刪範本先落 print 倉再回前端改名單。",
  "reportPreview.generating": "生成預覽中...",
};

const en: Record<K, string> = {
  "reportPreview.title": "Report Preview",
  "reportPreview.error.printUnreachable": "Print service unreachable",
  "reportPreview.error.templateUnregistered": "Template not registered",
  "reportPreview.error.previewFailed": "Preview failed",
  "reportPreview.iframePreviewTitle": "Report Preview PDF",
  "reportPreview.iframePrintTitle": "Report Print PDF",
  "reportPreview.noTemplate.line1":
    "No report template is available for report category ({code}).",
  "reportPreview.noTemplate.line2":
    "Template layouts and AcroForm fields are managed by the print rendering service registry (PDF_TEMPLATES maps 1:1 to TemplateRegistry in the print repo); template additions/removals must land in the print repo first, then update the frontend list.",
  "reportPreview.generating": "Generating preview...",
};

const ja: Record<K, string> = {
  "reportPreview.title": "レポートプレビュー",
  "reportPreview.error.printUnreachable": "印刷サービスに接続できません",
  "reportPreview.error.templateUnregistered": "テンプレートが未登録です",
  "reportPreview.error.previewFailed": "プレビューに失敗しました",
  "reportPreview.iframePreviewTitle": "レポートプレビュー PDF",
  "reportPreview.iframePrintTitle": "レポート印刷 PDF",
  "reportPreview.noTemplate.line1":
    "現在のレポートカテゴリ（{code}）にはレポートテンプレートがありません。",
  "reportPreview.noTemplate.line2":
    "テンプレートのレイアウトと AcroForm フィールドは print レンダリングサービスの登録面が管理します（PDF_TEMPLATES と print リポジトリの TemplateRegistry は 1 対 1 対応）。テンプレートの追加・削除は先に print リポジトリへ反映し、その後フロントエンドの一覧を更新してください。",
  "reportPreview.generating": "プレビューを生成中...",
};

const de: Record<K, string> = {
  "reportPreview.title": "Berichtsvorschau",
  "reportPreview.error.printUnreachable": "Druckdienst nicht erreichbar",
  "reportPreview.error.templateUnregistered": "Vorlage nicht registriert",
  "reportPreview.error.previewFailed": "Vorschau fehlgeschlagen",
  "reportPreview.iframePreviewTitle": "Berichtsvorschau PDF",
  "reportPreview.iframePrintTitle": "Berichtsdruck PDF",
  "reportPreview.noTemplate.line1":
    "Für die Berichtskategorie ({code}) ist keine Berichtsvorlage verfügbar.",
  "reportPreview.noTemplate.line2":
    "Vorlagenlayout und AcroForm-Felder werden vom print-Renderdienst verwaltet (PDF_TEMPLATES entspricht 1:1 der TemplateRegistry im print-Repository). Vorlagen müssen zuerst im print-Repository hinterlegt und danach in der Frontend-Liste ergänzt werden.",
  "reportPreview.generating": "Vorschau wird erstellt...",
};

const es: Record<K, string> = {
  "reportPreview.title": "Vista previa del informe",
  "reportPreview.error.printUnreachable": "Servicio de impresión no disponible",
  "reportPreview.error.templateUnregistered": "Plantilla no registrada",
  "reportPreview.error.previewFailed": "Error de vista previa",
  "reportPreview.iframePreviewTitle": "Vista previa del informe PDF",
  "reportPreview.iframePrintTitle": "Impresión del informe PDF",
  "reportPreview.noTemplate.line1":
    "La categoría de informe ({code}) no tiene plantilla de informe disponible.",
  "reportPreview.noTemplate.line2":
    "El diseño de plantillas y los campos AcroForm los gestiona el servicio de renderizado print (PDF_TEMPLATES se corresponde 1:1 con TemplateRegistry en el repositorio print); las altas y bajas de plantillas deben registrarse primero en el repositorio print y luego actualizar la lista del frontend.",
  "reportPreview.generating": "Generando vista previa...",
};

export const REPORT_PREVIEW_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
