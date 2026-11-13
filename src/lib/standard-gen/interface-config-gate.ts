// 标准推导生成管线 · P3 参数界面 config 机械验证组 + 编排（批C Task 8；批D Task 3 版本感知回放）。
// 门序：溯源（terms 每条 clause/sourcePage/sourceHash 全非空）→ 置信（LOW 拒/MED
// 过门计数）→ TERM_UNMAPPED（term 经字典精确查找未命中 → 拒）→ 引擎门（config 深遍历
// 收集 formula 字符串逐个过 checkFormulaEngine——现行八族模板无 formula 列，此门为
// formula 族模板的防御层）。编排（裁定② 版本感知）：gate 产 content（无 version）→
// 管线按 code 查现行行：无 → v1 append；config 深等 → skip；有差异 → 换版 v+1 原位
// 替换 + 差异逐键进 report.superseded（不静默覆盖）。
// 纯函数，无 IO 无 env（spec §4.3/§5）。

import { checkFormulaEngine } from "@/lib/standard-gen/calc-method-gate";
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
  /** 字典域（批E Task 1 多域化）：必填显式，禁默认兜底——TERM_UNMAPPED 查此域 terms */
  domain: string;
}

export interface InterfaceGateItem {
  code: string;
  name: string;
  description: string;
  config: unknown;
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
  opts: InterfaceGateOptions,
): InterfaceGateResult {
  // 批E Task 1：域显式必传（禁默认兜底）——缺 domain 即契约失败
  if (!opts?.domain) throw new Error("InterfaceGateOptions.domain 必传（禁默认域兜底）");
  void curatedRows; // baseline 对照在 pipeline 层 diffAgainstCurated；门层不消费
  const dict = loadSemanticDictionary();
  const allowedKeys = opts?.allowedFormulaKeys ?? [];
  const enabled: InterfaceGateItem[] = [];
  const rejected: GateRejection[] = [];
  let medCount = 0;

  for (const candidate of candidates) {
    const key = candidate.interfaceCode;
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
    const unmapped = candidate.terms.filter(
      (t) => !lookupTerm(dict, opts.domain, t.term),
    );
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
      // 批F FT-1：行名/行描述槽位显式优先，回退链 description ?? name ?? label
      //（rebar 候选不供槽位 → 全落 label，行为零变）
      name: candidate.name ?? candidate.label,
      description: candidate.description ?? candidate.name ?? candidate.label,
      config,
      terms: candidate.terms,
    });
  }

  return { enabled, rejected, medCount };
}

export interface InterfaceSupersededEntry {
  code: string;
  fromVersion: number;
  toVersion: number;
  entries: InterfaceDiffEntry[];
}

export interface InterfacePipelineReport {
  acceptedNew: number;
  skippedExisting: number;
  superseded: InterfaceSupersededEntry[];
  rejected: GateRejection[];
  medCount: number;
}

/**
 * P3 编排 · 版本感知回放（批D 裁定②）：gate 产 content（无 version），管线按 code 查
 * 现行行定 version——无现行行 → v1 append；config 深等（diffAgainstCurated 空）→ skip；
 * 有差异 → 换版：新行 version=现行+1 原位替换（一行一码，interface 无 status 列，
 * version 递进 = 批B retireSuperseded 对应物，旧版随 +1 退位），差异逐键进
 * report.superseded（不静默覆盖）。批内同 interfaceCode 预去重：后到弃、先到处理。
 */
export function runInterfaceConfigPipeline(
  candidates: InterfaceCandidate[],
  currentRows: InterfaceSeedRow[],
  opts: InterfaceGateOptions,
  now: string,
): { rows: InterfaceSeedRow[]; report: InterfacePipelineReport } {
  const gate = runInterfaceConfigGate(candidates, currentRows, opts);
  const currentByCode = new Map(currentRows.map((r) => [r.code, r]));
  const superseded: InterfaceSupersededEntry[] = [];
  let acceptedNew = 0;
  let skippedExisting = 0;
  const rows: InterfaceSeedRow[] = [...currentRows];
  const seenCodes = new Set<string>();

  for (const item of gate.enabled) {
    // 批内同 code 预去重：先到处理，后到弃（未进置信计数）
    if (seenCodes.has(item.code)) {
      skippedExisting += 1;
      continue;
    }
    seenCodes.add(item.code);

    const current = currentByCode.get(item.code);
    if (!current) {
      acceptedNew += 1;
      rows.push({
        code: item.code,
        name: item.name,
        description: item.description,
        config: item.config,
        version: 1,
        created_at: now,
        updated_at: now,
      });
      continue;
    }

    const entries = diffAgainstCurated(item.config, current.config);
    // 终审修复（批D fix pass）：换版替换行写 name/description（源于 candidate），
    // 差异表必须可见名称面翻向——否则人裁按「仅 config 有差」批准而名称已静默变。
    // 反向同理：config 深等但 label/description 有差亦是差异，走换版而非静默 skip。
    if (current.name !== item.name) {
      entries.push({ path: "name", generated: item.name, curated: current.name });
    }
    if (current.description !== item.description) {
      entries.push({
        path: "description",
        generated: item.description,
        curated: current.description,
      });
    }
    if (entries.length === 0) {
      skippedExisting += 1;
      continue;
    }
    superseded.push({
      code: item.code,
      fromVersion: current.version,
      toVersion: current.version + 1,
      entries,
    });
    const idx = rows.findIndex((r) => r.code === item.code);
    const replaced = rows[idx];
    if (!replaced) throw new Error(`现行行缺失: ${item.code}`);
    rows[idx] = {
      ...replaced,
      name: item.name,
      description: item.description,
      config: item.config,
      version: current.version + 1,
      updated_at: now,
    };
  }

  return {
    rows,
    report: {
      acceptedNew,
      skippedExisting,
      superseded,
      rejected: gate.rejected,
      medCount: gate.medCount,
    },
  };
}
