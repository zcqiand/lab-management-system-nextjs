// B1 Phase4 Task 13 守门：旧数据面 import 全零——
//   ① src/** + tests/** 禁 generated JSON / @/seeds/ / vendor fixtures 包 /
//      fixtures-runtime 的 import（数据链走 shared 契约 SDK + PG；种子唯一源=
//      shared/seeds，tests 直读 helpers/shared-seeds）
//   ② src/lib/fixtures-runtime.ts 文件不得存在（Task 13 删除的死文件）
// 匹配面=import 语句（from "<specifier>"），不拦注释里的历史名字——注释只
// 记录退役史，不构成数据依赖。
// 历史：9b 只扫 src/（Task 12 ledger Ruling——tests/ 的旧面引用按 plan 各自
// 任务退役）；Task 13 验收扩回 src+tests 全零。
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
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

const ROOT = join(__dirname, "..", "..");
// import 语句面：from "<specifier>" 内含旧数据面路径即命中（不拦注释）。
const BANNED_IMPORT =
  /from\s+["'][^"']*(data\/generated|@\/seeds|src\/seeds|management-system-msw\/fixtures|fixtures-runtime)[^"']*["']/;

describe("旧数据面 import 全零（B1 Task 13 守门）", () => {
  for (const scope of ["src", "tests"]) {
    it(`${scope} 无旧数据面 import`, () => {
      const offenders: string[] = [];
      for (const f of walk(join(ROOT, scope))) {
        if (f === __filename) continue; // 本文件的模式串不参与自命中
        const text = readFileSync(f, "utf8");
        if (BANNED_IMPORT.test(text)) offenders.push(f);
      }
      expect(offenders, `仍有旧数据面 import：\n${offenders.join("\n")}`).toEqual([]);
    });
  }

  it("fixtures-runtime.ts 死文件已删", () => {
    expect(existsSync(join(ROOT, "src", "lib", "fixtures-runtime.ts"))).toBe(false);
  });
});
