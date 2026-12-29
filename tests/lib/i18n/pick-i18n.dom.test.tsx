// pickI18n 纯函数契约钉面（refdata-i18n 批 Task 5）。
// 签名（plan Interfaces 钉死，后续全部前端任务复用）：
//   pickI18n(value, i18n, locale) -> i18n?.[locale] ?? value ?? ""
// 三条铁律：不跨语言回退（en 缺不落 ja）；zh-CN 永远走基列（nameI18n 无此键，
// 天然回落）；可空全兼容（value/i18n 任一可空）。
// 工程设施测试，不挂业务 fn ID（tests/fn.ts 纪律：工程设施不挂业务 ID）。
import { describe, expect, it } from "vitest";

import { pickI18n } from "@/i18n/pick-i18n";

describe("pickI18n 契约钉面（refdata-i18n Task 5）", () => {
  it("en 命中：返回 i18n.en", () => {
    expect(
      pickI18n("建筑材料及构配件", { en: "Construction materials", ja: "建材" }, "en"),
    ).toBe("Construction materials");
  });

  it("zh-TW 精确键命中：连字符键形状", () => {
    expect(
      pickI18n("建筑材料及构配件", { "zh-TW": "建築材料及構配件", en: "x" }, "zh-TW"),
    ).toBe("建築材料及構配件");
  });

  it("缺键回退基列：locale 键不在 i18n 中时返回 value", () => {
    expect(pickI18n("建筑材料及构配件", { en: "Construction" }, "ja")).toBe(
      "建筑材料及构配件",
    );
  });

  it("i18n null 回退基列", () => {
    expect(pickI18n("建筑材料及构配件", null, "en")).toBe("建筑材料及构配件");
  });

  it("i18n undefined 回退基列", () => {
    expect(pickI18n("建筑材料及构配件", undefined, "en")).toBe("建筑材料及构配件");
  });

  it("value null 且 i18n null 返回空串", () => {
    expect(pickI18n(null, null, "en")).toBe("");
  });

  it("value undefined 且 i18n null 返回空串", () => {
    expect(pickI18n(undefined, undefined, "en")).toBe("");
  });

  it("zh-CN 走基列：nameI18n 无 zh-CN 键，天然回落", () => {
    expect(pickI18n("建筑材料及构配件", { en: "Construction materials" }, "zh-CN")).toBe(
      "建筑材料及构配件",
    );
  });
});
