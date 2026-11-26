// changelog:draft CLI（批 P2-F）——薄 IO 壳，渲染逻辑零（全在
// src/lib/standard-gen/changelog-draft.ts 纯函数）。用法：
// npm run changelog:draft -- --batch <批次名>
// 读 _work/*-import-summary.json（四 import CLI 的机读 summary）→ 聚合草稿
// 写 _work/changelog-draft.md + stdout 全文。CHANGELOG.md 是正式件——本 CLI
// 零触碰，人誊抄。--batch 必传缺则 fail；零 summary 命中 fail（禁静默空转）；
// 坏文件报文件名 fail（禁猜 0 兜底）。

import { readdirSync, readFileSync, renameSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  renderChangelogDraft,
  summaryArchiveRenames,
} from "../src/lib/standard-gen/changelog-draft";
import type { ImportSummary, ImportTool } from "../src/lib/standard-gen/import-summary";

function fail(message: string): never {
  console.error(`changelog:draft: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const batchIdx = args.indexOf("--batch");
const batchArg = batchIdx >= 0 ? args[batchIdx + 1] : undefined;
if (typeof batchArg !== "string" || batchArg.trim() === "") {
  fail("用法: npm run changelog:draft -- --batch <批次名>（--batch 必传）");
}
const batch = batchArg ?? "";

const repoRoot = resolve(dirname(import.meta.url.replace(/^file:\/\/\//, "")), "..");
const workDir = resolve(repoRoot, "_work");

const SUMMARY_FIELDS = [
  "acceptedNew",
  "skippedExisting",
  "medCount",
  "rejectedCount",
  "retiredCount",
  "supersededCodes",
] as const;
const TOOLS: ImportTool[] = [
  "tech-req",
  "calc-method",
  "interface-config",
  "specimen-config",
];

let names: string[];
try {
  names = readdirSync(workDir).filter((n) => n.endsWith("-import-summary.json"));
} catch {
  fail(`_work/ 不可读: ${workDir}`);
}
if (names.length === 0) {
  fail(
    `_work/ 零 *-import-summary.json——先跑四 import CLI 任一 dry-run 产 summary，报阻不产空草稿`,
  );
}

const summaries: ImportSummary[] = [];
for (const name of names) {
  const path = resolve(workDir, name);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf-8")) as unknown;
  } catch (e) {
    fail(`summary JSON 坏 (${name}): ${String(e)}`);
  }
  const o = parsed as Record<string, unknown>;
  if (
    parsed === null ||
    typeof parsed !== "object" ||
    !TOOLS.includes(o.tool as ImportTool)
  ) {
    fail(`summary 缺合法 tool 字段 (${name}): ${JSON.stringify(o.tool)}`);
  }
  for (const f of SUMMARY_FIELDS) {
    if (!(f in o)) fail(`summary 缺字段 ${f} (${name})`);
  }
  for (const f of [
    "acceptedNew",
    "skippedExisting",
    "medCount",
    "rejectedCount",
    "retiredCount",
  ]) {
    if (typeof o[f] !== "number") fail(`summary 字段 ${f} 非数值 (${name})`);
  }
  if (!Array.isArray(o.supersededCodes)) {
    fail(`summary 字段 supersededCodes 非数组 (${name})`);
  }
  summaries.push(parsed as ImportSummary);
}

const draft = renderChangelogDraft(batch, summaries);
mkdirSync(workDir, { recursive: true });
const outPath = resolve(workDir, "changelog-draft.md");
writeFileSync(outPath, draft, "utf-8");
// 终审 I-2（consume-once）：消费过的 summary 改名退出命中面——下一批聚合
// 不会再吃到本批残留；重跑本批 = 重跑 import dry-run 再生 summary（零成本）。
const archives = summaryArchiveRenames(names, batch);
for (const { from, to } of archives) {
  renameSync(resolve(workDir, from), resolve(workDir, to));
}
console.log(draft);
console.log(`草稿已落: ${outPath}（来源 ${names.length} 件：${names.join(", ")}）`);
console.log(`summary 已归档（consume-once）: ${archives.map((a) => a.to).join(", ")}`);
console.log("CHANGELOG.md 未触碰——正式条目请人誊抄。");
