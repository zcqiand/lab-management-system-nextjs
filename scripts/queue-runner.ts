#!/usr/bin/env node
// queue:run CLI（批R20 Task 5）——标准入库批量 queue runner（账 7 Phase 3 E）。
// 纯逻辑全在 src/lib/standard-gen/queue-runner.ts（validateQueue/decideItem/
// buildSpawnPlan/isFresh）；本壳只留 fs/spawn/报告粘合，逻辑最小化。
//
// 用法：npm run queue:run -- --queue <queue.json> [--only <std>]
//   npm script 经 tsx --env-file-if-exists=.env.local 供 env。
//
// exit 语义（对齐 CLAUDE.md 门惯例）：0=全过；1=runner 自身故障（queue 坏/
// 文件缺/summary 陈旧或缺字段）；2=停点（含 batch tail seed:check 红）。
// 三停点人裁衔接：停点清单落报告 _work/queue-runner-<batch>-report.md，
// 人看报告分流（公式翻向①/真实换版②/旗标面③）。
// seed:db --reset（破坏性）不进自动面——tail 红只报阻，重浇人裁。

import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  validateQueue,
  decideItem,
  buildSpawnPlan,
  isFresh,
  toShellArg,
  type ImportQueue,
  type QueueItem,
  type SpawnPlanStep,
} from "../src/lib/standard-gen/queue-runner";
import type { ImportSummary, ImportTool } from "../src/lib/standard-gen/import-summary";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const WORK = resolve(ROOT, "_work");

function fail(message: string): never {
  console.error(`queue:run: ${message}`);
  process.exit(1);
}

function argValue(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

/** summary 文件显式校形（缺字段/类型不符 fail 不猜 0——禁兜底纪律同源）。 */
function readSummary(tool: ImportTool, path: string): ImportSummary {
  if (!existsSync(path)) {
    fail(`summary 缺失 tool=${tool} path=${path}`);
  }
  const raw = JSON.parse(readFileSync(path, "utf-8")) as Record<string, unknown>;
  const need = (k: string): unknown => {
    if (!(k in raw)) fail(`summary 缺字段 ${k}（tool=${tool}）`);
    return raw[k];
  };
  const num = (k: string): number => {
    const v = need(k);
    if (typeof v !== "number" || !Number.isFinite(v)) {
      fail(`summary 字段 ${k} 非数值（tool=${tool}）`);
    }
    return v;
  };
  const arr = (k: string): string[] => {
    const v = need(k);
    if (!Array.isArray(v)) fail(`summary 字段 ${k} 非数组（tool=${tool}）`);
    return v.map(String);
  };
  const t = need("tool");
  if (t !== tool) fail(`summary tool 不符：期望 ${tool} 实得 ${String(t)}`);
  return {
    tool,
    acceptedNew: num("acceptedNew"),
    skippedExisting: num("skippedExisting"),
    medCount: num("medCount"),
    rejectedCount: num("rejectedCount"),
    retiredCount: num("retiredCount"),
    supersededCodes: arr("supersededCodes"),
  };
}

function mtimeOf(path: string): number {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return 0;
  }
}

/** spawn 自身失败(npm 不在 PATH/ENOENT)与 CLI nonzero exit 是两回事:
 *  前者=runner 故障 exit 1(终审 minor#2,原 ?? -1 会被误写成「CLI 拒收」停点)。 */
function runSpawn(
  args: string[],
  opts: { stdio: "inherit" | "pipe" },
): {
  ok: boolean;
  status: number;
  stdout: string;
} {
  const res = spawnSync("npm", args.map(toShellArg), {
    shell: true,
    cwd: ROOT,
    stdio: opts.stdio,
    ...(opts.stdio === "pipe" ? { encoding: "utf-8" } : {}),
  });
  if (res.error || res.status === null) {
    fail(
      `spawn 失败(npm 不可达?): ${String(res.error ?? "status null")} args=${args.join(" ")}`,
    );
  }
  return { ok: res.status === 0, status: res.status, stdout: res.stdout ?? "" };
}

function runStep(step: SpawnPlanStep): number {
  return runSpawn(step.npmArgs, { stdio: "inherit" }).status;
}

function runProbe(table: string, std: string): number {
  return runSpawn(["run", "probe:seeds", "--", "--table", table, "--std", std], {
    stdio: "inherit",
  }).status;
}

