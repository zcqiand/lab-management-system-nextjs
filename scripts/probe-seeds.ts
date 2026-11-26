// probe:seeds CLI（批 P1-B）——薄 IO 包装，比对逻辑零（全在
// src/lib/standard-gen/seed-probe.ts 纯函数）。
// 用法：npm run probe:seeds -- --table <表> [--std <标准码>]
// 种子 JSON 行 ↔ lab_dev DB 行逐字段比对；差异清单打 stdout + 报告落
// _work/probe-<table>-report.md；全等 exit 0 / 有差 exit 1（fail-fast）。
// DATABASE_URL 无默认兜底（禁 env 兜底纪律）；只读 SELECT。

import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import {
  probeTable,
  assertStdSurface,
  type Row,
} from "../src/lib/standard-gen/seed-probe";
import { CALC_SEED_PATH, IFACE_SEED_PATH, TECH_REQ_SEED_PATH } from "./seed-paths";

const TABLE_MAP = {
  inspection_technical_requirements: {
    seedPath: TECH_REQ_SEED_PATH,
    // 批 P1 终审 Critical 修正：该表无 testing_standard_code 列（真列=
    // judgment_standard_code，双侧一致）；(obj,param,std) 非唯一（条件矩阵
    // 变体行），+sort_order 成行唯一键（632/632 实测零重复）。
    keyFields: [
      "inspection_object_code",
      "inspection_parameter_code",
      "judgment_standard_code",
      "sort_order",
    ],
    stdColumn: "judgment_standard_code",
  },
  inspection_calculation_methods: {
    seedPath: CALC_SEED_PATH,
    keyFields: [
      "inspection_object_code",
      "inspection_parameter_code",
      "testing_standard_code",
    ],
    stdColumn: "testing_standard_code",
  },
  inspection_param_interfaces: {
    seedPath: IFACE_SEED_PATH,
    keyFields: ["code"],
    stdColumn: null,
  },
} as const;

type TableKey = keyof typeof TABLE_MAP;

function fail(message: string): never {
  console.error(`probe:seeds: ${message}`);
  process.exit(1);
}

function argValue(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

const tableArg = argValue("--table");
if (
  typeof tableArg !== "string" ||
  !Object.prototype.hasOwnProperty.call(TABLE_MAP, tableArg)
) {
  fail(
    `用法: npm run probe:seeds -- --table <${Object.keys(TABLE_MAP).join("|")}> [--std <标准码>]（--table 必传）`,
  );
}
const table = tableArg as TableKey;
const spec = TABLE_MAP[table];
const std = argValue("--std");
if (std !== undefined && spec.stdColumn === null) {
  fail(`${table} 无标准码列，不支持 --std`);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  fail(
    "DATABASE_URL 缺失（npm script 经 --env-file-if-exists=.env.local 供入；禁默认兜底）",
  );
}

function readSeedRows(path: string): Row[] {
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as Row[];
  } catch (e) {
    fail(`种子不可读 (${path}): ${String(e)}`);
  }
}

async function main(): Promise<void> {
  const seedRows = readSeedRows(spec.seedPath);
  const require = createRequire(resolve(process.cwd(), "package.json"));
  const pg = require("pg");
  const client = new pg.Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 8000,
  });
  try {
    await client.connect();
    const stdFilter = std !== undefined && spec.stdColumn;
    const where = stdFilter ? ` WHERE ${spec.stdColumn} = $1` : "";
    const params = stdFilter ? [std] : [];
    const res = await client.query(`SELECT * FROM ${table}${where}`, params);
    const dbRows = res.rows as Row[];
    // --std 双侧同滤：种子侧不滤则其他标准的行全误报 MISSING_IN_DB
    const seedFiltered = stdFilter
      ? seedRows.filter((r) => r[spec.stdColumn as string] === std)
      : seedRows;
    // 批R20 Task 2：双零假绿门——双侧皆零=码不在种子也不在 DB（查 spaced 变体/
    // 码号真形），静默 exit 0 曾假绿；任一侧非零=真 diff 交给 probeTable。
    assertStdSurface(seedFiltered.length, dbRows.length, std ?? "");

    const diffs = probeTable(seedFiltered, dbRows, [...spec.keyFields]);

    console.log(
      `table=${table}${std ? ` std=${std}` : ""} seedRows=${seedFiltered.length} dbRows=${dbRows.length} diffs=${diffs.length}`,
    );
    for (const d of diffs) {
      if (d.kind === "FIELD_MISMATCH") {
        console.log(
          `  ${d.kind} ${d.key} ${d.field}: seed=${JSON.stringify(d.seed)} db=${JSON.stringify(d.db)}`,
        );
      } else {
        console.log(`  ${d.kind} ${d.key}`);
      }
    }

    const reportDir = resolve(process.cwd(), "_work");
    mkdirSync(reportDir, { recursive: true });
    const reportPath = resolve(reportDir, `probe-${table}-report.md`);
    const lines = [
      `# probe:seeds 报告 — ${table}${std ? `（std=${std}）` : ""}`,
      "",
      `- 生成时间：${new Date().toISOString()}`,
      `- seedRows=${seedFiltered.length} / dbRows=${dbRows.length} / diffs=${diffs.length}`,
      "",
      ...(diffs.length
        ? [
            "| kind | key | field | seed | db |",
            "|---|---|---|---|---|",
            ...diffs.map(
              (d) =>
                `| ${d.kind} | ${d.key} | ${d.field ?? ""} | \`${JSON.stringify(d.seed)}\` | \`${JSON.stringify(d.db)}\` |`,
            ),
          ]
        : ["全等：零 diff。"]),
      "",
    ];
    writeFileSync(reportPath, lines.join("\n"), "utf-8");
    console.log(`report -> ${reportPath}`);

    process.exitCode = diffs.length ? 1 : 0;
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((e) => {
  const msg = e instanceof Error ? e.message : String(e);
  // assertStdSurface 双零假绿门 throw 原样透传——打「DB 查询失败」前缀会误导
  // 观察者去查连接（终审 minor#4）；门拦截本身就是真语义。
  if (msg.includes("双零假绿")) fail(msg);
  fail(`DB 查询失败: ${msg}`);
});
