// 标准推导生成管线 · P1 机械验证组（批 B Task 1）。
// python 抽取端输出 candidates（OCR 锚 + 置信 + 证据），本模块做终判：
// a 溯源完整 → d 数值 sanity → b 置信复检（LOW 拒收，MED 过门带旗标）→
// enrich 限值回填 → c 双源交叉（同标准同键语义限值四元组对比）。
// 全部过门 → verification_status=verified，直入种子镜像（append-only 编排在
// tech-req-pipeline.ts）。纯函数，无 IO 无 env（spec 2026-11-12 §4-b/§5）。

export type CandidateConfidence = "HIGH" | "MED" | "LOW";

/** 种子行同形 25 键 snake_case（src/seeds/inspection_technical_requirements.json 行） */
export interface TechReqSeedRow {
  inspection_object_code: string;
  inspection_parameter_code: string;
  judgment_standard_code: string;
  conditions: string;
  value_type: string;
  min_value: number | null;
  max_value: number | null;
  target_value: string;
  expression: string;
  unit: string;
  comparison: string;
  judgment_mode: string;
  verification_status: string;
  clause: string;
  source_page: number | null;
  source_hash: string;
  brand: string | null;
  model: string | null;
  grade: string | null;
  spec: string | null;
  sieve: string | null;
  remark: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TechReqCandidate {
  row: TechReqSeedRow;
  confidence: CandidateConfidence;
  evidence: string;
  conflicts?: string;
}

// 批C 扩族：ENGINE_INVALID（计算方法引擎门）/ REGRESSION_MISMATCH（回归锚）——
// GateRejection 是三条管线共用拒收形状，reason 联合在此收口。
export type RejectionReason =
  | "PROVENANCE_INCOMPLETE"
  | "SANITY_INVALID"
  | "CONFIDENCE_LOW"
  | "CROSS_SOURCE_MISMATCH"
  | "ENGINE_INVALID"
  | "REGRESSION_MISMATCH"
  | "TERM_UNMAPPED";

export interface GateRejection {
  key: string;
  parameterCode: string;
  reason: RejectionReason;
  detail: string;
}

export interface GateResult {
  accepted: TechReqSeedRow[];
  rejected: GateRejection[];
  medCount: number;
}

const CANONICAL_KEYS: readonly string[] = [
  "inspection_object_code",
  "inspection_parameter_code",
  "judgment_standard_code",
  "conditions",
  "value_type",
  "min_value",
  "max_value",
  "target_value",
  "expression",
  "unit",
  "comparison",
  "judgment_mode",
  "verification_status",
  "clause",
  "source_page",
  "source_hash",
  "brand",
  "model",
  "grade",
  "spec",
  "sieve",
  "remark",
  "sort_order",
  "created_at",
  "updated_at",
];

const COMPARISONS = ["≥", "≤", "=", "range", "eq"];
const VALUE_TYPES = ["numeric", "string", "range", "formula", "manual"];
const CONFIDENCES: CandidateConfidence[] = ["HIGH", "MED", "LOW"];

/** 键与 pipeline limitKey 同规则：DB PK 八键全列（V020 收尾缺口修复，2026-11-15 批 R1
 * Task 3 人批：批C 4 键形状未随 V020 方案 A PK 扩维同步——grade 变体行同键互吞，
 * 20065 dry-run 实证 acceptedNew=4/skippedExisting=16）。列序照 shared schema
 * inspection_technical_requirements_pkey：obj|param|std|brand|model|spec|grade|sieve；
 * null 归 ''（'' 哨兵=不限维度）。既有种子行变体列全 ''，扩键对其合并行为零变化。
 * （批C Task 1 ③单份导出，pipeline re-export） */
export function limitKey(row: TechReqSeedRow): string {
  return [
    row.inspection_object_code ?? "",
    row.inspection_parameter_code,
    row.judgment_standard_code,
    row.brand ?? "",
    row.model ?? "",
    row.spec ?? "",
    row.grade ?? "",
    row.sieve ?? "",
  ].join("|");
}

/** 契约 fail-fast：键集失配 / confidence 枚举外 / 非对象 → throw */
function assertCandidateShape(candidate: TechReqCandidate): void {
  if (candidate === null || typeof candidate !== "object") {
    throw new Error("candidate 不是对象");
  }
  if (!CONFIDENCES.includes(candidate.confidence)) {
    throw new Error(`confidence 枚举外: ${String(candidate.confidence)}`);
  }
  const row: unknown = candidate.row;
  if (row === null || typeof row !== "object") {
    throw new Error("candidate.row 不是对象");
  }
  const keys = Object.keys(row as Record<string, unknown>).sort();
  const expected = [...CANONICAL_KEYS].sort();
  if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i])) {
    const missing = expected.filter((k) => !keys.includes(k));
    const extra = keys.filter((k) => !expected.includes(k));
    throw new Error(
      `种子行键集失配（缺 ${missing.join(",") || "无"} / 多 ${extra.join(",") || "无"}）`,
    );
  }
}

