#!/usr/bin/env node
// corpus:dump CLI（批 P1-D）——语料盘点产线化：按标准码 dump Weaviate 语料块，
// 产 block_type 分布统计 + 全块文本清单。形状照 _work/dump-r15-corpus.py 实况
// （GraphQL + where standard_no Like "*<std>*"，免 weaviate 模块）——每域手写
// dump 脚本的产线替代；dump 输出（过程件）落 _work/。
// 用法：npm run corpus:dump -- --std <标准码子串> [--out <路径>]
//   npm script 经 --env-file-if-exists=.env.local 供 env；三键缺失 fail-fast
//   （禁 env 兜底）；graphql errors / 0 块 → stderr + exit 1（禁静默空转）。
// 纯函数 blockTypeStats / renderDump 导出供测试（tests/seeds/corpus-dump-render.test.ts）。

import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const FIELDS =
  "text context standard_no std_id block_type clause_id chapter page cites source_pdf corpus";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

export function blockTypeStats(blocks) {
  const counts = {};
  for (const b of blocks) {
    const bt = String(b.block_type ?? "?");
    counts[bt] = (counts[bt] ?? 0) + 1;
  }
  return Object.entries(counts).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
}

export function renderDump(blocks) {
  const groups = new Map();
  for (const o of blocks) {
    const label = o.standard_no || "?";
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(o);
  }
  let out = "";
  for (const label of [...groups.keys()].sort()) {
    const group = groups.get(label);
    out += `===== ${label} ===== (${group.length} clauses)\n`;
    const sorted = [...group].sort(
      (a, b) =>
        String(a.chapter ?? "").localeCompare(String(b.chapter ?? "")) ||
        String(a.clause_id ?? "").localeCompare(String(b.clause_id ?? "")),
    );
    for (const o of sorted) {
      out += `[ch=${o.chapter}|id=${o.clause_id}|pg=${o.page}|bt=${o.block_type}]\n${String(
        o.text ?? "",
      ).replace(/\r/g, "")}\n\n`;
    }
  }
  return out;
}

function fail(message) {
  console.error(`corpus:dump: ${message}`);
  process.exit(1);
}

function argValue(name) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const std = argValue("--std");
  if (typeof std !== "string" || std.trim() === "") {
    fail("用法: npm run corpus:dump -- --std <标准码子串> [--out <路径>]（--std 必传）");
  }
  const URL = process.env.WEAVIATE_URL;
  const KEY = process.env.WEAVIATE_API_KEY;
  const COLL = process.env.WEAVIATE_COLLECTION;
  if (!URL || !KEY || !COLL) {
    fail("WEAVIATE_URL/WEAVIATE_API_KEY/WEAVIATE_COLLECTION required（--env-file-if-exists=.env.local 供入；禁默认兜底）");
  }
  const outArg = argValue("--out");
  const OUT = outArg
    ? resolve(process.cwd(), outArg)
    : resolve(ROOT, "_work", `corpus-${std}-dump.txt`);

  const query = `{ Get { ${COLL} (where: {path:["standard_no"] operator:Like valueText:"*${std}*"} limit: 2000) { ${FIELDS} } } }`;
  const res = await fetch(URL.replace(/\/$/, "") + "/v1/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + KEY,
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) {
    fail(`graphql http ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const json = await res.json();
  if (json.errors) {
    fail(`graphql error: ${JSON.stringify(json.errors).slice(0, 300)}`);
  }
  const got = json?.data?.Get?.[COLL] ?? [];
  if (got.length === 0) {
    fail(`0 clauses for std=${std}（禁静默产出空报告）`);
  }

  const variants = {};
  for (const o of got) {
    const k = o.standard_no || "?";
    variants[k] = (variants[k] ?? 0) + 1;
  }
  console.log("standard_no variants:", variants);
  console.log("block_type 分布:", blockTypeStats(got));

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, renderDump(got), "utf-8");
  console.log(`dumped: ${got.length} -> ${OUT}`);
}

// 仅 CLI 直跑时执行 main——测试 import 本模块时不触 env/网络（vitest 内
// process.exit 会炸 unhandled rejection，task-4 首跑实锤）。
const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) main().catch((e) => fail(String(e)));
