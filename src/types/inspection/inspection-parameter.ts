/**
 * 检测参数（InspectionParameter）— M06.F03
 *
 * 跨检测项目、跨检测标准复用的参数主数据；名称与单位。
 */

export interface InspectionParameter {
  id: string;
  /** 稳定编码，例如 IP-STE001。 */
  code: string;
  /** 显示名。 */
  name: string;
  /** refdata-i18n 孪生列（optional object；缺键回基列）。 */
  nameI18n?: Record<string, string>;
  /** 参数单位，可空。 */
  unit?: string;
  /** official / custom。 */
  sourceType: "official" | "custom";
  /** 列表展示排序。 */
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
