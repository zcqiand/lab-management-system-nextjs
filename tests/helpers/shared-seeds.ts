// B1 Phase1（种子唯一源改造）：测试读 shared/seeds 唯一源的统一入口。
// 两个加载器：
//  - loadSharedSeedRaw(name)：snake_case 原样（比快照行集/列名语义用）
//  - loadSharedSeedCamel(name)：深度 snake→camel 键转换（替换 vendor fixtures
//    camel 数组供数用——fixtures 随 B1 Phase4 退役）
// 无副作用：同步 readFileSync；路径锚 scripts/seed-paths 的 SHARED_ROOT。
// 批M（2026-11-27）：本件与 rules 仓 tests/helpers/shared-seeds.ts 孪生并存
// （复制非搬）——**改动任一侧须双边同步**（rules 侧同款案底注释在册）。
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SHARED_ROOT } from "../../scripts/seed-paths";

export function loadSharedSeedRaw(name: string): unknown[] {
  const raw = readFileSync(resolve(SHARED_ROOT, "seeds", `${name}.json`), "utf-8");
  return JSON.parse(raw) as unknown[];
}

function toCamelKey(k: string): string {
  return k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function deepCamel(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(deepCamel);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) out[toCamelKey(k)] = deepCamel(val);
    return out;
  }
  return v;
}

export function loadSharedSeedCamel(name: string): unknown[] {
  return deepCamel(loadSharedSeedRaw(name)) as unknown[];
}