/**
 * 限值回填：`≥<数值>` → min_value、`≤<数值>` → max_value（整数+小数；
 * V014 收口 2026-11-14：实库列型 numeric(12,4)，小数限值直存不再挂账）；
 * 带空格/带单位变体仍拒（暗门封堵锚在测试）；已填不覆盖
 * （runtime specStandardYield 读 minValue，生成行禁只写 expression）。
 */
export function enrichNumericLimits(row: TechReqSeedRow): TechReqSeedRow {
  const out = { ...row };
  const minMatch = /^≥(\d+(?:\.\d+)?)$/.exec(out.expression);
  if (minMatch && out.min_value == null) {
    out.min_value = Number(minMatch[1]);
  }
  const maxMatch = /^≤(\d+(?:\.\d+)?)$/.exec(out.expression);
  if (maxMatch && out.max_value == null) {
    out.max_value = Number(maxMatch[1]);
  }
  return out;
}

/** 语义限值四元组：unit/expression 不参与——人工 verified 行 unit="" 是历史形状。
 * comparison 归一 `eq`→`=`（批B终审②：两者语义等价，逐字比会假拒 CROSS_SOURCE_MISMATCH）。 */
function semanticQuad(row: TechReqSeedRow): string {
  return [
    row.comparison === "eq" ? "=" : row.comparison,
    String(row.min_value),
    String(row.max_value),
    row.target_value,
  ].join("|");
}

function sanityRejection(row: TechReqSeedRow, detail: string): GateRejection {
  return {
    key: limitKey(row),
    parameterCode: row.inspection_parameter_code,
    reason: "SANITY_INVALID",
    detail,
  };
}

/**
 * 机械验证组。candidates 依序过 a 溯源 → d sanity → b 置信 → enrich → c 双源交叉；
 * accepted 行 verification_status 置 verified。形状坏 throw（CLI 层转非零退出）。
 * opts.ratioParamAllowlist（批B终审①收窄）：比值 unit 豁免仅在白名单参数上生效
 * （钢筋域现行 = IP-0559/IP-0560，CLI 调用侧传入）——重量偏差类小数限值丢 unit
 * 不再按 expression 形状搭车放行。
 */
