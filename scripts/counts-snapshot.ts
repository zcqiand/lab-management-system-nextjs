// counts:snapshot CLI（批 P1-A）——薄 IO 包装，计数逻辑零（全在
// src/lib/standard-gen/seed-counts.ts 纯函数）。
// 用法：npm run counts:snapshot
// 读 shared/seeds 五种子 → buildSeedCounts → 写 tests/seeds/seed-counts.snapshot.json
// （indent 2 + 尾换行，无时间戳——重复运行字节不变，幂等）。护栏全局计数钉改读
// 快照；种子变了不重跑本命令 → 自洽测试红（陈旧检测是特性）。

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { buildSeedCounts, type Row } from "../src/lib/standard-gen/seed-counts";
import {
  CALC_SEED_PATH,
  OBJECT_PARAMS_SEED_PATH,
  PARAMS_SEED_PATH,
  STANDARD_PARAMS_SEED_PATH,
  TECH_REQ_SEED_PATH,
} from "./seed-paths";

function readRows(path: string, what: string): Row[] {
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as Row[];
  } catch (e) {
    console.error(`counts:snapshot: ${what} 不可读 (${path}): ${String(e)}`);
    process.exit(1);
  }
}

const counts = buildSeedCounts({
  parameters: readRows(PARAMS_SEED_PATH, "parameters"),
  objectParameters: readRows(OBJECT_PARAMS_SEED_PATH, "object_parameters"),
  standardParameters: readRows(STANDARD_PARAMS_SEED_PATH, "standard_parameters"),
  technicalRequirements: readRows(TECH_REQ_SEED_PATH, "technical_requirements"),
  calculationMethods: readRows(CALC_SEED_PATH, "calculation_methods"),
});

const OUT = resolve(
  dirname(import.meta.url.replace(/^file:\/\/\//, "")),
  "..",
  "tests",
  "seeds",
  "seed-counts.snapshot.json",
);
writeFileSync(OUT, JSON.stringify(counts, null, 2) + "\n", "utf-8");
console.log(
  `parameters=${counts.parameters.total} object_parameters=${counts.object_parameters.total} standard_parameters=${counts.standard_parameters.total} technical_requirements=${counts.technical_requirements.total} calculation_methods=${counts.calculation_methods.total}`,
);
console.log(`snapshot -> ${OUT}`);
