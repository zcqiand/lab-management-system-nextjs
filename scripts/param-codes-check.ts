// codes:check CLI（批 P1-C）——薄 IO 包装，判定逻辑零（全在
// src/lib/standard-gen/param-codes.ts 纯函数）。
// 用法（二选一，都缺或都给 → 用法 + exit 1）：
//   npm run codes:check -- --codes IP-0680 IP-0681   逐码判 FREE/COLLISION/RETIRED/GAP/MALFORMED
//   npm run codes:check -- --next 5                  现役 max+1 起出 N 个 FREE 码（跳退役段）
// 现役码集 = shared/seeds/inspection_parameters.json 全行 code；
// 退役段真源 = src/data/param-code-registry.json（首版回填人批 2026-11-26）。
// exit：--codes 全 FREE → 0 否则 1；--next 出满 N → 0，不足 → stderr + 1。

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  checkParamCodes,
  collectCodeArgs,
  nextFreeParamCodes,
  type RetiredRange,
} from "../src/lib/standard-gen/param-codes";
import { PARAMS_SEED_PATH } from "./seed-paths";

function fail(message: string): never {
  console.error(`codes:check: ${message}`);
  process.exit(1);
}

function argValue(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

const codesArg = argValue("--codes");
const nextArg = argValue("--next");
if (!!codesArg === !!nextArg) {
  fail("用法: npm run codes:check -- (--codes <IP-xxxx ...> | --next <N>)（二选一必传）");
}

const params: Array<{ code?: unknown }> = JSON.parse(
  readFileSync(PARAMS_SEED_PATH, "utf-8"),
);
const existingCodes = params.map((r) => String(r.code));

const registryPath = resolve(
  dirname(import.meta.url.replace(/^file:\/\/\//, "")),
  "..",
  "src",
  "data",
  "param-code-registry.json",
);
const registry = JSON.parse(readFileSync(registryPath, "utf-8")) as {
  retired: RetiredRange[];
};

if (codesArg !== undefined) {
  // 形状坏令牌不预滤——透传给 checkParamCodes 判 MALFORMED（exit 1）。
  // CLI 曾正则预滤使 MALFORMED 不可达、潦草候选静默绿（批 P1 终审 Important 3）。
  const codes = collectCodeArgs(process.argv);
  if (codes.length === 0) fail("--codes 后未取到任何码");
  const verdicts = checkParamCodes(codes, existingCodes, registry.retired);
  for (const v of verdicts) console.log(`${v.code} ${v.verdict}`);
  process.exitCode = verdicts.every((v) => v.verdict === "FREE") ? 0 : 1;
} else {
  const count = Number(nextArg);
  if (!Number.isInteger(count) || count <= 0) {
    fail(`--next 须为正整数，实得 ${String(nextArg)}`);
  }
  try {
    const free = nextFreeParamCodes(count, existingCodes, registry.retired);
    console.log(free.join(" "));
    process.exitCode = 0;
  } catch (e) {
    fail(String(e));
  }
}
