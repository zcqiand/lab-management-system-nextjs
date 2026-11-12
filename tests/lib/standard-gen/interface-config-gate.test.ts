import { describe, expect, it } from "vitest";
import {
  diffAgainstCurated,
  engineCheckConfig,
  runInterfaceConfigGate,
  runInterfaceConfigPipeline,
  type InterfaceCandidate,
  type InterfaceSeedRow,
} from "@/lib/standard-gen/interface-config-gate";

// 批C Task 8：P3 界面 config 门（溯源→置信→TERM_UNMAPPED→引擎门）+ 逐键差异表 + append-only。
const NOW = "2026-11-12T10:00:00+08:00";

const cand = (over: Partial<InterfaceCandidate> = {}): InterfaceCandidate => ({
  parameterCode: "IP-0086",
  standardCode: "GB/T 228.1-2021",
  interfaceCode: "rebar-mech-tensile",
  templateKey: "steel_tensile",
  label: "抗拉强度测定",
  specimenCount: 2,
  rows: 2,
  highlightMin: 540,
  loadsLabel: "最大力",
  terms: [
    { term: "最大力", clause: "表6", sourcePage: 10, sourceHash: "c645c4a848ee34ae" },
  ],
  confidence: "HIGH",
  evidence: "表6 锚",
  ...over,
});

const seedRow = (over: Partial<InterfaceSeedRow> = {}): InterfaceSeedRow => ({
  code: "rebar-mech-tensile",
  name: "抗拉强度测定",
  description: "现行人工卡",
  config: {
    fields: [
      {
        field: "strengthTable",
        type: "table",
        rows: 2,
        columns: [{ field: "loads", label: "最大力 (kN)", mode: "input" }],
      },
    ],
  },
  version: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...over,
});

const OPTS = { allowedFormulaKeys: ["Rm", "ReH", "ReH_spec", "Fm", "d"] };

function firstRejection(result: { rejected: { reason: string; detail: string }[] }) {
  const rej = result.rejected[0];
  if (!rej) throw new Error("预期拒收缺失");
  return rej;
}

describe("runInterfaceConfigGate（批C Task 8）", () => {
  it("① terms 含字典外术语（弯心直径）→ TERM_UNMAPPED 且 detail 含术语", () => {
    const result = runInterfaceConfigGate(
      [
        cand({
          terms: [{ term: "弯心直径", clause: "表6", sourcePage: 10, sourceHash: "h" }],
        }),
      ],
      [],
      OPTS,
    );
    expect(result.enabled).toHaveLength(0);
    const rej = firstRejection(result);
    expect(rej.reason).toBe("TERM_UNMAPPED");
    expect(rej.detail).toContain("弯心直径");
  });

  it("② 溯源缺页（sourcePage 缺）→ PROVENANCE_INCOMPLETE", () => {
    const result = runInterfaceConfigGate(
      [
        cand({
          terms: [
            {
              term: "最大力",
              clause: "表6",
              sourcePage: undefined as unknown as number,
              sourceHash: "h",
            },
          ],
        }),
      ],
      [],
      OPTS,
    );
    expect(firstRejection(result).reason).toBe("PROVENANCE_INCOMPLETE");
  });

  it("②b LOW 拒 / MED 过门 medCount=1", () => {
    expect(
      firstRejection(runInterfaceConfigGate([cand({ confidence: "LOW" })], [], OPTS))
        .reason,
    ).toBe("CONFIDENCE_LOW");
    const med = runInterfaceConfigGate([cand({ confidence: "MED" })], [], OPTS);
    expect(med.enabled).toHaveLength(1);
    expect(med.medCount).toBe(1);
  });

  it("②c config 内 formula 字符串语法坏 → ENGINE_INVALID（经 engineCheckConfig——八族现行模板无 formula 列，Ruling：引擎门在 collector 级测，formula 族模板落地后补门级用例）", () => {
    const failure = engineCheckConfig(
      { computed: [{ field: "x", formula: "Rm +" }] },
      OPTS.allowedFormulaKeys,
    );
    expect(failure).not.toBeNull();
    expect(failure).toContain("Rm");
    expect(engineCheckConfig({ a: 1 }, OPTS.allowedFormulaKeys)).toBeNull();
  });

  it("②d 合法 candidate → enabled 且含 code/name/description/config/version/terms", () => {
    const result = runInterfaceConfigGate([cand()], [], OPTS);
    expect(result.rejected).toHaveLength(0);
    expect(result.enabled).toHaveLength(1);
    const item = result.enabled[0];
    if (!item) throw new Error("enabled 行缺失");
    expect(item.code).toBe("rebar-mech-tensile");
    expect(item.name).toBe("抗拉强度测定");
    expect(item.version).toBe(1);
    expect(item.config).toBeDefined();
    expect(item.terms).toHaveLength(1);
  });
});

