// interface-config:import CLI（批C Task 8）——薄 IO 包装，业务逻辑零
//（全部在 src/lib/standard-gen/interface-config-gate.ts 纯函数）。
// 用法：npm run interface-config:import -- <candidates.json> [--write]
// 默认 dry-run：报告打 stdout + 落 _work/interface-config-import-report.md
//（含逐键差异表——同键已存在行与生成 config 的全量对照，人裁输入），不改种子；
// --write 才回写 src/seeds/inspection_param_interfaces.json（2 空格缩进 + 尾换行）。
// 文件缺失/JSON 坏/pipeline throw → stderr + exit(1)（fail-fast，无 env 兜底）。

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  runInterfaceConfigPipeline,
  type InterfaceDiffEntry,
  type InterfaceSeedRow,
} from "../src/lib/standard-gen/interface-config-gate";
import type { InterfaceCandidate, InterfaceGateOptions } from "../src/lib/standard-gen/interface-config-gate";
import { dictionaryFormulaKeys, loadSemanticDictionary } from "../src/lib/standard-gen/semantic-dictionary";

function fail(message: string): never {
  console.error(`interface-config:import: ${message}`);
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
  fail("用法: npm run interface-config:import -- <candidates.json> [--write]");
}

const repoRoot = resolve(dirname(import.meta.url.replace(/^file:\/\/\//, "")), "..");
const candidatesPath = resolve(process.cwd(), positional[0] ?? "");
const seedPath = resolve(repoRoot, "src/seeds/inspection_param_interfaces.json");
const workDir = resolve(repoRoot, "_work");

const candidates = readJson<InterfaceCandidate[]>(candidatesPath, "candidates");
const currentRows = readJson<InterfaceSeedRow[]>(seedPath, "参数界面种子");

const opts: InterfaceGateOptions = {
  allowedFormulaKeys: dictionaryFormulaKeys(loadSemanticDictionary(), "rebar"),
};

let result: ReturnType<typeof runInterfaceConfigPipeline>;
try {
  result = runInterfaceConfigPipeline(candidates, currentRows, opts, new Date().toISOString());
} catch (e) {
  fail(`pipeline 契约失败: ${String(e)}`);
}

const { rows, report } = result;

/** 差异表节：逐 code 一张 path | generated | curated 表（entries 全空 → 一行「无差异」） */
function diffSection(diffs: { code: string; entries: InterfaceDiffEntry[] }[]): string[] {
  if (diffs.length === 0) return ["## 逐键差异表", "", "（无同键已存在行，无对照）", ""];
  const lines: string[] = ["## 逐键差异表", ""];
  for (const d of diffs) {
    lines.push(`### ${d.code}`, "");
    if (d.entries.length === 0) {
      lines.push("| path | generated | curated |", "|---|---|---|", "| - | - | （无差异） |", "");
      continue;
    }
    lines.push(
      "| path | generated | curated |",
      "|---|---|---|",
      ...d.entries.map(
        (e) =>
          `| ${e.path} | ${JSON.stringify(e.generated).replace(/\|/g, "\\|")} | ${JSON.stringify(e.curated).replace(/\|/g, "\\|")} |`,
      ),
      "",
    );
  }
  return lines;
}

const reportMd = [
  "# interface-config:import 机械门报告",
  "",
  `- 时间: ${new Date().toISOString()}`,
  `- candidates: ${candidatesPath}`,
  `- allowedKeys: ${opts.allowedFormulaKeys?.join(", ") ?? "（无）"}`,
  `- acceptedNew: ${report.acceptedNew}`,
  `- skippedExisting: ${report.skippedExisting}`,
  `- medCount(MED 过门旗标): ${report.medCount}`,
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
  ...diffSection(report.diffs),
].join("\n");

mkdirSync(workDir, { recursive: true });
writeFileSync(resolve(workDir, "interface-config-import-report.md"), reportMd, "utf-8");

console.log(reportMd);
console.log(
  `mode=${write ? "WRITE" : "DRY-RUN"} acceptedNew=${report.acceptedNew} skippedExisting=${report.skippedExisting} medCount=${report.medCount} rejected=${report.rejected.length}`,
);

if (write) {
  writeFileSync(seedPath, `${JSON.stringify(rows, null, 2)}\n`, "utf-8");
  console.log(`种子已回写: ${seedPath}`);
}
