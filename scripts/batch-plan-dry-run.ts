// plan:dry-run CLI（批 P2 Task 3）——薄 IO 壳：读 manifest → validate →
// 打渲染文。**零 child_process**——dry-run 只打印不执行，执行面属 Phase 3
// runner 另批。--plan 必传（禁默认兜底）；JSON 坏报文件名；校验错误逐条
// stderr exit 1（一次看全）。

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  renderDryRun,
  validateBatchPlan,
} from "../src/lib/standard-gen/batch-plan";

function fail(message: string): never {
  console.error(`plan:dry-run: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const planIdx = args.indexOf("--plan");
const planArg = planIdx >= 0 ? args[planIdx + 1] : undefined;
if (typeof planArg !== "string" || planArg.trim() === "") {
  fail("用法: npm run plan:dry-run -- --plan <manifest路径>（--plan 必传）");
}

const planPath = resolve(process.cwd(), planArg ?? "");
let raw: string;
try {
  raw = readFileSync(planPath, "utf-8");
} catch {
  fail(`manifest 不可读: ${planPath}`);
}
let parsed: unknown;
try {
  parsed = JSON.parse(raw) as unknown;
} catch (e) {
  fail(`manifest JSON 坏 (${planPath}): ${String(e)}`);
}

const errs = validateBatchPlan(parsed);
if (errs.length > 0) {
  for (const e of errs) console.error(e);
  process.exit(1);
}

console.log(renderDryRun(parsed as Parameters<typeof renderDryRun>[0]));
console.log(`manifest 校验通过（dry-run 未执行任何命令）: ${planPath}`);
