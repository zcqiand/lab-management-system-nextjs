// 六语内页波 B2b 词模块（dataEntry.sampleField.* / dataEntry.extField）：
// 录入弹窗「当前样品：」行样品的各属性后缀。

const zhCN = {
  "dataEntry.sampleField.sampleName": " / 样品名称：{value}",
  "dataEntry.sampleField.brand": " / 牌号：{value}",
  "dataEntry.sampleField.model": " / 型号：{value}",
  "dataEntry.sampleField.specification": " / 规格：{value}",
  "dataEntry.sampleField.grade": " / 等级：{value}",
  "dataEntry.sampleField.manufacturer": " / 厂家：{value}",
  "dataEntry.sampleField.structuralPart": " / 部位：{value}",
  "dataEntry.sampleField.representQuantity": " / 代表数量：{value}",
  "dataEntry.sampleField.sampleQuantity": " / 样品数量：{value}",
  "dataEntry.sampleField.batchNumber": " / 批号：{value}",
  "dataEntry.sampleField.supplyUnit": " / 供销：{value}",
  "dataEntry.sampleField.arrivalDate": " / 进场：{value}",
  "dataEntry.sampleField.samplingDate": " / 取样：{value}",
  "dataEntry.sampleField.remark": " / 备注：{value}",
  "dataEntry.extField": " / {label}：{value}",
} as const;

type K = keyof typeof zhCN;

const zhTW: Record<K, string> = {
  "dataEntry.sampleField.sampleName": " / 樣品名稱：{value}",
  "dataEntry.sampleField.brand": " / 牌號：{value}",
  "dataEntry.sampleField.model": " / 型號：{value}",
  "dataEntry.sampleField.specification": " / 規格：{value}",
  "dataEntry.sampleField.grade": " / 等級：{value}",
  "dataEntry.sampleField.manufacturer": " / 廠家：{value}",
  "dataEntry.sampleField.structuralPart": " / 部位：{value}",
  "dataEntry.sampleField.representQuantity": " / 代表數量：{value}",
  "dataEntry.sampleField.sampleQuantity": " / 樣品數量：{value}",
  "dataEntry.sampleField.batchNumber": " / 批號：{value}",
  "dataEntry.sampleField.supplyUnit": " / 供銷：{value}",
  "dataEntry.sampleField.arrivalDate": " / 進場：{value}",
  "dataEntry.sampleField.samplingDate": " / 取樣：{value}",
  "dataEntry.sampleField.remark": " / 備註：{value}",
  "dataEntry.extField": " / {label}：{value}",
};

const en: Record<K, string> = {
  "dataEntry.sampleField.sampleName": " / Sample name: {value}",
  "dataEntry.sampleField.brand": " / Brand: {value}",
  "dataEntry.sampleField.model": " / Model: {value}",
  "dataEntry.sampleField.specification": " / Specification: {value}",
  "dataEntry.sampleField.grade": " / Grade: {value}",
  "dataEntry.sampleField.manufacturer": " / Manufacturer: {value}",
  "dataEntry.sampleField.structuralPart": " / Part: {value}",
  "dataEntry.sampleField.representQuantity": " / Representative quantity: {value}",
  "dataEntry.sampleField.sampleQuantity": " / Sample quantity: {value}",
  "dataEntry.sampleField.batchNumber": " / Batch no.: {value}",
  "dataEntry.sampleField.supplyUnit": " / Supplier: {value}",
  "dataEntry.sampleField.arrivalDate": " / Arrival: {value}",
  "dataEntry.sampleField.samplingDate": " / Sampling: {value}",
  "dataEntry.sampleField.remark": " / Remarks: {value}",
  "dataEntry.extField": " / {label}: {value}",
};

const ja: Record<K, string> = {
  "dataEntry.sampleField.sampleName": " / 試料名：{value}",
  "dataEntry.sampleField.brand": " / 銘柄：{value}",
  "dataEntry.sampleField.model": " / 型番：{value}",
  "dataEntry.sampleField.specification": " / 仕様：{value}",
  "dataEntry.sampleField.grade": " / 等級：{value}",
  "dataEntry.sampleField.manufacturer": " / メーカー：{value}",
  "dataEntry.sampleField.structuralPart": " / 部位：{value}",
  "dataEntry.sampleField.representQuantity": " / 代表数量：{value}",
  "dataEntry.sampleField.sampleQuantity": " / 試料数量：{value}",
  "dataEntry.sampleField.batchNumber": " / ロット番号：{value}",
  "dataEntry.sampleField.supplyUnit": " / 供給元：{value}",
  "dataEntry.sampleField.arrivalDate": " / 搬入：{value}",
  "dataEntry.sampleField.samplingDate": " / 採取：{value}",
  "dataEntry.sampleField.remark": " / 備考：{value}",
  "dataEntry.extField": " / {label}：{value}",
};

const de: Record<K, string> = {
  "dataEntry.sampleField.sampleName": " / Probenname: {value}",
  "dataEntry.sampleField.brand": " / Marke: {value}",
  "dataEntry.sampleField.model": " / Modell: {value}",
  "dataEntry.sampleField.specification": " / Spezifikation: {value}",
  "dataEntry.sampleField.grade": " / Güteklasse: {value}",
  "dataEntry.sampleField.manufacturer": " / Hersteller: {value}",
  "dataEntry.sampleField.structuralPart": " / Bauteil: {value}",
  "dataEntry.sampleField.representQuantity": " / Repräsentative Menge: {value}",
  "dataEntry.sampleField.sampleQuantity": " / Probenmenge: {value}",
  "dataEntry.sampleField.batchNumber": " / Chargennr.: {value}",
  "dataEntry.sampleField.supplyUnit": " / Lieferant: {value}",
  "dataEntry.sampleField.arrivalDate": " / Anlieferung: {value}",
  "dataEntry.sampleField.samplingDate": " / Probenahme: {value}",
  "dataEntry.sampleField.remark": " / Bemerkung: {value}",
  "dataEntry.extField": " / {label}: {value}",
};

const es: Record<K, string> = {
  "dataEntry.sampleField.sampleName": " / Nombre de muestra: {value}",
  "dataEntry.sampleField.brand": " / Marca: {value}",
  "dataEntry.sampleField.model": " / Modelo: {value}",
  "dataEntry.sampleField.specification": " / Especificación: {value}",
  "dataEntry.sampleField.grade": " / Grado: {value}",
  "dataEntry.sampleField.manufacturer": " / Fabricante: {value}",
  "dataEntry.sampleField.structuralPart": " / Parte: {value}",
  "dataEntry.sampleField.representQuantity": " / Cantidad representativa: {value}",
  "dataEntry.sampleField.sampleQuantity": " / Cantidad de muestra: {value}",
  "dataEntry.sampleField.batchNumber": " / N.º de lote: {value}",
  "dataEntry.sampleField.supplyUnit": " / Proveedor: {value}",
  "dataEntry.sampleField.arrivalDate": " / Llegada: {value}",
  "dataEntry.sampleField.samplingDate": " / Muestreo: {value}",
  "dataEntry.sampleField.remark": " / Observaciones: {value}",
  "dataEntry.extField": " / {label}: {value}",
};

export const DATA_ENTRY_SAMPLE_FIELDS_MESSAGES = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
  de,
  es,
} as const;
