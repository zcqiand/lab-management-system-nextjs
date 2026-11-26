// calc-method:import CLI（批C Task 6）——薄 IO 包装，业务逻辑零
//（全部在 src/lib/standard-gen/calc-method-pipeline.ts 纯函数）。
// 用法：npm run calc-method:import -- <candidates.json> --domain <域键> [--regression <contexts.json>] [--write]
// 批E Task 1 多域化：--domain 必传（禁默认兜底），缺参 exit 1。
// 默认 dry-run：报告打 stdout + 落 _work/calc-method-import-report.md +
// accepted 行落 _work/calc-method-import-accepted.json（尾换行），不改种子；
// --write 才回写 shared/seeds/inspection_calculation_methods.json（B1 Phase1 唯一源；2 空格缩进 + 尾换行）。
// 文件缺失/JSON 坏/pipeline throw → stderr + exit(1)（fail-fast，无 env 兜底）。
// REQ-2026-039 T3：--write 落库后按三键补缺 TESTING 挂链（挂链写失败同样
// 非零退出报阻，计算方法行落库不回滚）；dry-run 只打印将补链清单零写入。
//
// 回归锚接线：--regression 给 contexts JSON
//（Record<parameterCode, { contexts: Record<string, number>[] }[]>，不带 expected），
// expected 由本 CLI 用显式适配器表 ADAPTERS 从 REGISTRY 现行算法算出（钢筋域四参数；
// 无适配器的参数 → 无回归锚，裁定④ 纯抽检兜底）。

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { CALC_SEED_PATH, OBJECT_STANDARDS_LINK_SEED_PATH, STANDARDS_SEED_PATH } from "./seed-paths";
import { runCalcMethodPipeline } from "../src/lib/standard-gen/calc-method-pipeline";
import { buildImportSummary } from "../src/lib/standard-gen/import-summary";
import {
  collectLinkPairs,
  ensureObjectStandardLinks,
  writeRowsThenMaintainLinks,
  type ObjectStandardLinkRow,
} from "../src/lib/standard-gen/object-standards-links";
import type {
  CalcMethodCandidate,
  CalcMethodGateOptions,
  CalcMethodSeedRow,
  RegressionCase,
  RegressionLookup,
} from "../src/lib/standard-gen/calc-method-gate";
import {
  dictionaryFormulaKeys,
  loadSemanticDictionary,
} from "../src/lib/standard-gen/semantic-dictionary";
import { REGISTRY } from "../src/features/data-entry/models/algorithms";
import type { AlgorithmContext } from "../src/features/data-entry/models/algorithms";

