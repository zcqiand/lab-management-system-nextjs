// 复验方式种子不变式（2026-11-12 用户报障「YP-2026-F0017-01 数据又变成复验」）。
// 根因：11-11 裁定只改了种子 JSON 双侧（src/seeds + shared byte-copy），漏了
// fixtures 生成器 flow-matrix.ts（n===17 硬编码 double）——seed:db 吃 fixtures，
// 每次重灌把 RECEIPT-FM-0017 翻回 double。本测试把生成器面也钉住，防三度复发。
import { describe, expect, it } from "vitest";
import { sampleReceipts } from "@lab/management-system-msw/fixtures";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";

const seedReceipts = loadSharedSeedRaw("sample_receipts");

describe("复验方式种子不变式（FM-0017 非复验，2026-11-11 人裁）", () => {
  it("fixtures 生成器：RECEIPT-FM-0017 retestMode=none（seed:db 数据源面，防翻回）", () => {
    const row = sampleReceipts.find((r) => r.id === "RECEIPT-FM-0017");
    expect(row).toBeDefined();
    expect(row!.retestMode).toBe("none");
  });

  it("fixtures 生成器：RECEIPT-FM-0008 retestMode=double（2026-11-10 双倍复验演示单，保留）", () => {
    const row = sampleReceipts.find((r) => r.id === "RECEIPT-FM-0008");
    expect(row).toBeDefined();
    expect(row!.retestMode).toBe("double");
  });

  it("静态种子：FM-0017 行 retest_mode=none（JSON 面，11-11 已改）", () => {
    const row = (seedReceipts as { id: string; retest_mode?: string }[]).find(
      (r) => r.id === "RECEIPT-FM-0017",
    );
    expect(row).toBeDefined();
    expect(row!.retest_mode).toBe("none");
  });
});
