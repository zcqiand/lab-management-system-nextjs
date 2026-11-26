// specimen-config:import CLI（spec 2026-11-14-specimen-config-generation §4）——
// 薄 IO 包装，业务逻辑零（全在 src/lib/standard-gen/specimen-config-{gate,pipeline}.ts
// 纯函数）。用法：npm run specimen-config:import -- --manifest <path> [--write]
// 默认 dry-run：报告打 stdout + 落 _work/specimen-config-import-report.md
//（拒收明细/换版差异表/links 变更/字典 changes/sort_order 旗标——人批输入），不改种子；
// --write 才回写 shared/seeds 五文件（B1 唯一源；2 空格缩进 + 尾换行）。
// manifest 缺失/JSON 坏/pipeline throw → stderr + exit(1)（fail-fast，无 env 兜底）。

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  OBJECTS_SEED_PATH,
  REPORT_NAMES_SEED_PATH,
  SPECIMEN_DICT_SEED_PATHS,
  SPECIMEN_IFACE_SEED_PATH,
  SPECIMEN_LINK_SEED_PATH,
} from "./seed-paths";
import {
  runSpecimenConfigGate,
  writeBlockReason,
} from "../src/lib/standard-gen/specimen-config-gate";
import { runSpecimenConfigPipeline } from "../src/lib/standard-gen/specimen-config-pipeline";
import { buildImportSummary } from "../src/lib/standard-gen/import-summary";
import type {
  SpecimenDictSeedRow,
  SpecimenManifest,
  SpecimenSeedRow,
} from "../src/lib/standard-gen/specimen-config-gate";
import type { SpecimenLinkSeedRow } from "../src/lib/standard-gen/specimen-config-gate";

