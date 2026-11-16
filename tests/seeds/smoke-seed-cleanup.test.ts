// SP-SMK-001（专项 smoke 域）清除护栏——smoke 测试遗留行不得回流主数据种子。
// 用户 2026-11-16 指令：检测专项页不应出现 smoke 行。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const sharedSeeds = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../lab-management-system-shared/seeds",
);

describe("smoke 种子清除护栏", () => {
  it("inspection_specialties 零 SP-SMK-001（专项 smoke 域）", () => {
    const rows = JSON.parse(
      readFileSync(join(sharedSeeds, "inspection_specialties.json"), "utf-8"),
    ) as Array<{ code: string }>;
    expect(rows.some((r) => r.code.startsWith("SP-SMK"))).toBe(false);
  });
});
