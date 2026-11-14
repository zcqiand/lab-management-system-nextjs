// 复验方式种子不变式（2026-11-12 用户报障「YP-2026-F0017-01 数据又变成复验」）。
// 历史根因：11-11 裁定只改了种子 JSON 双侧（src/seeds + shared byte-copy），漏了
// fixtures 生成器 flow-matrix.ts（n===17 硬编码 double）——旧 seed:db 吃 fixtures，
// 每次重灌把 RECEIPT-FM-0017 翻回 double。
// B1 Phase3 Task 12 Ruling：fixtures 生成器面随种子唯一源改造退役（灌库源=
// shared/seeds 直读，生成器不再是数据源，Phase4 整体删除）——原「钉生成器面」
// 的两条 it 失去守护对象，随之撤除；不变式收敛到 static JSON 单面。
import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../helpers/shared-seeds";

const seedReceipts = loadSharedSeedRaw("sample_receipts");

describe("复验方式种子不变式（FM-0017 非复验，2026-11-11 人裁）", () => {
  it("静态种子：FM-0017 行 retest_mode=none（JSON 面，11-11 已改）", () => {
    const row = (seedReceipts as { id: string; retest_mode?: string }[]).find(
      (r) => r.id === "RECEIPT-FM-0017",
    );
    expect(row).toBeDefined();
    expect(row!.retest_mode).toBe("none");
  });
});