function fail(message: string): never {
  console.error(`calc-method:import: ${message}`);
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
const regressionIdx = args.indexOf("--regression");
const domainIdx = args.indexOf("--domain");
// 批E Task 1：--domain 显式必传（禁默认兜底）——值取 argv 下一位，缺失/空串 fail
const domainArg = domainIdx >= 0 ? args[domainIdx + 1] : undefined;
if (typeof domainArg !== "string" || domainArg.trim() === "") {
  fail(
    "用法: npm run calc-method:import -- <candidates.json> --domain <域键> [--regression <contexts.json>] [--write]（--domain 必传，禁默认域兜底）",
  );
}
const positional = args.filter(
  (a, i) =>
    a !== "--write" &&
    a !== "--regression" &&
    a !== "--domain" &&
    // --regression 缺席时 regressionIdx=-1，-1+1=0 会误剔首个 positional（候选
    // 文件路径）——仅在有该旗标时才剔其值位
    (regressionIdx < 0 || i !== regressionIdx + 1) &&
    i !== domainIdx + 1,
);
if (positional.length !== 1) {
  fail(
    "用法: npm run calc-method:import -- <candidates.json> --domain <域键> [--regression <contexts.json>] [--write]",
  );
}

const repoRoot = resolve(dirname(import.meta.url.replace(/^file:\/\/\//, "")), "..");
const candidatesPath = resolve(process.cwd(), positional[0] ?? "");
// B1 Phase1：读写落点 = shared/seeds 唯一源（src/seeds 镜像不再回写）
const seedPath = CALC_SEED_PATH;
const workDir = resolve(repoRoot, "_work");

const candidates = readJson<CalcMethodCandidate[]>(candidatesPath, "candidates");
const currentRows = readJson<CalcMethodSeedRow[]>(seedPath, "计算方法种子");
// REQ-2026-039 T3：挂链种子只读腿（--write 后按三键补缺 TESTING 链）
const objectStandardLinks = readJson<ObjectStandardLinkRow[]>(
  OBJECT_STANDARDS_LINK_SEED_PATH,
  "挂链种子",
);
// 账 21 前置护栏（批 R2）：补链 pair 引用的标准码必须在标准字典在册——
// 码不在字典即 fail-fast（禁挂新错位链）。tech-req CLI 同款接线。
const standards = readJson<{ code: string }[]>(STANDARDS_SEED_PATH, "标准种子");
const knownStandardCodes = new Set(standards.map((s) => s.code));

/** contexts JSON 形状：Record<parameterCode, { contexts }[]>（无 expected，REGISTRY 算） */
type ContextsFile = Record<string, { contexts: Record<string, number>[] }[]>;

/**
 * 显式适配器表（本 CLI 唯一新逻辑）：parameterCode → contexts 组 → REGISTRY 算法上下文。
 * Ruling（ledger Task 6）：REGISTRY AlgorithmContext 形状（values、params、
 * techReq 三字段、crossRecord 七字段）与抽取端 contexts 键（formulaKey：Fm/d/Rm/ReH/ReH_spec）
 * 之间以最小映射桥接——steel_tensile 走 values.loads+diameters；比值两参数走 crossRecord。
 * （Phase 2 注：ctx.specimenCount 已随录入端摘除退役；scripts/ 不在 tsconfig
 * include，此处残留曾逃过 L3——Phase 3 一并清。）
 */
const emptyCtx = (): AlgorithmContext => ({
  values: {},
  params: {},
  techReq: undefined,
  techReqId: "",
  techReqLabel: "",
  crossRecord: undefined,
});

const ADAPTERS: Record<string, ((c: Record<string, number>) => AlgorithmContext)[]> = {
  "IP-0086": [
    (c) => ({ ...emptyCtx(), values: { loads: [c.Fm ?? 0], diameters: [c.d ?? 0] } }),
  ],
  "IP-0087": [
    (c) => ({ ...emptyCtx(), values: { loads: [c.Fm ?? 0], diameters: [c.d ?? 0] } }),
  ],
  "IP-0559": [
    (c) => ({
      ...emptyCtx(),
      crossRecord: {
        tensileStrengths: [c.Rm ?? 0],
        yieldStrengths: [c.ReH ?? 0],
      },
    }),
  ],
  "IP-0560": [
    (c) => ({
      ...emptyCtx(),
      crossRecord: {
        yieldStrengths: [c.ReH ?? 0],
        specStandardYield: c.ReH_spec ?? 0,
      },
    }),
  ],
};

/** REGISTRY 现行算法逐 ctx 跑出 expected（data.strengths ?? data.superRatios） */
function expectedFromRegistry(
  algorithmType: string,
  contexts: AlgorithmContext[],
): (number | null)[] | undefined {
  const fn = REGISTRY[algorithmType];
  if (!fn) return undefined;
  const out: (number | null)[] = [];
  for (const ctx of contexts) {
    const data = fn(ctx).data;
    const values = data["strengths"] ?? data["superRatios"];
    out.push(Array.isArray(values) ? ((values[0] as number | null) ?? null) : null);
  }
  return out;
}

/** 组装 regression lookup：仅适配器表内的参数有锚；expected 缺（无 REGISTRY 项）→ 无锚 */
function buildRegression(
  file: ContextsFile | undefined,
  candidates: CalcMethodCandidate[],
): RegressionLookup | undefined {
  if (!file) return undefined;
  const algorithmTypeByParam = new Map<string, string>();
  for (const c of candidates) {
    if (!algorithmTypeByParam.has(c.row.inspection_parameter_code)) {
      algorithmTypeByParam.set(c.row.inspection_parameter_code, c.row.algorithm_type);
    }
  }
  const table = new Map<string, RegressionCase[]>();
  for (const [code, groups] of Object.entries(file)) {
    const adapter = ADAPTERS[code];
    if (!adapter) continue; // 裁定④：无适配器 → 无回归锚
    const algorithmType = algorithmTypeByParam.get(code);
    if (!algorithmType) continue;
    const cases: RegressionCase[] = [];
    for (const group of groups) {
      const ctxs = group.contexts.map((c) => {
        const fn = adapter[0];
        return fn ? fn(c) : emptyCtx();
      });
      const expected = expectedFromRegistry(algorithmType, ctxs);
      if (expected === undefined) continue;
      cases.push({ contexts: group.contexts, expected });
    }
    if (cases.length > 0) table.set(code, cases);
  }
  return (parameterCode: string) => table.get(parameterCode);
}

const regressionFile =
  regressionIdx >= 0
    ? readJson<ContextsFile>(
        resolve(process.cwd(), args[regressionIdx + 1] ?? ""),
        "regression contexts",
      )
    : undefined;

const opts: CalcMethodGateOptions = {
  allowedFormulaKeys: dictionaryFormulaKeys(loadSemanticDictionary(), domainArg),
  regression: buildRegression(regressionFile, candidates),
};

let result: ReturnType<typeof runCalcMethodPipeline>;
try {
  result = runCalcMethodPipeline(candidates, currentRows, new Date().toISOString(), opts);
} catch (e) {
  fail(`pipeline 契约失败: ${String(e)}`);
}

const { rows, report } = result;

// REQ-2026-039 T3：挂链维护计划——对落库全行 (object, testing_standard_code)
// 三键补缺 TESTING 链（幂等 append-only）。dry-run 只打印将补链清单零写入；
// --write 落库后执行（下方 write 分支经 writeRowsThenMaintainLinks）。
const linkPlan = ensureObjectStandardLinks(
  objectStandardLinks,
  collectLinkPairs(rows, "testing_standard_code"),
  "TESTING",
  knownStandardCodes,
);

const reportMd = [
  "# calc-method:import 机械门报告",
  "",
  `- 时间: ${new Date().toISOString()}`,
  `- candidates: ${candidatesPath}`,
  `- allowedKeys: ${opts.allowedFormulaKeys.join(", ")}`,
  `- regression 参数: ${regressionFile ? Object.keys(regressionFile).join(", ") : "（未提供）"}`,
  `- acceptedNew: ${report.acceptedNew}`,
  `- skippedExisting: ${report.skippedExisting}`,
  `- medCount(MED 过门旗标): ${report.medCount}`,
  `- rejected: ${report.rejected.length}`,
  `- mode: ${write ? "WRITE（种子已回写）" : "DRY-RUN（种子未改）"}`,
  `- 挂链维护(TESTING): 将补 ${linkPlan.added} 条 / 三键已在 ${linkPlan.skipped} 条`,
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
  "## 挂链维护（TESTING 将补链清单）",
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
writeFileSync(resolve(workDir, "calc-method-import-report.md"), reportMd, "utf-8");
writeFileSync(
  resolve(workDir, "calc-method-import-accepted.json"),
  `${JSON.stringify(result.rows.slice(currentRows.length), null, 2)}\n`,
  "utf-8",
);
// 批 P2-F：机读 summary 供 changelog:draft 聚合（_work 过程件）。
writeFileSync(
  resolve(workDir, "calc-method-import-summary.json"),
  `${JSON.stringify(buildImportSummary("calc-method", report), null, 2)}\n`,
  "utf-8",
);

console.log(reportMd);
console.log(
  `mode=${write ? "WRITE" : "DRY-RUN"} acceptedNew=${report.acceptedNew} skippedExisting=${report.skippedExisting} medCount=${report.medCount} rejected=${report.rejected.length} linkAdd=${linkPlan.added} linkSkip=${linkPlan.skipped}`,
);

if (write) {
  // REQ-2026-039 T3：先落计算方法行，再按三键补缺 TESTING 挂链（幂等 append-only）。
  // 挂链写失败 → 非零退出报阻（计算方法行已落库不回滚，fail-fast 禁静默吞）。
  try {
    const linkResult = writeRowsThenMaintainLinks({
      writtenRows: rows,
      stdField: "testing_standard_code",
      links: objectStandardLinks,
      role: "TESTING",
      knownStandardCodes,
      writeRows: () => {
        writeFileSync(seedPath, `${JSON.stringify(rows, null, 2)}\n`, "utf-8");
      },
      writeLinks: (next) => {
        writeFileSync(
          OBJECT_STANDARDS_LINK_SEED_PATH,
          `${JSON.stringify(next, null, 2)}\n`,
          "utf-8",
        );
      },
    });
    console.log(`种子已回写: ${seedPath}`);
    if (linkResult.added > 0) {
      console.log(`挂链种子已回写: ${OBJECT_STANDARDS_LINK_SEED_PATH}`);
    }
  } catch (e) {
    fail(
      `挂链补链失败（计算方法行已落库不回滚，按 REQ-2026-039 fail-fast 报阻）: ${String(e)}`,
    );
  }
}