export function runTechReqGate(
  candidates: TechReqCandidate[],
  curatedRows: TechReqSeedRow[],
  opts?: { ratioParamAllowlist?: string[]; domain: string },
): GateResult {
  const accepted: TechReqSeedRow[] = [];
  const rejected: GateRejection[] = [];
  let medCount = 0;

  // 批G Task 1：域显式必传（禁默认兜底）——缺/空白串 domain 即契约失败
  if (!opts?.domain || opts.domain.trim() === "")
    throw new Error("TechReqGateOptions.domain 必传（禁默认域兜底）");

  for (const candidate of candidates) {
    assertCandidateShape(candidate);
    const row = candidate.row;
    const key = limitKey(row);
    const ratioExempt =
      (opts?.ratioParamAllowlist ?? []).includes(row.inspection_parameter_code) &&
      /^[≥≤]\d+\.\d+$/.test(row.expression);

    // a 溯源：clause 非空 + source_page 数 + source_hash 非空
    if (
      row.clause.trim() === "" ||
      typeof row.source_page !== "number" ||
      row.source_hash.trim() === ""
    ) {
      rejected.push({
        key,
        parameterCode: row.inspection_parameter_code,
        reason: "PROVENANCE_INCOMPLETE",
        detail: `溯源不完整：clause="${row.clause}" source_page=${String(row.source_page)} source_hash="${row.source_hash}"`,
      });
      continue;
    }

    // d sanity
    if (!COMPARISONS.includes(row.comparison)) {
      rejected.push(sanityRejection(row, `comparison 枚举外: "${row.comparison}"`));
      continue;
    }
    if (!VALUE_TYPES.includes(row.value_type)) {
      rejected.push(sanityRejection(row, `value_type 枚举外: "${row.value_type}"`));
      continue;
    }
    if (row.comparison === "eq" && row.target_value.trim() === "") {
      rejected.push(sanityRejection(row, `comparison=eq 但 target_value 为空`));
      continue;
    }
    if (row.comparison !== "eq" && row.expression.trim() === "") {
      rejected.push(
        sanityRejection(row, `comparison=${row.comparison} 但 expression 为空`),
      );
      continue;
    }
    if (row.value_type !== "string" && row.unit.trim() === "" && !ratioExempt) {
      rejected.push(
        sanityRejection(
          row,
          `value_type=${row.value_type} 但 unit 为空（比值小数限值除外）`,
        ),
      );
      continue;
    }
    if (row.min_value != null && row.max_value != null && row.min_value > row.max_value) {
      rejected.push(
        sanityRejection(row, `min_value(${row.min_value}) > max_value(${row.max_value})`),
      );
      continue;
    }

    // b 置信：LOW 拒收（换锚重试属抽取端职责）；MED 过门带旗标
    if (candidate.confidence === "LOW") {
      rejected.push({
        key,
        parameterCode: row.inspection_parameter_code,
        reason: "CONFIDENCE_LOW",
        detail: `复检仍 LOW（evidence=${candidate.evidence || "无"}${candidate.conflicts ? `；conflicts=${candidate.conflicts}` : ""}）`,
      });
      continue;
    }
    if (candidate.confidence === "MED") {
      medCount += 1;
    }

    const enriched = enrichNumericLimits(row);

    // post-enrich 不变量（终审 I-2）：≥/≤ 数值限值行 enrich 后仍无机读限值且
    // expression 非数值形状（比值域豁免白名单不受此限）→ 显式拒收，禁静默过门
    //（runtime specStandardYield 读 minValue，静默缺限值=强屈比联立断）。
    // 抽取端变体形状（"≥ 400"/"≥400MPa"）在此拦下，修形状重跑。
    if (
      enriched.value_type === "numeric" &&
      (enriched.comparison === "≥" || enriched.comparison === "≤") &&
      enriched.min_value == null &&
      enriched.max_value == null &&
      !ratioExempt
    ) {
      rejected.push(
        sanityRejection(
          enriched,
          `数值限值 enrich 未命中（expression="${enriched.expression}"）——runtime 限值形状将回归，修抽取端形状后重跑`,
        ),
      );
      continue;
    }

    // c 双源交叉：baseline = 同 judgment_standard_code 内 verified/reviewed 且同键；
    // 只比语义限值四元组；同键无 baseline → 放行
    const baselines = curatedRows.filter(
      (r) =>
        r.judgment_standard_code === enriched.judgment_standard_code &&
        (r.verification_status === "verified" || r.verification_status === "reviewed") &&
        limitKey(r) === key,
    );
    if (
      baselines.length > 0 &&
      !baselines.some((b) => semanticQuad(b) === semanticQuad(enriched))
    ) {
      rejected.push({
        key,
        parameterCode: row.inspection_parameter_code,
        reason: "CROSS_SOURCE_MISMATCH",
        detail: `双源不一致：生成(${semanticQuad(enriched)}) vs baseline(${baselines.map(semanticQuad).join(" / ")})`,
      });
      continue;
    }

    accepted.push({ ...enriched, verification_status: "verified" });
  }

  return { accepted, rejected, medCount };
}
