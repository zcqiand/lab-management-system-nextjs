// 标准推导生成管线 · P3 参数界面 config 机械验证组 + 编排（批C Task 8）。
// 门序：溯源（terms 每条 clause/sourcePage/sourceHash 全非空）→ 置信（LOW 拒/MED
// 过门计数）→ TERM_UNMAPPED（term 经字典精确查找未命中 → 拒）→ 引擎门（config 深遍历
// 收集 formula 字符串逐个过 checkFormulaEngine——现行八族模板无 formula 列，此门为
// formula 族模板的防御层）。编排：gate → append-only（mergeAppendOnly 复用 Task 5；
// 同键已存在 → skip + diffAgainstCurated 全量差异进 report，不静默覆盖）。
// 纯函数，无 IO 无 env（spec §4.3/§5）。

import { checkFormulaEngine } from "@/lib/standard-gen/calc-method-gate";
import { mergeAppendOnly } from "@/lib/standard-gen/calc-method-pipeline";
import {
  assembleInterfaceConfig,
  type InterfaceCandidate,
} from "@/lib/standard-gen/interface-config-assembler";
import {
  lookupTerm,
  loadSemanticDictionary,
} from "@/lib/standard-gen/semantic-dictionary";
import type { GateRejection } from "@/lib/standard-gen/tech-req-gate";

// 重导出（消费仓测试 import 路径锚 gate 模块；TS2459：仅 import 不重导出，外部取不到）
export type { InterfaceCandidate };

export interface InterfaceSeedRow {
  code: string;
  name: string;
  description: string;
  config: unknown;
  version: number;
  created_at: string;
  updated_at: string;
}

export type InterfaceRejectionReason =
  "PROVENANCE_INCOMPLETE" | "CONFIDENCE_LOW" | "TERM_UNMAPPED" | "ENGINE_INVALID";

export interface InterfaceDiffEntry {
  path: string;
  generated: unknown;
  curated: unknown;
}

export interface InterfaceGateOptions {
  allowedFormulaKeys?: string[];
}

export interface InterfaceGateItem {
  code: string;
  name: string;
  description: string;
  config: unknown;
  version: number;
  terms: InterfaceCandidate["terms"];
}

export interface InterfaceGateResult {
  enabled: InterfaceGateItem[];
  rejected: GateRejection[];
  medCount: number;
}

const CONFIDENCES: readonly string[] = ["HIGH", "MED", "LOW"];

/**
 * config 深遍历收集 `formula` 键的字符串值（数组逐下标、对象逐键）。
 * 现行八族模板无 formula 列 → 返回 []；formula 族模板落地后此门生效。
 */
function collectFormulaStrings(node: unknown, acc: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const item of node) collectFormulaStrings(item, acc);
    return acc;
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (key === "formula" && typeof value === "string" && value.trim() !== "") {
        acc.push(value);
      } else {
        collectFormulaStrings(value, acc);
      }
    }
  }
  return acc;
}

/**
 * 引擎门（collector 级导出，供测试直测——八族现行模板无 formula，门级用例待
 * formula 族模板落地补）。config 内所有 formula 字符串逐个过 checkFormulaEngine；
 * 任一失败返回 detail；config 无 formula → null。
 */
export function engineCheckConfig(config: unknown, allowedKeys: string[]): string | null {
  for (const formula of collectFormulaStrings(config)) {
    const failure = checkFormulaEngine(formula, allowedKeys);
    if (failure) return `formula="${formula}" ${failure.code}: ${failure.detail}`;
  }
  return null;
}

/** 深键路径对照（数组逐下标 `fields[0].rows`、对象并集键 `a.b`）；全等 → []。根级键路径无前缀。 */
export function diffAgainstCurated(
  generated: unknown,
  curated: unknown,
  path = "",
): InterfaceDiffEntry[] {
  if (generated === curated) return [];
  const bothObjects =
    generated !== null &&
    curated !== null &&
    typeof generated === "object" &&
    typeof curated === "object" &&
    Array.isArray(generated) === Array.isArray(curated);
  if (!bothObjects) {
    return [{ path: path === "" ? "$" : path, generated, curated }];
  }
  const entries: InterfaceDiffEntry[] = [];
  const gen = generated as Record<string, unknown>;
  const cur = curated as Record<string, unknown>;
  const isRootArray = Array.isArray(gen);
  const keys = new Set([...Object.keys(gen), ...Object.keys(cur)]);
  for (const key of keys) {
    const childPath = isRootArray
      ? `${path}[${key}]`
      : path === ""
        ? key
        : `${path}.${key}`;
    if (!(key in gen) || !(key in cur)) {
      entries.push({ path: childPath, generated: gen[key], curated: cur[key] });
    } else {
      entries.push(...diffAgainstCurated(gen[key], cur[key], childPath));
    }
  }
  return entries;
}

/**
 * 机械验证组。形状坏（assemble throw：未知 templateKey/必需槽位缺失）向上抛
 * ——candidate 形状问题 fail-fast（批 B 同款）；可报告问题走 rejected。
 */
