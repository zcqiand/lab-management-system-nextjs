// dictVerdict —— ②UI 字典闭集枚举映射（refdata-i18n Task 12）。
// 闭集：合格/符合→verdict.pass；不合格/不符合→verdict.fail；
// 未知值（含 —/空串/自由文本）原样返回不抛错（spec ② 已知边界）。
import { describe, expect, it } from "vitest";
import { dictVerdict } from "@/i18n/dict-verdict";

describe("dictVerdict 枚举映射", () => {
  it("合格/符合 → verdict.pass 各语言", () => {
    expect(dictVerdict("合格", "zh-CN")).toBe("合格");
    expect(dictVerdict("合格", "en")).toBe("Pass");
    expect(dictVerdict("符合", "en")).toBe("Pass");
    expect(dictVerdict("合格", "zh-TW")).toBe("合格");
    expect(dictVerdict("合格", "ja")).toBe("合格");
    expect(dictVerdict("合格", "de")).toBe("Bestanden");
    expect(dictVerdict("合格", "es")).toBe("Conforme");
  });

  it("不合格/不符合 → verdict.fail 各语言", () => {
    expect(dictVerdict("不合格", "zh-CN")).toBe("不合格");
    expect(dictVerdict("不合格", "en")).toBe("Fail");
    expect(dictVerdict("不符合", "en")).toBe("Fail");
    expect(dictVerdict("不合格", "de")).toBe("Nicht bestanden");
    expect(dictVerdict("不合格", "es")).toBe("No conforme");
  });

  it("未知值回退原文不抛错（—/空串/自由文本/未知 locale）", () => {
    expect(dictVerdict("—", "en")).toBe("—");
    expect(dictVerdict("", "en")).toBe("");
    expect(dictVerdict("自由文本备注", "en")).toBe("自由文本备注");
    expect(dictVerdict("合格", "xx-YY")).toBe("合格");
  });
});
