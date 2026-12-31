// ORG_INFO 六语化（六语化批 2026-12-31 Task 10）——报告头机构栏 per-locale。
//
// 行为标准（spec 2026-12-31-report-template-i18n）：
//  - ORG_INFO 形状 Record<Locale, OrgInfo>：六语键齐全、每语 8 字段全非空 string；
//  - orgInfoFor(locale) 按语种取条目；
//  - zh-CN 值逐字不变（机构信息单例时代的原值，回归钉）；
//  - 三翻译字段（orgName/registeredAddress/testingSiteAddress）各语 ≠ zh-CN；
//    其余五键（postalCode/contactPhone/email/qualificationCertNo/updatedAt）各语逐字相同
//    （码表/编号/联系方式无翻译面）。
// 官方译名 2026-12-31 用户批（AskUserQuestion 呈批）。
import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "@/i18n/messages";
import { ORG_INFO, orgInfoFor } from "@/features/data-entry/org-info";

/** zh-CN 原值快照（2026-09-17 单例常量逐字，回归钉）。 */
const ZH_CN_SNAPSHOT = {
  orgName: "中国建筑检测中心",
  registeredAddress: "北京市海淀区中关村大街 1 号",
  testingSiteAddress: "北京市朝阳区望京西路 8 号",
  postalCode: "100080",
  contactPhone: "010-88880000",
  email: "lab@xx-test.cn",
  qualificationCertNo: "CMA L1234",
  updatedAt: "2026-09-17T00:00:00.000Z",
};

const FIELDS = Object.keys(ZH_CN_SNAPSHOT) as Array<keyof typeof ZH_CN_SNAPSHOT>;

describe("ORG_INFO 六语化（Record<Locale, OrgInfo>）", () => {
  it("六语键齐全，每语 8 字段全非空 string", () => {
    for (const locale of LOCALES) {
      const info = ORG_INFO[locale as Locale];
      expect(info, `语种 ${locale} 缺条目`).toBeDefined();
      for (const f of FIELDS) {
        expect(typeof info![f], `${locale}.${f} 须 string`).toBe("string");
        expect((info![f] as string).length, `${locale}.${f} 须非空`).toBeGreaterThan(0);
      }
    }
  });

  it("zh-CN 值逐字等于单例时代原值（回归钉）", () => {
    expect(ORG_INFO["zh-CN"]).toEqual(ZH_CN_SNAPSHOT);
  });

  it("orgInfoFor(locale) 返回对应语种条目；en 三翻译字段 ≠ zh-CN", () => {
    expect(orgInfoFor("en")).toEqual(ORG_INFO.en);
    expect(orgInfoFor("en").orgName).not.toBe(ZH_CN_SNAPSHOT.orgName);
    expect(orgInfoFor("en").registeredAddress).not.toBe(
      ZH_CN_SNAPSHOT.registeredAddress,
    );
    expect(orgInfoFor("en").testingSiteAddress).not.toBe(
      ZH_CN_SNAPSHOT.testingSiteAddress,
    );
    expect(orgInfoFor("en").orgName).toBe("China Building Testing Center");
  });

  it("非翻译五键各语逐字相同（码表/编号/联系方式无翻译面）", () => {
    for (const locale of LOCALES) {
      const info = ORG_INFO[locale as Locale]!;
      expect(info.postalCode).toBe(ZH_CN_SNAPSHOT.postalCode);
      expect(info.contactPhone).toBe(ZH_CN_SNAPSHOT.contactPhone);
      expect(info.email).toBe(ZH_CN_SNAPSHOT.email);
      expect(info.qualificationCertNo).toBe(ZH_CN_SNAPSHOT.qualificationCertNo);
      expect(info.updatedAt).toBe(ZH_CN_SNAPSHOT.updatedAt);
    }
  });
});
