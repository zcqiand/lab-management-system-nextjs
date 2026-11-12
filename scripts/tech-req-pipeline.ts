// tech-req:import CLI（批 B Task 3）——薄 IO 包装，业务逻辑零
//（全部在 src/lib/standard-gen/tech-req-pipeline.ts 纯函数）。
// 用法：npm run tech-req:import -- <candidates.json> [--write]
// 默认 dry-run：报告打 stdout + 落 _work/tech-req-import-report.md +
// accepted 行落 _work/tech-req-import-accepted.json，不改种子；
// --write 才回写种子（2 空格缩进 + 尾换行）。文件缺失/JSON 坏/pipeline throw
// → stderr + exit(1)（fail-fast，无 env 兜底）。

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  limitKey,
  runTechReqPipeline,
  type StandardsSeedRow,
} from "../src/lib/standard-gen/tech-req-pipeline";
import type { TechReqCandidate, TechReqSeedRow } from "../src/lib/standard-gen/tech-req-gate";

function fail(message: string): never {
  console.error(`tech-req:import: ${message}`);
  process.exit(1);
}

function readJson<T>(path: string, what: string): T {
  let raw: string;
  try {
    raw = readFileSync(path, "utf-8");
  } catch {
    fail(`${what} 文件不可读: ${path}`);
  }
  try {
    return JSON.parse(raw) as T;
  } catch (e) {
    fail(`${what} JSON 坏 (${path}): ${String(e)}`);
  }
}

const args = process.argv.slice(2);
const write = args.includes("--write");
const positional = args.filter((a) => a !== "--write");
if (positional.length !== 1) {
  fail("用法: npm run tech-req:import -- <candidates.json> [--write]");
}

const repoRoot = resolve(dirname(import.meta.url.replace(/^file:\/\/\//, "")), "..");
const candidatesPath = resolve(process.cwd(), positional[0]);
const techReqSeedPath = resolve(repoRoot, "src/seeds/inspection_technical_requirements.json");
const standardsSeedPath = resolve(repoRoot, "src/seeds/inspection_standards.json");
const workDir = resolve(repoRoot, "_work");

const candidates = readJson<TechReqCandidate[]>(candidatesPath, "candidates");
const currentRows = readJson<TechReqSeedRow[]>(techReqSeedPath, "技术要求种子");
const standards = readJson<StandardsSeedRow[]>(standardsSeedPath, "标准种子");

let result: { rows: TechReqSeedRow[]; report: ReturnType<typeof runTechReqPipeline>["report"] };
try {
  result = runTechReqPipeline(candidates, currentRows, standards, new Date().toISOString());
} catch (e) {
  fail(`pipeline 契约失败: ${String(e)}`);
}

const { rows, report } = result;
const currentKeys = new Set(currentRows.map(limitKey));

const reportMd = [
  "# tech-req:import 机械门报告",
  "",
  `- 时间: ${new Date().toISOString()}`,
  `- candidates: ${candidatesPath}`,
  `- acceptedNew: ${report.acceptedNew}`,
  `- skippedExisting: ${report.skippedExisting}`,
  `- medCount(MED 过门旗标): ${report.medCount}`,
  `- retired(superseded 退役): ${report.retired}`,
  `- rejected: ${report.rejected.length}`,
  `- mode: ${write ? "WRITE（种子已回写）" : "DRY-RUN（种子未改）"}`,
  "",
  "## 拒收明细",
  "",
  "| key | reason | detail |",
  "|---|---|---|",
  ...(report.rejected.length
    ? report.rejected.map(
        (r) => `| ${r.key} | ${r.reason} | ${r.detail.replace(/\|/g, "\\|")} |`,
      )
    : ["| - | - | （无拒收） |"]),
  "",
].join("\n");

mkdirSync(workDir, { recursive: true });
writeFileSync(resolve(workDir, "tech-req-import-report.md"), reportMd, "utf-8");
writeFileSync(
  resolve(workDir, "tech-req-import-accepted.json"),
  JSON.stringify(
    rows.filter((r) => !currentKeys.has(limitKey(r))),
    null,
    2,
  ),
  "utf-8",
);

console.log(reportMd);
console.log(`mode=${write ? "WRITE" : "DRY-RUN"} acceptedNew=${report.acceptedNew} skippedExisting=${report.skippedExisting} medCount=${report.medCount} retired=${report.retired} rejected=${report.rejected.length}`);

if (write) {
  writeFileSync(techReqSeedPath, `${JSON.stringify(rows, null, 2)}\n`, "utf-8");
  console.log(`种子已回写: ${techReqSeedPath}`);
}
