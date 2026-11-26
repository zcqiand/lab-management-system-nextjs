// tech-req:import CLI（批 B Task 3）——薄 IO 包装，业务逻辑零
//（全部在 src/lib/standard-gen/tech-req-pipeline.ts 纯函数）。
// 用法：npm run tech-req:import -- <candidates.json> --domain <域键> [--write]
// 批G Task 1 多域化：--domain 必传（禁默认兜底），缺参 exit 1。
// 默认 dry-run：报告打 stdout + 落 _work/tech-req-import-report.md +
// accepted 行落 _work/tech-req-import-accepted.json，不改种子；
// --write 才回写种子（2 空格缩进 + 尾换行）。文件缺失/JSON 坏/pipeline throw
// → stderr + exit(1)（fail-fast，无 env 兜底）。
// REQ-2026-039 T3：--write 落库后按三键补缺 JUDGMENT 挂链（挂链写失败同样
// 非零退出报阻，判定行落库不回滚）；dry-run 只打印将补链清单零写入。

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  OBJECT_STANDARDS_LINK_SEED_PATH,
  STANDARDS_SEED_PATH,
  TECH_REQ_SEED_PATH,
} from "./seed-paths";
import {
  runTechReqPipeline,
  type StandardsSeedRow,
} from "../src/lib/standard-gen/tech-req-pipeline";
import { buildImportSummary } from "../src/lib/standard-gen/import-summary";
import {
  collectLinkPairs,
  ensureObjectStandardLinks,
  writeRowsThenMaintainLinks,
  type ObjectStandardLinkRow,
} from "../src/lib/standard-gen/object-standards-links";
import type {
  TechReqCandidate,
  TechReqSeedRow,
} from "../src/lib/standard-gen/tech-req-gate";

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
const domainIdx = args.indexOf("--domain");
// 批G Task 1：--domain 显式必传（禁默认兜底）——值取 argv 下一位，缺失/空串 fail
const domainArg = domainIdx >= 0 ? args[domainIdx + 1] : undefined;
if (typeof domainArg !== "string" || domainArg.trim() === "") {
  fail(
    "用法: npm run tech-req:import -- <candidates.json> --domain <域键> [--write]（--domain 必传，禁默认域兜底）",
  );
}
const positional = args.filter(
  (a, i) => a !== "--write" && a !== "--domain" && i !== domainIdx + 1,
);
if (positional.length !== 1) {
  fail("用法: npm run tech-req:import -- <candidates.json> --domain <域键> [--write]");
}

