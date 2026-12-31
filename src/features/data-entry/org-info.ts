// 机构信息（M01.F01 报告头机构栏）——本地常量，非 API 域。
//
// 2026-09-17 SSOT 清理（用户裁定）：原私生端点 GET /api/org-info 已删除
// （shared tsp 无此路径；数据本身是静态 demo 单例，不构成动态接口需求）。
// 若未来机构信息需要动态化/多租户化，必须先进 shared tsp 契约再生成，
// 不允许恢复手写端点。
//
// 2026-12-31 六语化批（Task 10，官方译名用户批）：单例常量 → Record<Locale, OrgInfo>。
// 三翻译字段（orgName/registeredAddress/testingSiteAddress）per-locale；
// 五码表面（postalCode/contactPhone/email/qualificationCertNo/updatedAt）各语逐字相同。
// zh-CN 值逐字保持单例时代原值。

import type { Locale } from "@/i18n/messages";

/** 机构信息形状（报告模板消费的 7 字段 + updatedAt 占位） */
export interface OrgInfo {
  orgName: string;
  registeredAddress: string;
  testingSiteAddress: string;
  postalCode: string;
  contactPhone: string;
  email: string;
  qualificationCertNo: string;
  updatedAt: string;
}

/** 六语机构信息（zh-CN=原单例值逐字；三翻译字段=2026-12-31 用户批译名）。 */
export const ORG_INFO: Record<Locale, OrgInfo> = {
  "zh-CN": {
    orgName: "中国建筑检测中心",
    registeredAddress: "北京市海淀区中关村大街 1 号",
    testingSiteAddress: "北京市朝阳区望京西路 8 号",
    postalCode: "100080",
    contactPhone: "010-88880000",
    email: "lab@xx-test.cn",
    qualificationCertNo: "CMA L1234",
    updatedAt: "2026-09-17T00:00:00.000Z",
  },
  "zh-TW": {
    orgName: "中國建築檢測中心",
    registeredAddress: "北京市海澱區中關村大街 1 號",
    testingSiteAddress: "北京市朝陽區望京西路 8 號",
    postalCode: "100080",
    contactPhone: "010-88880000",
    email: "lab@xx-test.cn",
    qualificationCertNo: "CMA L1234",
    updatedAt: "2026-09-17T00:00:00.000Z",
  },
  en: {
    orgName: "China Building Testing Center",
    registeredAddress: "No. 1 Zhongguancun Street, Haidian District, Beijing",
    testingSiteAddress: "No. 8 Wangjing West Street, Chaoyang District, Beijing",
    postalCode: "100080",
    contactPhone: "010-88880000",
    email: "lab@xx-test.cn",
    qualificationCertNo: "CMA L1234",
    updatedAt: "2026-09-17T00:00:00.000Z",
  },
  ja: {
    orgName: "中国建築検査センター",
    registeredAddress: "北京市海淀区中関村大街1号",
    testingSiteAddress: "北京市朝陽区望京西路8号",
    postalCode: "100080",
    contactPhone: "010-88880000",
    email: "lab@xx-test.cn",
    qualificationCertNo: "CMA L1234",
    updatedAt: "2026-09-17T00:00:00.000Z",
  },
  de: {
    orgName: "Chinesisches Bauprüfungszentrum",
    registeredAddress: "Zhongguancun-Straße 1, Bezirk Haidian, Peking",
    testingSiteAddress: "Wangjing-Weststraße 8, Bezirk Chaoyang, Peking",
    postalCode: "100080",
    contactPhone: "010-88880000",
    email: "lab@xx-test.cn",
    qualificationCertNo: "CMA L1234",
    updatedAt: "2026-09-17T00:00:00.000Z",
  },
  es: {
    orgName: "Centro de Inspección de Construcción de China",
    registeredAddress: "Calle Zhongguancun n.º 1, distrito de Haidian, Pekín",
    testingSiteAddress: "Calle Wangjing Oeste n.º 8, distrito de Chaoyang, Pekín",
    postalCode: "100080",
    contactPhone: "010-88880000",
    email: "lab@xx-test.cn",
    qualificationCertNo: "CMA L1234",
    updatedAt: "2026-09-17T00:00:00.000Z",
  },
};

/** 按语种取机构信息条目（Locale 键穷尽，无回退——语种归一归 i18n 内核）。 */
export function orgInfoFor(locale: Locale): OrgInfo {
  return ORG_INFO[locale];
}
