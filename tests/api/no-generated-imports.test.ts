// B1 Phase3 9b 守门：src/** 禁止 import @/data/generated——
// 前端数据链一律走 shared 契约生成物 SDK（src/api/endpoints）。
// 范围裁定（ledger Ruling）：9b 只扫 src/——tests/ 侧 helpers/seed.ts（Task 10）
// 与 tests/lib/standard-gen（Phase4 删除批）的 generated 引用按 plan 各自任务退役，
// Task 13 验收时扩回 tests/ 全零。
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe("no @/data/generated imports（B1 9b 守门）", () => {
  it("src 无任何 @/data/generated 引用", () => {
    const offenders: string[] = [];
    for (const f of walk(join(__dirname, "..", "..", "src"))) {
      const text = readFileSync(f, "utf8");
      if (text.includes("@/data/generated") || text.includes("data/generated/")) {
        offenders.push(f);
      }
    }
    expect(offenders, `仍有 generated 引用：\n${offenders.join("\n")}`).toEqual([]);
  });
});