const repoRoot = resolve(dirname(import.meta.url.replace(/^file:\/\/\//, "")), "..");
const candidatesPath = resolve(process.cwd(), positional[0]);
// B1 Phase1：读写落点 = shared/seeds 唯一源（src/seeds 镜像不再回写）
const techReqSeedPath = TECH_REQ_SEED_PATH;
const standardsSeedPath = STANDARDS_SEED_PATH;
const workDir = resolve(repoRoot, "_work");

const candidates = readJson<TechReqCandidate[]>(candidatesPath, "candidates");
const currentRows = readJson<TechReqSeedRow[]>(techReqSeedPath, "技术要求种子");
const standards = readJson<StandardsSeedRow[]>(standardsSeedPath, "标准种子");
// REQ-2026-039 T3：挂链种子只读腿（--write 后按三键补缺 JUDGMENT 链）
const objectStandardLinks = readJson<ObjectStandardLinkRow[]>(
  OBJECT_STANDARDS_LINK_SEED_PATH,
  "挂链种子",
);
// 账 21 前置护栏（批 R2）：补链 pair 引用的标准码必须在标准字典在册——
// 码不在字典即 fail-fast（禁挂新错位链）。
const knownStandardCodes = new Set(standards.map((s) => s.code));

let result: {
  rows: TechReqSeedRow[];
  report: ReturnType<typeof runTechReqPipeline>["report"];
  accepted: TechReqSeedRow[];
};
try {
  result = runTechReqPipeline(
    candidates,
    currentRows,
    standards,
    new Date().toISOString(),
    {
      domain: domainArg,
      // 批B终审①收窄：比值 unit 豁免仅白名单参数（钢筋域现行强屈比/超强比）
      ratioParamAllowlist: ["IP-0559", "IP-0560"],
    },
  );
} catch (e) {
  fail(`pipeline 契约失败: ${String(e)}`);
}

const { rows, report, accepted } = result;

// REQ-2026-039 T3：挂链维护计划——对落库全行 (object, judgment_standard_code)
// 三键补缺 JUDGMENT 链（幂等 append-only）。dry-run 只打印将补链清单零写入；
// --write 落库后执行（下方 write 分支经 writeRowsThenMaintainLinks）。
const linkPlan = ensureObjectStandardLinks(
  objectStandardLinks,
  collectLinkPairs(rows, "judgment_standard_code"),
  "JUDGMENT",
  knownStandardCodes,
);

const reportMd = [
  "# tech-req:import 机械门报告",
  "",
  `- 时间: ${new Date().toISOString()}`,
  `- candidates: ${candidatesPath}`,
  `- domain: ${domainArg}`,
  `- acceptedNew: ${report.acceptedNew}`,
  `- skippedExisting: ${report.skippedExisting}`,
  `- medCount(MED 过门旗标): ${report.medCount}`,
  `- retired(superseded 退役): ${report.retired}`,
  `- rejected: ${report.rejected.length}`,
  `- mode: ${write ? "WRITE（种子已回写）" : "DRY-RUN（种子未改）"}`,
  `- 挂链维护(JUDGMENT): 将补 ${linkPlan.added} 条 / 三键已在 ${linkPlan.skipped} 条`,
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
  "## 挂链维护（JUDGMENT 将补链清单）",
  "",
  ...(linkPlan.addedPairs.length
    ? [
        "| inspection_object_code | inspection_standard_code |",
        "|---|---|",
        ...linkPlan.addedPairs.map(([o, s]) => `| ${o} | ${s.replace(/\|/g, "\\|")} |`),
      ]
    : ["（无缺链，三键全在）"]),
  "",
].join("\n");

mkdirSync(workDir, { recursive: true });
writeFileSync(resolve(workDir, "tech-req-import-report.md"), reportMd, "utf-8");
writeFileSync(
  resolve(workDir, "tech-req-import-accepted.json"),
  `${JSON.stringify(accepted, null, 2)}\n`,
  "utf-8",
);
// 批 P2-F：机读 summary 供 changelog:draft 聚合（_work 过程件）。
writeFileSync(
  resolve(workDir, "tech-req-import-summary.json"),
  `${JSON.stringify(buildImportSummary("tech-req", report), null, 2)}\n`,
  "utf-8",
);

console.log(reportMd);
console.log(
  `mode=${write ? "WRITE" : "DRY-RUN"} acceptedNew=${report.acceptedNew} skippedExisting=${report.skippedExisting} medCount=${report.medCount} retired=${report.retired} rejected=${report.rejected.length} linkAdd=${linkPlan.added} linkSkip=${linkPlan.skipped}`,
);

if (write) {
  // REQ-2026-039 T3：先落判定行，再按三键补缺 JUDGMENT 挂链（幂等 append-only）。
  // 挂链写失败 → 非零退出报阻（判定行已落库不回滚，fail-fast 禁静默吞）。
  try {
    const linkResult = writeRowsThenMaintainLinks({
      writtenRows: rows,
      stdField: "judgment_standard_code",
      links: objectStandardLinks,
      role: "JUDGMENT",
      knownStandardCodes,
      writeRows: () => {
        writeFileSync(techReqSeedPath, `${JSON.stringify(rows, null, 2)}\n`, "utf-8");
      },
      writeLinks: (next) => {
        writeFileSync(
          OBJECT_STANDARDS_LINK_SEED_PATH,
          `${JSON.stringify(next, null, 2)}\n`,
          "utf-8",
        );
      },
    });
    console.log(`种子已回写: ${techReqSeedPath}`);
    if (linkResult.added > 0) {
      console.log(`挂链种子已回写: ${OBJECT_STANDARDS_LINK_SEED_PATH}`);
    }
  } catch (e) {
    fail(
      `挂链补链失败（判定行已落库不回滚，按 REQ-2026-039 fail-fast 报阻）: ${String(e)}`,
    );
  }
}