describe("diffAgainstCurated（批C Task 8）", () => {
  it("③ 深嵌套差两键 → 两条 entry 路径正确", () => {
    const curated = {
      fields: [{ rows: 2, columns: [{ label: "旧label" }] }],
      params: { diameter: 22 },
    };
    const generated = {
      fields: [{ rows: 3, columns: [{ label: "旧label" }] }],
      params: { diameter: 22 },
      extra: 1,
    };
    const entries = diffAgainstCurated(generated, curated);
    expect(entries).toHaveLength(2);
    expect(entries[0]?.path).toBe("fields[0].rows");
    expect(entries[0]?.generated).toBe(3);
    expect(entries[0]?.curated).toBe(2);
    expect(entries[1]?.path).toBe("extra");
  });

  it("③b 全等 → []", () => {
    const cfg = { a: [1, { b: "x" }], c: null };
    expect(diffAgainstCurated(cfg, JSON.parse(JSON.stringify(cfg)))).toEqual([]);
  });
});

describe("runInterfaceConfigPipeline（批C Task 8）", () => {
  it("④ 同 code+version 已存在 → skip + diffs 落 report 且原行逐键不动", () => {
    const existing = seedRow();
    const result = runInterfaceConfigPipeline([cand()], [existing], OPTS, NOW);
    expect(result.report.skippedExisting).toBe(1);
    expect(result.report.acceptedNew).toBe(0);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toEqual(existing);
    const diffRow = result.report.diffs.find((d) => d.code === "rebar-mech-tensile");
    expect(diffRow).toBeDefined();
    expect(diffRow?.entries.length).toBeGreaterThan(0);
  });

  it("④b 新键 → append version=1 + 时间戳=now", () => {
    const fresh = cand({
      interfaceCode: "rebar-welding-tensile",
      label: "焊接抗拉强度测定",
    });
    const result = runInterfaceConfigPipeline([fresh], [seedRow()], OPTS, NOW);
    expect(result.report.acceptedNew).toBe(1);
    expect(result.rows).toHaveLength(2);
    const appended = result.rows[1];
    if (!appended) throw new Error("append 行缺失");
    expect(appended.code).toBe("rebar-welding-tensile");
    expect(appended.version).toBe(1);
    expect(appended.name).toBe("焊接抗拉强度测定");
    expect(appended.created_at).toBe(NOW);
    expect(appended.updated_at).toBe(NOW);
  });

  it("⑤ 端到端：1 新键 HIGH + 1 同键已存在 → report 逐字段", () => {
    const existing = seedRow({ code: "rebar-bend" });
    const candidates = [
      cand({ interfaceCode: "rebar-mech-tensile" }),
      cand({
        interfaceCode: "rebar-bend",
        templateKey: "rebar_bend",
        label: "弯曲性能",
        options: ["无裂纹", "裂纹"],
      }),
    ];
    const result = runInterfaceConfigPipeline(candidates, [existing], OPTS, NOW);
    expect(result.report.acceptedNew).toBe(1);
    expect(result.report.skippedExisting).toBe(1);
    expect(result.report.medCount).toBe(0);
    expect(result.report.rejected).toHaveLength(0);
    expect(result.report.diffs).toHaveLength(1);
    expect(result.rows).toHaveLength(2);
  });

  it("⑤b 批内同 interfaceCode 两条 candidate → 第二条 skip（预去重，Task 5 Ruling 落实）", () => {
    const result = runInterfaceConfigPipeline([cand(), cand()], [], OPTS, NOW);
    expect(result.report.acceptedNew).toBe(1);
    expect(result.report.skippedExisting).toBe(1);
    expect(result.rows).toHaveLength(1);
  });
});