function fail(message: string): never {
  console.error(`specimen-config:import: ${message}`);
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
const manifestIdx = args.indexOf("--manifest");
const manifestArg = manifestIdx >= 0 ? args[manifestIdx + 1] : undefined;
if (typeof manifestArg !== "string" || manifestArg.trim() === "") {
  fail(
    "用法: npm run specimen-config:import -- --manifest <path> [--write]（--manifest 必传）",
  );
}
const repoRoot = resolve(dirname(import.meta.url.replace(/^file:\/\/\//, "")), "..");
const manifestPath = resolve(process.cwd(), manifestArg ?? "");
const workDir = resolve(repoRoot, "_work");

const manifest = readJson<SpecimenManifest>(manifestPath, "manifest");
const currentInterfaces = readJson<SpecimenSeedRow[]>(
  SPECIMEN_IFACE_SEED_PATH,
  "样品界面种子",
);
const currentLinks = readJson<SpecimenLinkSeedRow[]>(
  SPECIMEN_LINK_SEED_PATH,
  "样品界面挂接种子",
);
const reportNameRows = readJson<{ code: string }[]>(
  REPORT_NAMES_SEED_PATH,
  "report_names 种子",
);
const objectRows = readJson<{ code: string }[]>(OBJECTS_SEED_PATH, "objects 种子");
const currentDicts = {
  brands: readJson<SpecimenDictSeedRow[]>(SPECIMEN_DICT_SEED_PATHS.brands, "brands 字典"),
  grades: readJson<SpecimenDictSeedRow[]>(SPECIMEN_DICT_SEED_PATHS.grades, "grades 字典"),
  models: readJson<SpecimenDictSeedRow[]>(SPECIMEN_DICT_SEED_PATHS.models, "models 字典"),
  specs: readJson<SpecimenDictSeedRow[]>(SPECIMEN_DICT_SEED_PATHS.specs, "specs 字典"),
};

// gate：FK 码集自只读腿（report_names / objects 现行行）
const gate = runSpecimenConfigGate(manifest, {
  interfaces: currentInterfaces,
  links: currentLinks,
  reportNameCodes: reportNameRows.map((r) => r.code),
  objectCodes: objectRows.map((r) => r.code),
  dictionaries: currentDicts,
});

const result = runSpecimenConfigPipeline(
  gate.enabled,
  {
    interfaces: currentInterfaces,
    links: currentLinks,
    dictionaries: currentDicts,
  },
  new Date().toISOString(),
);
const { report } = result;

/** 差异表单元格（undefined → 字面，JSON.stringify(undefined) 会炸 .replace） */
const cell = (v: unknown): string =>
  v === undefined ? "undefined" : JSON.stringify(v).replace(/\|/g, "\\|");

const lines: string[] = [
  "# specimen-config:import 机械门报告",
  "",
  `- 时间: ${new Date().toISOString()}`,
  `- manifest: ${manifestPath}`,
  `- mode: ${write ? "WRITE（种子已回写）" : "DRY-RUN（种子未改）"}`,
  "",
  "## 汇总",
  "",
  `| 段 | append | skip | update/换版 | 旗标/拒收 |`,
  "| --- | --- | --- | --- | --- |",
  `| interfaces | ${report.interfaces.acceptedNew} | ${report.interfaces.skippedExisting} | ${report.interfaces.superseded.length} | ${gate.rejected.length} |`,
  `| links | ${report.links.appended} | ${report.links.skipped} | ${report.links.updated} | 0 |`,
  `| dictionaries | ${report.dicts.appended} | ${report.dicts.skipped} | ${report.dicts.updated.length} | ${report.dicts.sortOrderFlags.length} |`,
  "",
  "## 拒收明细",
  "",
  "| key | reason | detail |",
  "| --- | --- | --- |",
  ...(gate.rejected.length
    ? gate.rejected.map(
        (r) => `| ${r.key} | ${r.reason} | ${r.detail.replace(/\|/g, "\\|")} |`,
      )
    : ["| - | - | （无拒收） |"]),
  "",
];

// 换版差异表（人批②输入：真实换版 --write 前人批差异表相应段）
if (report.interfaces.superseded.length > 0) {
  lines.push("## 换版差异表", "");
  for (const d of report.interfaces.superseded) {
    lines.push(`### ${d.code} v${d.fromVersion}→v${d.toVersion}`, "");
    lines.push(
      "| path | generated | curated |",
      "| --- | --- | --- |",
      ...d.entries.map(
        (e) => `| ${e.path} | ${cell(e.generated)} | ${cell(e.curated)} |`,
      ),
      "",
    );
  }
}

// links 变更
if (report.links.changes.length > 0) {
  lines.push(
    "## links 变更",
    "",
    "| report_name_code | from | to |",
    "| --- | --- | --- |",
  );
  for (const c of report.links.changes) {
    lines.push(`| ${c.report_name_code} | ${c.from} | ${c.to} |`);
  }
  lines.push("");
}

// 字典 changes + sort_order 旗标（人核输入）
if (report.dicts.updated.length > 0) {
  lines.push("## 字典 update 明细", "");
  for (const u of report.dicts.updated) {
    lines.push(
      `### ${u.table} ${u.code}`,
      "",
      "| key | from | to |",
      "| --- | --- | --- |",
      ...u.changes.map((c) => `| ${c.key} | ${cell(c.from)} | ${cell(c.to)} |`),
      "",
    );
  }
}
if (report.dicts.sortOrderFlags.length > 0) {
  lines.push(
    "## sort_order 旗标（人核）",
    "",
    "非补全行 sort_order 被清单改写——确认为预期重排后放行。",
    "",
    "| table | code | from | to |",
    "| --- | --- | --- | --- |",
    ...report.dicts.sortOrderFlags.map(
      (f) => `| ${f.table} | ${f.code} | ${f.from} | ${f.to} |`,
    ),
    "",
  );
}

const reportMd = lines.join("\n");
mkdirSync(workDir, { recursive: true });
writeFileSync(resolve(workDir, "specimen-config-import-report.md"), reportMd, "utf-8");
// 批 P2-F：机读 summary 供 changelog:draft 聚合（_work 过程件）。
// 拒收面在 gate 不在 report——展开接线传入（终审 I-1，缺面 adapter throw 报阻）。
writeFileSync(
  resolve(workDir, "specimen-config-import-summary.json"),
  `${JSON.stringify(
    buildImportSummary("specimen-config", { ...report, rejected: gate.rejected }),
    null,
    2,
  )}\n`,
  "utf-8",
);
console.log(reportMd);
console.log(
  `mode=${write ? "WRITE" : "DRY-RUN"} interfaces(append/skip/superseded)=${report.interfaces.acceptedNew}/${report.interfaces.skippedExisting}/${report.interfaces.superseded.length} links=${report.links.appended}/${report.links.skipped}/${report.links.updated} dicts=${report.dicts.appended}/${report.dicts.skipped}/${report.dicts.updated.length} flags=${report.dicts.sortOrderFlags.length} rejected=${gate.rejected.length}`,
);

if (write) {
  // 机器牙（终审 Important 修复）：存在拒收一律拒绝落库——报告已打印可人核，
  // 种子零改动；修正单后重跑 --write。
  const block = writeBlockReason(gate);
  if (block) fail(block);
  const writes: [string, unknown][] = [
    [SPECIMEN_IFACE_SEED_PATH, result.interfaces],
    [SPECIMEN_LINK_SEED_PATH, result.links],
    [SPECIMEN_DICT_SEED_PATHS.brands, result.dictionaries.brands],
    [SPECIMEN_DICT_SEED_PATHS.grades, result.dictionaries.grades],
    [SPECIMEN_DICT_SEED_PATHS.models, result.dictionaries.models],
    [SPECIMEN_DICT_SEED_PATHS.specs, result.dictionaries.specs],
  ];
  for (const [path, rows] of writes) {
    writeFileSync(path, `${JSON.stringify(rows, null, 2)}\n`, "utf-8");
    console.log(`种子已回写: ${path}`);
  }
}