function main() {
  const queueArg = argValue("--queue");
  if (typeof queueArg !== "string" || queueArg.trim() === "") {
    fail(
      "用法: npm run queue:run -- --queue <queue.json> [--only <std>]（--queue 必传）",
    );
  }
  const only = argValue("--only");
  const queuePath = resolve(process.cwd(), queueArg);
  if (!existsSync(queuePath)) {
    fail(`queue 文件不存在: ${queuePath}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(queuePath, "utf-8"));
  } catch (e) {
    fail(`queue JSON 解析失败: ${String(e)}`);
  }
  const errs = validateQueue(raw);
  if (errs.length > 0) {
    for (const e of errs) console.error(e);
    fail(`queue 校验 ${errs.length} 错`);
  }
  const queue = raw as ImportQueue;
  const items = only ? queue.items.filter((i) => i.std === only) : queue.items;
  if (items.length === 0) {
    fail(`--only ${only} 过滤后零 item`);
  }

  // 文件存在性预检（candidates/regression 锚），缺 exit 1——跑一半才炸不如 upfront。
  for (const item of items) {
    for (const c of item.candidates) {
      for (const p of [c.candidatesPath, c.regressionPath]) {
        if (p !== undefined && !existsSync(resolve(ROOT, p))) {
          fail(`文件预检缺失: ${p}（item std=${item.std} tool=${c.tool}）`);
        }
      }
    }
  }

  type ItemRow = {
    std: string;
    tool: string;
    dryRun: string;
    decision: string;
    writeAndProbe: string;
  };
  const rows: ItemRow[] = [];
  const stops: string[] = [];

  for (const item of items) {
    for (const c of item.candidates) {
      const row: ItemRow = {
        std: item.std,
        tool: c.tool,
        dryRun: "",
        decision: "",
        writeAndProbe: "",
      };
      const steps = buildSpawnPlan(item).filter(
        (s) => s.summaryPath === `${c.tool}-import-summary.json`,
      );
      const dry = steps.find((s) => s.phase === "dry-run");
      const write = steps.find((s) => s.phase === "write");
      if (!dry || !write) {
        fail(`spawn 计划缺步（tool=${c.tool}）——buildSpawnPlan 契约破坏`);
      }
      const summaryPath = resolve(WORK, dry.summaryPath);
      const beforeDry = mtimeOf(summaryPath);
      const dryCode = runStep(dry);
      if (dryCode !== 0) {
        const reason = `CLI 拒收（${c.tool} dry-run exit ${dryCode}）——公式翻向人裁①/修抽取端`;
        row.dryRun = `exit ${dryCode}`;
        row.decision = "STOP";
        row.writeAndProbe = "skipped";
        stops.push(`${item.std} [${c.tool}]: ${reason}`);
        rows.push(row);
        continue; // 一 item 停不拖全局
      }
      if (!isFresh(beforeDry, mtimeOf(summaryPath))) {
        fail(`dry-run 后 summary 未更新（tool=${c.tool} mtime 未变）——疑读陈旧产物`);
      }
      const summary = readSummary(c.tool as ImportTool, summaryPath);
      const decision = decideItem([summary]);
      row.dryRun = `exit 0, acc=${summary.acceptedNew} skip=${summary.skippedExisting}`;
      if (decision.proceed) {
        const beforeWrite = mtimeOf(summaryPath);
        const writeCode = runStep(write);
        if (writeCode !== 0) {
          const reason = `CLI 拒收（${c.tool} write exit ${writeCode}）`;
          row.decision = "STOP";
          row.writeAndProbe = `write exit ${writeCode}`;
          stops.push(`${item.std} [${c.tool}]: ${reason}`);
          rows.push(row);
          continue;
        }
        const after = readSummary(c.tool as ImportTool, summaryPath);
        if (!isFresh(beforeWrite, mtimeOf(summaryPath))) {
          fail(`write 后 summary 未更新（tool=${c.tool}）——疑读陈旧产物`);
        }
        row.decision = "PROCEED";
        if (write.probeTable) {
          const probeCode = runProbe(write.probeTable, item.std);
          row.writeAndProbe =
            probeCode === 0
              ? `write acc=${after.acceptedNew} skip=${after.skippedExisting}; probe OK`
              : `write acc=${after.acceptedNew} skip=${after.skippedExisting}; probe exit ${probeCode}`;
          if (probeCode !== 0) {
            stops.push(
              `${item.std} [${c.tool}]: probe:seeds exit ${probeCode}（DB 面与种子面 diff）`,
            );
          }
        } else {
          row.writeAndProbe = `write acc=${after.acceptedNew} skip=${after.skippedExisting}（无探针面）`;
        }
      } else {
        row.decision = "STOP";
        row.writeAndProbe = "skipped";
        for (const r of decision.stopReasons) {
          stops.push(`${item.std} [${c.tool}]: ${r}`);
        }
      }
      rows.push(row);
    }
  }

  // batch tail：seed:check 只读；红=重浇（seed:db --reset 破坏性）人裁。
  // 红时 stdout（26 表漂移明细）接进报告——免人手动重跑一轮（终审 minor#3）。
  const tailRes = runSpawn(["run", "seed:check"], { stdio: "pipe" });
  const tailOk = tailRes.ok;
  const tailDetail = tailOk
    ? ""
    : (tailRes.stdout || "").trim().split("\n").slice(-40).join("\n");
  if (!tailOk) {
    stops.push("batch tail: seed:check 红——重浇（seed:db --reset 破坏性）人裁");
  }

  const lines = [
    `# queue-runner 报告 — ${queue.batch}`,
    "",
    `queue=${queuePath}`,
    `items=${items.length}${only ? `（--only ${only}）` : ""}`,
    "",
    "| std | tool | dry-run | 决定 | write+探针 |",
    "|---|---|---|---|---|",
    ...rows.map(
      (r) =>
        `| ${r.std} | ${r.tool} | ${r.dryRun} | ${r.decision} | ${r.writeAndProbe} |`,
    ),
    "",
    "## 停点清单（人裁分流：①公式翻向 ②真实换版 ③旗标面）",
    stops.length === 0 ? "（无——全过）" : stops.map((s) => `- ${s}`).join("\n"),
    "",
    `## batch tail`,
    tailOk
      ? "seed:check 绿"
      : `seed:check 红——见停点清单；stdout 尾部：\n\`\`\`\n${tailDetail}\n\`\`\``,
    "",
  ].join("\n");
  mkdirSync(WORK, { recursive: true });
  const reportPath = resolve(WORK, `queue-runner-${queue.batch}-report.md`);
  writeFileSync(reportPath, lines, "utf-8");
  console.log(`report: ${reportPath}`);
  console.log(`stops=${stops.length} tail=${tailOk ? "green" : "red"}`);

  if (stops.length > 0) process.exit(2);
  process.exit(0);
}

// 仅 CLI 直跑时执行 main（vitest import 不触网/spawn——task-4 先例）。
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) main();
