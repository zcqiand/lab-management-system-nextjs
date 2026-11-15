import { describe, expect, it } from "vitest";
import {
  limitKey,
  retireSuperseded,
  runTechReqPipeline,
  type StandardsSeedRow,
} from "@/lib/standard-gen/tech-req-pipeline";
import type { TechReqCandidate, TechReqSeedRow } from "@/lib/standard-gen/tech-req-gate";

const NOW = "2026-11-12T09:00:00+08:00";

const genRow = (over: Partial<TechReqSeedRow> = {}): TechReqSeedRow => ({
  inspection_object_code: "OBJ-SP01-P2",
  inspection_parameter_code: "IP-0086",
  judgment_standard_code: "GB 1499.2-2024",
  conditions: "",
  value_type: "numeric",
  min_value: null,
  max_value: null,
  target_value: "",
  expression: "≥400",
  unit: "MPa",
  comparison: "≥",
  judgment_mode: "automatic",
  verification_status: "draft",
  clause: "表6",
  source_page: 10,
  source_hash: "c645c4a848ee34ae",
  brand: "HRB400",
  model: null,
  grade: null,
  spec: null,
  sieve: "",
  remark: "",
  sort_order: 0,
  created_at: "",
  updated_at: "",
  ...over,
});

const cand = (
  row: TechReqSeedRow,
  confidence: "HIGH" | "MED" | "LOW" = "HIGH",
): TechReqCandidate => ({
  row,
  confidence,
  evidence: "表6 锚",
});

// 现行种子镜像 fixture：r1 与 candidate 同键（人工 verified，sort_order 255 种子实测 max）；
// r2-r5 在 superseded 标准名下覆盖四状态
const currentRows = (): TechReqSeedRow[] => [
  genRow({
    verification_status: "verified",
    min_value: 400,
    unit: "",
    expression: "",
    clause: "",
    source_page: null,
    source_hash: "",
    sort_order: 255,
    remark: "人工行",
  }),
  genRow({
    inspection_parameter_code: "IP-0086",
    judgment_standard_code: "GB 1499.1-2017",
    verification_status: "verified",
    sort_order: 100,
    remark: "旧版 verified",
  }),
  genRow({
    inspection_parameter_code: "IP-0087",
    judgment_standard_code: "GB 1499.1-2017",
    verification_status: "reviewed",
    sort_order: 101,
    remark: "旧版 reviewed",
  }),
  genRow({
    inspection_parameter_code: "IP-0088",
    judgment_standard_code: "GB 1499.1-2017",
    verification_status: "rejected",
    sort_order: 102,
    remark: "已拒行",
  }),
  genRow({
    inspection_parameter_code: "IP-0089",
    judgment_standard_code: "GB 1499.1-2017",
    verification_status: "draft",
    sort_order: 103,
    remark: "草稿行",
  }),
];

const standards = (): StandardsSeedRow[] => [
  {
    code: "GB 1499.2-2024",
    name: "钢筋混凝土用钢 第2部分",
    version: "2024",
    status: "active",
  },
  {
    code: "GB 1499.1-2017",
    name: "钢筋混凝土用钢 第1部分",
    version: "2017",
    status: "superseded",
  },
];

describe("limitKey", () => {
  // V020 收尾缺口（2026-11-15 批 R1 Task 3 人批修复）：键扩 8 键对齐 DB PK
  //（obj|param|std|brand|model|spec|grade|sieve，列序照 shared schema 主键）。
  it("DB PK 八键全列，null 归空串", () => {
    expect(limitKey(genRow())).toBe("OBJ-SP01-P2|IP-0086|GB 1499.2-2024|HRB400||||");
    expect(limitKey(genRow({ spec: "Φ12" }))).toBe(
      "OBJ-SP01-P2|IP-0086|GB 1499.2-2024|HRB400||Φ12||",
    );
    expect(limitKey(genRow({ grade: "PSB930" }))).toBe(
      "OBJ-SP01-P2|IP-0086|GB 1499.2-2024|HRB400|||PSB930|",
    );
  });
});

