// 六语内页波 B2a 两级树词（tree.*）：检测项目/标准两级树 + 拖拽列表 chrome。

const zhCN = {
  "tree.error.roleLinksFallback": "标准挂链加载失败，已回退仅按项目关联过滤",
  "tree.error.sortSaveFailed": "排序保存失败",
  "tree.noObjects": "暂无检测项目",
  "tree.noLinkedStandards": "暂无关联标准",
  "tree.standardCountTitle": "技术要求条数",
  "tree.selectStandardHint": "请先选择左侧检测项目下的检测标准",
  "tree.dragHint": "拖拽行调整顺序",
  "tree.emptyData": "暂无数据",
  "tree.selectStandardFirst": "请先选择左侧检测标准",
  "tree.dragHandle": "拖拽手柄",
} as const;

type K = keyof typeof zhCN;

const zhTW: Record<K, string> = {
  "tree.error.roleLinksFallback": "標準掛鏈載入失敗，已回退僅按項目關聯過濾",
  "tree.error.sortSaveFailed": "排序儲存失敗",
  "tree.noObjects": "暫無檢測項目",
  "tree.noLinkedStandards": "暫無關聯標準",
  "tree.standardCountTitle": "技術要求筆數",
  "tree.selectStandardHint": "請先選擇左側檢測項目下的檢測標準",
  "tree.dragHint": "拖拽列調整順序",
  "tree.emptyData": "暫無資料",
  "tree.selectStandardFirst": "請先選擇左側檢測標準",
  "tree.dragHandle": "拖拽手柄",
};

const en: Record<K, string> = {
  "tree.error.roleLinksFallback":
    "Failed to load standard links; falling back to object-link filtering only",
  "tree.error.sortSaveFailed": "Failed to save order",
  "tree.noObjects": "No inspection objects",
  "tree.noLinkedStandards": "No linked standards",
  "tree.standardCountTitle": "Technical requirement count",
  "tree.selectStandardHint":
    "Please select a test standard under an inspection object on the left",
  "tree.dragHint": "Drag rows to reorder",
  "tree.emptyData": "No data",
  "tree.selectStandardFirst": "Please select a test standard on the left",
  "tree.dragHandle": "Drag handle",
};

const ja: Record<K, string> = {
  "tree.error.roleLinksFallback":
    "標準リンクの読み込みに失敗したため、プロジェクト関連のみでフィルタします",
  "tree.error.sortSaveFailed": "並び順の保存に失敗しました",
  "tree.noObjects": "検測項目がありません",
  "tree.noLinkedStandards": "関連標準がありません",
  "tree.standardCountTitle": "技術要求件数",
  "tree.selectStandardHint": "左の検測項目の下にある検測標準を先に選択してください",
  "tree.dragHint": "行をドラッグして順序を変更",
  "tree.emptyData": "データがありません",
  "tree.selectStandardFirst": "左の検測標準を先に選択してください",
  "tree.dragHandle": "ドラッグハンドル",
};

const de: Record<K, string> = {
  "tree.error.roleLinksFallback":
    "Standardverknüpfungen konnten nicht geladen werden; Filter nur nach Objektverknüpfung",
  "tree.error.sortSaveFailed": "Sortierung konnte nicht gespeichert werden",
  "tree.noObjects": "Keine Prüfobjekte",
  "tree.noLinkedStandards": "Keine verknüpften Standards",
  "tree.standardCountTitle": "Anzahl technischer Anforderungen",
  "tree.selectStandardHint":
    "Bitte zuerst einen Prüfstandard unter einem Prüfobjekt links auswählen",
  "tree.dragHint": "Zeilen ziehen, um die Reihenfolge zu ändern",
  "tree.emptyData": "Keine Daten",
  "tree.selectStandardFirst": "Bitte zuerst links einen Prüfstandard auswählen",
  "tree.dragHandle": "Ziehgriff",
};

const es: Record<K, string> = {
  "tree.error.roleLinksFallback":
    "Error al cargar los enlaces de normas; se filtra solo por enlace de objeto",
  "tree.error.sortSaveFailed": "Error al guardar el orden",
  "tree.noObjects": "Sin objetos de inspección",
  "tree.noLinkedStandards": "Sin normas vinculadas",
  "tree.standardCountTitle": "Cantidad de requisitos técnicos",
  "tree.selectStandardHint":
    "Seleccione primero una norma de prueba bajo un objeto de inspección a la izquierda",
  "tree.dragHint": "Arrastre las filas para reordenar",
  "tree.emptyData": "Sin datos",
  "tree.selectStandardFirst": "Seleccione primero una norma de prueba a la izquierda",
  "tree.dragHandle": "Asa de arrastre",
};

export const CAPABILITY_TREE_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