export function runInterfaceConfigGate(
  candidates: InterfaceCandidate[],
  curatedRows: InterfaceSeedRow[],
  opts?: InterfaceGateOptions,
): InterfaceGateResult {
  void curatedRows; // baseline 对照在 pipeline 层 diffAgainstCurated；门层不消费
  const dict = loadSemanticDictionary();
  const allowedKeys = opts?.allowedFormulaKeys ?? [];
  const enabled: InterfaceGateItem[] = [];
  const rejected: GateRejection[] = [];
  let medCount = 0;

  for (const candidate of candidates) {
    const key = `${candidate.interfaceCode}|1`;
    const parameterCode = candidate.parameterCode;
    const reject = (reason: GateRejection["reason"], detail: string): void => {
      rejected.push({ key, parameterCode, reason, detail });
    };

    // 溯源：terms 每条 clause/sourcePage/sourceHash 全非空
    const badTerm = candidate.terms.find(
      (t) =>
        typeof t.clause !== "string" ||
        t.clause.trim() === "" ||
        typeof t.sourcePage !== "number" ||
        typeof t.sourceHash !== "string" ||
        t.sourceHash.trim() === "",
    );
    if (badTerm) {
      reject(
        "PROVENANCE_INCOMPLETE",
        `溯源不完整：term="${badTerm.term}" clause="${String(badTerm.clause)}" sourcePage=${String(badTerm.sourcePage)} sourceHash="${String(badTerm.sourceHash)}"`,
      );
      continue;
    }

    // 置信
    if (!CONFIDENCES.includes(candidate.confidence)) {
      throw new Error(`confidence 枚举外: ${String(candidate.confidence)}`);
    }
    if (candidate.confidence === "LOW") {
      reject("CONFIDENCE_LOW", `复检仍 LOW（evidence=${candidate.evidence}）`);
      continue;
    }
    if (candidate.confidence === "MED") medCount += 1;

    // TERM_UNMAPPED：任一 term 字典精确查找未命中
    const unmapped = candidate.terms.filter((t) => !lookupTerm(dict, "rebar", t.term));
    if (unmapped.length > 0) {
      reject(
        "TERM_UNMAPPED",
        `术语未映射字典：${unmapped.map((t) => t.term).join("、")}（扩 semantic-dictionary.json 或修抽取端）`,
      );
      continue;
    }

    // 装配（未知 templateKey/必需槽位缺失 → throw fail-fast）
    const config = assembleInterfaceConfig(candidate);

    // 引擎门（formula 列防御层）
    const engineFailure = engineCheckConfig(config, allowedKeys);
    if (engineFailure) {
      reject("ENGINE_INVALID", engineFailure);
      continue;
    }

    enabled.push({
      code: candidate.interfaceCode,
      name: candidate.label,
      description: candidate.label,
      config,
      version: 1,
      terms: candidate.terms,
    });
  }

  return { enabled, rejected, medCount };
}

export interface InterfacePipelineReport {
  acceptedNew: number;
  skippedExisting: number;
  diffs: { code: string; entries: InterfaceDiffEntry[] }[];
  rejected: GateRejection[];
  medCount: number;
}

/** 行键 = code|version */
const interfaceKey = (row: { code: string; version: number }): string =>
  `${row.code}|${row.version}`;

/**
 * P3 编排：gate → append-only（批内同 interfaceCode 预去重——Task 5 Ruling 落实；
 * 同键已存在 → skip + 逐键差异表进 report，不静默覆盖——裁定② 差异表人裁输入）。
 * 新键 append：version=1、created_at=updated_at=now、name/description 取 candidate.label。
 */
export function runInterfaceConfigPipeline(
  candidates: InterfaceCandidate[],
  currentRows: InterfaceSeedRow[],
  opts: InterfaceGateOptions,
  now: string,
): { rows: InterfaceSeedRow[]; report: InterfacePipelineReport } {
  const gate = runInterfaceConfigGate(candidates, currentRows, opts);
  const existingKeys = new Set(currentRows.map(interfaceKey));
  const diffs: { code: string; entries: InterfaceDiffEntry[] }[] = [];
  let skippedExisting = 0;
  const fresh: InterfaceGateItem[] = [];

  for (const item of gate.enabled) {
    const key = interfaceKey(item);
    if (existingKeys.has(key)) {
      skippedExisting += 1;
      const curated = currentRows.find((r) => interfaceKey(r) === key);
      diffs.push({
        code: item.code,
        entries: diffAgainstCurated(item.config, curated?.config),
      });
      continue;
    }
    // 批内同键预去重：第二个同键同章 skip（无 curated 行可对照，差异表记空）
    if (fresh.some((f) => interfaceKey(f) === key)) {
      skippedExisting += 1;
      continue;
    }
    fresh.push(item);
  }

  const merge = mergeAppendOnly(
    fresh,
    currentRows,
    interfaceKey,
    now,
    (item, stampNow) => ({
      code: item.code,
      name: item.name,
      description: item.description,
      config: item.config,
      version: item.version,
      created_at: stampNow,
      updated_at: stampNow,
    }),
  );

  return {
    rows: merge.rows,
    report: {
      acceptedNew: merge.acceptedNew,
      skippedExisting,
      diffs,
      rejected: gate.rejected,
      medCount: gate.medCount,
    },
  };
}
