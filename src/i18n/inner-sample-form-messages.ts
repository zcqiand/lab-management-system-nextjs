// 六语内页波 B1 样品表单弹窗词（sampleForm.*，SampleFormModal 用）。

const zhCN = {
  "sampleForm.create": "新建样品",
  "sampleForm.edit": "编辑样品",
  "sampleForm.project": "所属项目",
  "sampleForm.name": "样品名称",
  "sampleForm.code": "样品编号",
  "sampleForm.manufacturer": "生产厂家",
  "sampleForm.manufacturerPlaceholder": "如：沙钢集团",
  "sampleForm.structuralPart": "结构部位",
  "sampleForm.structuralPartPlaceholder": "如：一层柱A-3",
  "sampleForm.representQuantity": "代表数量",
  "sampleForm.representQuantityPlaceholder": "如：60t、200个",
  "sampleForm.errProject": "请输入所属项目",
  "sampleForm.errName": "请输入样品名称",
  "sampleForm.errCode": "请输入样品编号",
} as const;

type K = keyof typeof zhCN;

const zhTW: Record<K, string> = {
  "sampleForm.create": "新建樣品",
  "sampleForm.edit": "編輯樣品",
  "sampleForm.project": "所屬專案",
  "sampleForm.name": "樣品名稱",
  "sampleForm.code": "樣品編號",
  "sampleForm.manufacturer": "生產廠家",
  "sampleForm.manufacturerPlaceholder": "如：沙鋼集團",
  "sampleForm.structuralPart": "結構部位",
  "sampleForm.structuralPartPlaceholder": "如：一層柱A-3",
  "sampleForm.representQuantity": "代表數量",
  "sampleForm.representQuantityPlaceholder": "如：60t、200個",
  "sampleForm.errProject": "請輸入所屬專案",
  "sampleForm.errName": "請輸入樣品名稱",
  "sampleForm.errCode": "請輸入樣品編號",
};

const en: Record<K, string> = {
  "sampleForm.create": "New Sample",
  "sampleForm.edit": "Edit Sample",
  "sampleForm.project": "Project",
  "sampleForm.name": "Sample Name",
  "sampleForm.code": "Sample Code",
  "sampleForm.manufacturer": "Manufacturer",
  "sampleForm.manufacturerPlaceholder": "e.g. Shagang Group",
  "sampleForm.structuralPart": "Structural Part",
  "sampleForm.structuralPartPlaceholder": "e.g. 1F Column A-3",
  "sampleForm.representQuantity": "Rep. Quantity",
  "sampleForm.representQuantityPlaceholder": "e.g. 60 t, 200 pcs",
  "sampleForm.errProject": "Please enter the project",
  "sampleForm.errName": "Please enter the sample name",
  "sampleForm.errCode": "Please enter the sample code",
};

const ja: Record<K, string> = {
  "sampleForm.create": "新規サンプル",
  "sampleForm.edit": "サンプル編集",
  "sampleForm.project": "所属プロジェクト",
  "sampleForm.name": "サンプル名",
  "sampleForm.code": "サンプル番号",
  "sampleForm.manufacturer": "製造者",
  "sampleForm.manufacturerPlaceholder": "例：沙鋼グループ",
  "sampleForm.structuralPart": "構造部位",
  "sampleForm.structuralPartPlaceholder": "例：1階柱A-3",
  "sampleForm.representQuantity": "代表数量",
  "sampleForm.representQuantityPlaceholder": "例：60t、200個",
  "sampleForm.errProject": "所属プロジェクトを入力してください",
  "sampleForm.errName": "サンプル名を入力してください",
  "sampleForm.errCode": "サンプル番号を入力してください",
};

const de: Record<K, string> = {
  "sampleForm.create": "Neue Probe",
  "sampleForm.edit": "Probe bearbeiten",
  "sampleForm.project": "Projekt",
  "sampleForm.name": "Probenname",
  "sampleForm.code": "Probenkennung",
  "sampleForm.manufacturer": "Hersteller",
  "sampleForm.manufacturerPlaceholder": "z. B. Shagang-Gruppe",
  "sampleForm.structuralPart": "Bauteil",
  "sampleForm.structuralPartPlaceholder": "z. B. 1. OG Stütze A-3",
  "sampleForm.representQuantity": "Rep. Menge",
  "sampleForm.representQuantityPlaceholder": "z. B. 60 t, 200 Stk.",
  "sampleForm.errProject": "Bitte Projekt eingeben",
  "sampleForm.errName": "Bitte Probennamen eingeben",
  "sampleForm.errCode": "Bitte Probenkennung eingeben",
};

const es: Record<K, string> = {
  "sampleForm.create": "Nueva muestra",
  "sampleForm.edit": "Editar muestra",
  "sampleForm.project": "Proyecto",
  "sampleForm.name": "Nombre de la muestra",
  "sampleForm.code": "Código de muestra",
  "sampleForm.manufacturer": "Fabricante",
  "sampleForm.manufacturerPlaceholder": "p. ej. Grupo Shagang",
  "sampleForm.structuralPart": "Parte estructural",
  "sampleForm.structuralPartPlaceholder": "p. ej. Columna 1F A-3",
  "sampleForm.representQuantity": "Cant. representativa",
  "sampleForm.representQuantityPlaceholder": "p. ej. 60 t, 200 uds.",
  "sampleForm.errProject": "Introduzca el proyecto",
  "sampleForm.errName": "Introduzca el nombre de la muestra",
  "sampleForm.errCode": "Introduzca el código de muestra",
};

export const SAMPLE_FORM_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