describe("retireSuperseded", () => {
  it("superseded 名下 verified/reviewed 翻 rejected；rejected/draft 不动；active 不动；计数正确", () => {
    const { rows, retired } = retireSuperseded(currentRows(), standards(), NOW);
    expect(retired).toBe(2);
    const byRemark = new Map(rows.map((r) => [r.remark, r]));
    const oldVerified = byRemark.get("旧版 verified");
    const oldReviewed = byRemark.get("旧版 reviewed");
    const alreadyRejected = byRemark.get("已拒行");
    const draft = byRemark.get("草稿行");
    const active = byRemark.get("人工行");
    if (!oldVerified || !oldReviewed || !alreadyRejected || !draft || !active) {
      throw new Error("fixture 行丢失");
    }
    expect(oldVerified.verification_status).toBe("rejected");
    expect(oldVerified.updated_at).toBe(NOW);
    expect(oldReviewed.verification_status).toBe("rejected");
    expect(oldReviewed.updated_at).toBe(NOW);
    expect(alreadyRejected.verification_status).toBe("rejected");
    expect(alreadyRejected.updated_at).not.toBe(NOW);
    expect(draft.verification_status).toBe("draft");
    expect(active.verification_status).toBe("verified");
  });
});

describe("runTechReqPipeline · append-only merge", () => {
  it("同键已存在 verified → skip 且原行逐键不动", () => {
    const original = currentRows()[0];
    const { rows, report } = runTechReqPipeline(
      [cand(genRow())],
      currentRows(),
      standards(),
      NOW,
      { domain: "rebar" },
    );
    expect(report.skippedExisting).toBe(1);
    const kept = rows.find((r) => r.remark === "人工行");
    if (!kept) throw new Error("原行丢失");
    expect(kept).toEqual(original);
  });

  it("同键已存在 draft → 同样 skip", () => {
    const rowsWithDraft = [
      genRow({ verification_status: "draft", sort_order: 300, remark: "在库草稿" }),
    ];
    const { report } = runTechReqPipeline(
      [cand(genRow())],
      rowsWithDraft,
      standards(),
      NOW,
      { domain: "rebar" },
    );
    expect(report.skippedExisting).toBe(1);
    expect(report.acceptedNew).toBe(0);
  });

  it("新键 append：sort_order=max+10、verified、时间戳=now、限值已回填", () => {
    const { rows, report } = runTechReqPipeline(
      [cand(genRow({ brand: "HRB500" }))],
      currentRows(),
      standards(),
      NOW,
      { domain: "rebar" },
    );
    expect(report.acceptedNew).toBe(1);
    const appended = rows.find((r) => r.brand === "HRB500");
    if (!appended) throw new Error("append 行丢失");
    expect(appended.sort_order).toBe(265);
    expect(appended.verification_status).toBe("verified");
    expect(appended.created_at).toBe(NOW);
    expect(appended.updated_at).toBe(NOW);
    expect(appended.min_value).toBe(400);
  });

  it("多新键批内 append：sort_order 批内递增（265/275），不并列", () => {
    const { rows, report } = runTechReqPipeline(
      [cand(genRow({ brand: "HRB500" })), cand(genRow({ brand: "HRB600" }))],
      currentRows(),
      standards(),
      NOW,
      { domain: "rebar" },
    );
    expect(report.acceptedNew).toBe(2);
    const h500 = rows.find((r) => r.brand === "HRB500");
    const h600 = rows.find((r) => r.brand === "HRB600");
    if (!h500 || !h600) throw new Error("append 行丢失");
    expect(h500.sort_order).toBe(265);
    expect(h600.sort_order).toBe(275);
  });

  it("批内同键重复 candidate → 第二条 skip（append-only 批内不破）", () => {
    const { report } = runTechReqPipeline(
      [cand(genRow({ brand: "HRB500" })), cand(genRow({ brand: "HRB500" }))],
      currentRows(),
      standards(),
      NOW,
      { domain: "rebar" },
    );
    expect(report.acceptedNew).toBe(1);
    expect(report.skippedExisting).toBe(1);
  });

  // V020 收尾缺口（2026-11-15 批 R1 Task 3 人批修复）：4 键旧形状下 grade 变体行
  // 同键互吞（批 R1 首批真变体面 GB/T 20065-2016 dry-run 实证 acceptedNew=4 /
  // skippedExisting=16）——grade 进键后变体行各自成键，批内均 append。
  // 用例取 20065 candidates 真实形状：obj=OBJ-SP01-P2、brand/model/spec/sieve=''、
  // grade=PSB 级别真值。
  const psbRow = (grade: string, expression: string): TechReqSeedRow =>
    genRow({
      judgment_standard_code: "GB/T 20065-2016",
      brand: "",
      model: "",
      spec: "",
      grade,
      expression,
      remark: `PSB 变体行 ${grade}`,
    });

  it("grade 变体两行批内均 append（grade 在键内，不互吞）", () => {
    const { rows, report } = runTechReqPipeline(
      [cand(psbRow("PSB785", "≥785")), cand(psbRow("PSB930", "≥930"))],
      [],
      [],
      NOW,
      { domain: "rebar" },
    );
    expect(report.acceptedNew).toBe(2);
    expect(report.skippedExisting).toBe(0);
    expect(rows).toHaveLength(2);
    const g785 = rows.find((r) => r.grade === "PSB785");
    const g930 = rows.find((r) => r.grade === "PSB930");
    if (!g785 || !g930) throw new Error("grade 变体行丢失");
    expect(g785.verification_status).toBe("verified");
    expect(g930.verification_status).toBe("verified");
    expect(g785.sort_order).toBe(10);
    expect(g930.sort_order).toBe(20);
  });

  it("同 8 键已存在 → skip；仅 grade 不同的行 → append（grade 维度隔离）", () => {
    const seeded = psbRow("PSB785", "≥785");
    seeded.verification_status = "verified";
    seeded.min_value = 785;
    const { rows, report } = runTechReqPipeline(
      [cand(psbRow("PSB785", "≥785")), cand(psbRow("PSB930", "≥930"))],
      [seeded],
      [],
      NOW,
      { domain: "rebar" },
    );
    expect(report.acceptedNew).toBe(1);
    expect(report.skippedExisting).toBe(1);
    const appended = rows.find((r) => r.remark === "PSB 变体行 PSB930");
    if (!appended) throw new Error("PSB930 append 行丢失");
    expect(appended.min_value).toBe(930);
  });

  // V020（2026-11-15 方案 A 人批）：tech_req 变体列 DB 侧 NOT NULL DEFAULT ''——
  // pipeline append 行若携 null 变体列，seed:db upsert 显式 NULL 传参炸 NOT NULL
  // （buildUpsertSql undefined→null 显式传参，DEFAULT 不兜底）——写种子前 coerce。
  // 终审 Important #2：sieve 也在 coerce 面（契约 sieve: string|null 放宽后，
  // 携 null 的骨料域候选不再漏过——测试用 5 列全 null 灌入防覆盖面虚标）。
  it("append 行 5 变体列 null→'' coerce（写种子禁 null，NOT NULL PK 适配）", () => {
    const { rows, report } = runTechReqPipeline(
      [
        cand(
          genRow({
            brand: null,
            model: null,
            grade: null,
            spec: null,
            sieve: null,
            remark: "null变体append行",
          }),
        ),
      ],
      currentRows(),
      standards(),
      NOW,
      { domain: "rebar" },
    );
    expect(report.acceptedNew).toBe(1);
    const appended = rows.find((r) => r.remark === "null变体append行");
    if (!appended) throw new Error("append 行丢失");
    expect(appended.brand).toBe("");
    expect(appended.model).toBe("");
    expect(appended.grade).toBe("");
    expect(appended.spec).toBe("");
    expect(appended.sieve).toBe("");
  });
});

describe("runTechReqPipeline · 端到端", () => {
  it("1 新键 HIGH + 1 同键已存在 + 1 superseded 标准 → report 逐字段", () => {
    const { rows, report } = runTechReqPipeline(
      [cand(genRow({ brand: "HRB500" })), cand(genRow())],
      currentRows(),
      standards(),
      NOW,
      { domain: "rebar" },
    );
    expect(report.acceptedNew).toBe(1);
    expect(report.skippedExisting).toBe(1);
    expect(report.medCount).toBe(0);
    expect(report.retired).toBe(2);
    expect(report.rejected).toEqual([]);
    expect(rows).toHaveLength(6);
    const appended = rows.find((r) => r.brand === "HRB500");
    if (!appended) throw new Error("append 行丢失");
    expect(appended.sort_order).toBe(265);
  });
});
