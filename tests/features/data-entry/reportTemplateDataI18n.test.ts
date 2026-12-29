// refdata-i18n Task 9 Step 3b：报告载荷组装点 pickI18n 接线测试（nextjs 仓）。
// 镜像 react 仓 tests/features/data-entry/reportTemplateDataI18n.test.ts 正典。
// 报告预览/print 载荷在前端组装（reportTemplateData.ts），字段值（bgmc=RN 全称、
// mc=参数名）经 pickI18n 按当前 locale 取值：en 命中=译文、缺键回退基列、
// zh-CN 永走基列。零 print 仓变更（spec 裁定：print 模板固定标签保持中文）。
// locale 来源：ambient getLocale()（i18n 单源，模态框不传参——台账 Ruling）。
// 工程设施测试，不挂业务 fn ID。
import { describe, expect, beforeEach, afterEach, it } from "vitest";
import { DEFAULT_LOCALE, setLocale } from "@/i18n";
import {
  assembleReport,
  initReportTemplateData,
  resolveSourceByTag,
} from "@/features/data-entry/reportTemplateData";
import type { SampleReceipt } from "@/api/endpoints/model";

const minimalReceipt = (categoryCode: string): SampleReceipt =>
  ({
    code: "RC-001",
    categoryCode,
  }) as unknown as SampleReceipt;

beforeEach(() => {
  setLocale(DEFAULT_LOCALE);
  return initReportTemplateData({
    reportNames: [
      {
        code: "RN-105-1",
        fullName: "混凝土抗压强度检测报告",
        fullNameI18n: { en: "Concrete compressive strength test report" },
      },
      {
        code: "RN-TEST",
        fullName: "未灌译文报告",
        fullNameI18n: { ja: "未翻訳報告" },
      },
    ],
    reportNameParameterLinks: [
      { reportNameCode: "RN-TEST", inspectionParameterCode: "P-CN" },
      { reportNameCode: "RN-TEST", inspectionParameterCode: "P-JA" },
    ],
    seed: {
      parameters: [
        {
          code: "P-CN",
          name: "水泥比表面积",
          nameI18n: { en: "Cement specific surface" },
        },
        { code: "P-JA", name: "未灌译文参数", nameI18n: { ja: "未翻訳パラメータ" } },
      ],
      techReqs: [],
    },
  });
});

afterEach(() => {
  setLocale(DEFAULT_LOCALE);
});

describe("报告载荷组装点 i18n（refdata-i18n Task 9 Step 3b）", () => {
  it("zh-CN 基列直出：bgmc/mc 都落中文基列", () => {
    const specimen = assembleReport({
      receipt: minimalReceipt("RN-105-1"),
      samples: [],
      records: [],
      org: null,
    });
    expect(specimen.bgmc).toBe("混凝土抗压强度检测报告");

    const paramAxis = assembleReport({
      receipt: minimalReceipt("RN-TEST"),
      samples: [],
      records: [],
      org: null,
    });
    const mcByCode = Object.fromEntries(
      ("items" in paramAxis ? paramAxis.items : []).map((it) => [it.xh, it.mc]),
    );
    expect(Object.values(mcByCode)).toContain("水泥比表面积");
    expect(Object.values(mcByCode)).toContain("未灌译文参数");
  });

  it("setLocale(en)：en 命中字段=译文、缺 en 键回退基列（bgmc/mc/mock 兜底三路）", () => {
    setLocale("en");

    // 试件轴：bgmc=RN fullName 经 pickI18n
    const specimen = assembleReport({
      receipt: minimalReceipt("RN-105-1"),
      samples: [],
      records: [],
      org: null,
    });
    expect(specimen.bgmc).toBe("Concrete compressive strength test report");

    // 参数轴：items[].mc 经 pickI18n（en 命中=译文；缺 en 键回退基列，不落 ja）
    const paramAxis = assembleReport({
      receipt: minimalReceipt("RN-TEST"),
      samples: [],
      records: [],
      org: null,
    });
    expect("items" in paramAxis).toBe(true);
    if (!("items" in paramAxis)) throw new Error("expected parameter axis");
    const mcs = paramAxis.items.map((it) => it.mc);
    expect(mcs).toContain("Cement specific surface");
    expect(mcs).toContain("未灌译文参数");
    expect(mcs).not.toContain("未翻訳パラメータ");

    // grid manifest 的 param:<code>:mc 走 mockField 兜底（无 TestRecord 路径），
    // 同一 PARAM_NAME 取值链：en 命中=译文、缺键回退基列
    const ctx = {
      samples: [],
      receipt: minimalReceipt("RN-TEST"),
      records: [],
      org: null,
    };
    expect(resolveSourceByTag("param:P-CN:mc", ctx)).toBe("Cement specific surface");
    expect(resolveSourceByTag("param:P-JA:mc", ctx)).toBe("未灌译文参数");
  });
});
