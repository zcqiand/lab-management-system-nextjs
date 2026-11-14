import { describe, expect, it } from "vitest";
import { loadSharedSeedRaw } from "../../helpers/shared-seeds";
import {
  diffAgainstCurated,
  engineCheckConfig,
  runInterfaceConfigGate,
  runInterfaceConfigPipeline,
  type InterfaceCandidate,
  type InterfaceSeedRow,
} from "@/lib/standard-gen/interface-config-gate";

// B1 Phase4 Task 13：锚切 shared/seeds 唯一源（src/seeds 镜像退役）。
const interfaceSeeds = loadSharedSeedRaw("inspection_param_interfaces");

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

const OPTS = {
  allowedFormulaKeys: ["Rm", "ReH", "ReH_spec", "Fm", "d"],
  domain: "rebar",
};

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

  it("②d 合法 candidate → enabled 且含 code/name/description/config/terms（version 由管线按现行版定，门只产 content）", () => {
    const result = runInterfaceConfigGate([cand()], [], OPTS);
    expect(result.rejected).toHaveLength(0);
    expect(result.enabled).toHaveLength(1);
    const item = result.enabled[0];
    if (!item) throw new Error("enabled 行缺失");
    expect(item.code).toBe("rebar-mech-tensile");
    expect(item.name).toBe("抗拉强度测定");
    expect("version" in item).toBe(false);
    expect(item.config).toBeDefined();
    expect(item.terms).toHaveLength(1);
  });

  // 批E Task 1（多域化首扫）：域参数化——TERM_UNMAPPED 查字典必须走显式 domain，
  // 禁默认兜底（2026-11-13 人裁：全域按序机械扫，域1=水泥）。
  it("②e opts 缺 domain → throw（fail-fast，禁静默回退 rebar）", () => {
    expect(() =>
      runInterfaceConfigGate([cand()], [], {
        allowedFormulaKeys: OPTS.allowedFormulaKeys,
      } as never),
    ).toThrow();
  });

  it("②f domain 无此域时 rebar 已知术语被拒 TERM_UNMAPPED（反证 lookup 走 opts.domain 而非硬编码 rebar）", () => {
    const result = runInterfaceConfigGate([cand()], [], {
      allowedFormulaKeys: OPTS.allowedFormulaKeys,
      domain: "nonexistent",
    });
    expect(result.enabled).toHaveLength(0);
    const rej = firstRejection(result);
    expect(rej.reason).toBe("TERM_UNMAPPED");
    expect(rej.detail).toContain("最大力");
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

describe("runInterfaceConfigPipeline · 版本感知回放（批D Task 3，裁定②）", () => {
  // 门产 content（无 version），管线按 code 查现行行定 version：
  // 无现行行 → v1 append；config 深等 → skip；有差异 → 换版 v+1（interface 无 status 列，
  // version 递进 = retireSuperseded 对应物，旧版随 +1 退位不留副本）。
  const assembledConfig = (): unknown => {
    const gate = runInterfaceConfigGate([cand()], [], OPTS);
    const cfg = gate.enabled[0]?.config;
    if (cfg === undefined) throw new Error("装配 config 缺失");
    return cfg;
  };

  it("① config 与现行行深度相等 → skip、现行行 version 不动、superseded 空", () => {
    // 真全等 fixture：description 亦同（gate 产 description=label；终审修复后
    // description 有差会正确判换版，不再静默 skip——见 ⑥b）
    const existing = seedRow({
      version: 3,
      config: assembledConfig(),
      description: "抗拉强度测定",
    });
    const result = runInterfaceConfigPipeline([cand()], [existing], OPTS, NOW);
    expect(result.report.skippedExisting).toBe(1);
    expect(result.report.acceptedNew).toBe(0);
    expect(result.report.superseded).toHaveLength(0);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toEqual(existing);
  });

  it("② config 有差异 → 换版 v2→v3：新行 version=现行+1、旧 version 号消失、时间戳语义（created 留 updated=now）", () => {
    const existing = seedRow({ version: 2 });
    const result = runInterfaceConfigPipeline([cand()], [existing], OPTS, NOW);
    expect(result.report.acceptedNew).toBe(0);
    expect(result.report.superseded).toHaveLength(1);
    const sup = result.report.superseded[0];
    if (!sup) throw new Error("superseded 缺失");
    expect(sup.code).toBe("rebar-mech-tensile");
    expect(sup.fromVersion).toBe(2);
    expect(sup.toVersion).toBe(3);
    const versions = result.rows
      .filter((r) => r.code === "rebar-mech-tensile")
      .map((r) => r.version);
    expect(versions).toEqual([3]);
    const row = result.rows[0];
    if (!row) throw new Error("换版行缺失");
    expect(row.created_at).toBe("2026-01-01T00:00:00Z");
    expect(row.updated_at).toBe(NOW);
    expect(row.config).not.toEqual(existing.config);
  });

  it("③ 全新 code → append version=1 + 时间戳=now（④b 承接）", () => {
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

  it("④ 不静默覆盖证明：superseded entries 逐键非空，报告可独立回答「v3→v4 改了什么」", () => {
    const existing = seedRow({
      version: 3,
      config: { fields: [{ rows: 9, columns: [] }] },
    });
    const result = runInterfaceConfigPipeline([cand()], [existing], OPTS, NOW);
    const sup = result.report.superseded[0];
    if (!sup) throw new Error("superseded 缺失");
    expect(sup.entries.length).toBeGreaterThan(0);
    for (const e of sup.entries) {
      expect(e.path.length).toBeGreaterThan(0);
      expect("generated" in e && "curated" in e).toBe(true);
    }
    expect(sup.toVersion).toBe(4);
  });

  it("⑤ 批内同 interfaceCode 两条 candidate → 后到弃、先到处理（预去重，Task 5 Ruling 承接）", () => {
    const existing = seedRow({ version: 2 });
    const result = runInterfaceConfigPipeline(
      [cand(), cand({ confidence: "MED" })],
      [existing],
      OPTS,
      NOW,
    );
    expect(result.report.acceptedNew).toBe(0);
    expect(result.report.superseded).toHaveLength(1);
    expect(result.report.skippedExisting).toBe(1);
    expect(result.report.medCount).toBe(1); // Ruling：medCount 在门层计数（gate 先于编排去重跑），后到弃不入行但已过门计数
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.version).toBe(3);
  });

  // 终审 Important 修复（批D fix pass）：换版替换行会写 name/description（源于
  // candidate.label），但 entries 只含 config 路径——人裁唯一输入的差异表看不见
  // 名称面翻向。差异表必须含 name/description 键；反向同理：config 深等但 label
  // 有差 → 亦有差异，走换版而非静默 skip。
  it("⑥ config 有差且 label 亦变 → entries 含 name/description 键，换版行 name 随 candidate", () => {
    const existing = seedRow({ version: 2 }); // name=抗拉强度测定 ≠ candidate label
    const result = runInterfaceConfigPipeline(
      [cand({ label: "钢筋抗拉强度测定" })],
      [existing],
      OPTS,
      NOW,
    );
    const sup = result.report.superseded[0];
    if (!sup) throw new Error("superseded 缺失");
    const paths = sup.entries.map((e) => e.path);
    expect(paths).toContain("name");
    const nameEntry = sup.entries.find((e) => e.path === "name");
    expect(nameEntry?.curated).toBe("抗拉强度测定");
    expect(nameEntry?.generated).toBe("钢筋抗拉强度测定");
    expect(result.rows[0]?.name).toBe("钢筋抗拉强度测定");
  });

  it("⑥b config 深等但 label 变 → 不再静默 skip：换版且 entries 含 name 键", () => {
    const existing = seedRow({ version: 1, config: assembledConfig() });
    const result = runInterfaceConfigPipeline(
      [cand({ label: "钢筋抗拉强度测定" })],
      [existing],
      OPTS,
      NOW,
    );
    expect(result.report.superseded).toHaveLength(1);
    const sup = result.report.superseded[0];
    if (!sup) throw new Error("superseded 缺失");
    expect(sup.entries.map((e) => e.path)).toContain("name");
    expect(result.rows[0]?.version).toBe(2);
    expect(result.rows[0]?.name).toBe("钢筋抗拉强度测定");
  });

  it("⑥c 全等（config 深等 + label/description 同）→ 仍 skip（不变式回归）", () => {
    const existing = seedRow({
      version: 1,
      config: assembledConfig(),
      description: "抗拉强度测定",
    });
    const result = runInterfaceConfigPipeline([cand()], [existing], OPTS, NOW);
    expect(result.report.skippedExisting).toBe(1);
    expect(result.report.superseded).toHaveLength(0);
    expect(result.rows[0]?.version).toBe(1);
  });
});

// name/description 槽位（批F Task 2，Ruling FT-1）：显式优先，回退链
// description ?? name ?? label——rebar 11 候选不供槽位，行为零变。
describe("cement 槽位（批F Task 2）", () => {
  const mk = (over: Partial<InterfaceCandidate>): InterfaceCandidate => ({
    parameterCode: "IP-0556",
    standardCode: "GB/T 17671-2021",
    interfaceCode: "cement-compress",
    templateKey: "cement_compress",
    label: "抗压强度",
    specimenCount: 6,
    terms: [{ term: "抗压强度", clause: "5.2.5", sourcePage: 1, sourceHash: "a" }],
    confidence: "HIGH",
    evidence: "测试",
    ...over,
  });
  const opts = { domain: "ce" };

  it("name/description 槽位：显式优先，回退链 description ?? name ?? label（rebar 零变）", () => {
    const full = runInterfaceConfigGate(
      [
        mk({
          name: "水泥胶砂抗压强度",
          description:
            "6 试件破坏荷载(kN) → 抗压强度(Rc=F/A) → ±10% 剔除均值 → 单项评定（GB/T 17671）",
        }),
      ],
      [],
      opts,
    );
    expect(full.enabled[0]!.name).toBe("水泥胶砂抗压强度");
    expect(full.enabled[0]!.description).toBe(
      "6 试件破坏荷载(kN) → 抗压强度(Rc=F/A) → ±10% 剔除均值 → 单项评定（GB/T 17671）",
    );
    const nameOnly = runInterfaceConfigGate([mk({ name: "水泥胶砂抗压强度" })], [], opts);
    expect(nameOnly.enabled[0]!.description).toBe("水泥胶砂抗压强度");
    const noSlots = runInterfaceConfigGate([mk({})], [], opts);
    expect(noSlots.enabled[0]!.name).toBe("抗压强度");
    expect(noSlots.enabled[0]!.description).toBe("抗压强度");
  });

  it("pipeline 干净 skip：config+name+description 三面深等 → skippedExisting（不进 superseded）", () => {
    const seedRows = interfaceSeeds as unknown as InterfaceSeedRow[];
    const curated = seedRows.find((r) => r.code === "cement-compress")!;
    const mkRow = (name: string, description: string): InterfaceCandidate => ({
      parameterCode: "IP-0556",
      standardCode: "GB/T 17671-2021",
      interfaceCode: "cement-compress",
      templateKey: "cement_compress",
      name,
      description,
      label: "抗压强度",
      specimenCount: 6,
      terms: [{ term: "抗压强度", clause: "5.2.5", sourcePage: 1, sourceHash: "a" }],
      confidence: "HIGH",
      evidence: "测试",
    });
    const ok = runInterfaceConfigPipeline(
      [mkRow(curated.name, curated.description)],
      seedRows,
      opts,
      "2026-11-13T00:00:00Z",
    );
    expect(ok.report.skippedExisting).toBe(1);
    expect(ok.report.acceptedNew).toBe(0);
    expect(ok.report.superseded).toEqual([]);
    const badDesc = runInterfaceConfigPipeline(
      [mkRow(curated.name, "描述不对")],
      seedRows,
      opts,
      "2026-11-13T00:00:00Z",
    );
    expect(badDesc.report.superseded).toHaveLength(1);
  });
});
