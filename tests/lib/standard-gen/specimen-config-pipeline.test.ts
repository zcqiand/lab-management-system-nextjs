import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  runSpecimenConfigGate,
  type SpecimenDictEntry,
  type SpecimenDictSeedRow,
  type SpecimenFieldDef,
  type SpecimenInterfaceEntry,
  type SpecimenLinkEntry,
  type SpecimenLinkSeedRow,
  type SpecimenManifest,
  type SpecimenSeedRow,
} from "@/lib/standard-gen/specimen-config-gate";
import { runSpecimenConfigPipeline } from "@/lib/standard-gen/specimen-config-pipeline";

// 样品界面配置生成面管线（spec §3b/§4/§4b；plan Task 2）：
// 消费 Task 1 gate 规范形（禁消费原始 manifest 二次判 source——Pre-flight 裁定）。
// interface 版本感知回放（param 支同构：无现行→v1 append / config+name+description
// 深等→skip / 有差→version+1 原位替换+superseded 差异表，批内同 code 后到弃先到）。
// links 无 version：现行行改挂=update 原位替换（created_at 保留），新挂=append。
// 字典三态：码不存在→append（构词码 BR|GR|MO|SP-<obj>-<name>，撞码 -2 起递增探测）/
// 等值→skip / 有差→原位 update；裸名码兼容（补全行 code=裸名）→ 补全行收敛通道
// （update 覆写 name 去「（seed 补全）」后缀、remark 清空、sort_order 落正供值，
// 不触发 sort_order 旗标）；明列才 update——清单未列的现行行原样保留。
// sort_order 旗标：非补全行 sort_order 被改写 → 差异表旗标（清单重排现行排序）。

const NOW = "2026-11-14T00:00:00Z";

const field = (over: Partial<SpecimenFieldDef> = {}): SpecimenFieldDef => ({
  field: "qualityCertNo",
  label: "质保单编号",
  type: "input",
  source: "质保单",
  ...over,
});

const iface = (over: Partial<SpecimenInterfaceEntry> = {}): SpecimenInterfaceEntry => ({
  code: "sri-rebar-mech",
  name: "钢筋原材样品扩展属性",
  description: "RN-102-1 钢筋力学性能样品扩展属性：质保单编号。",
  fields: [field()],
  ...over,
});

const link = (over: Partial<SpecimenLinkEntry> = {}): SpecimenLinkEntry => ({
  report_name_code: "RN-102-1",
  report_name_interface_code: "sri-rebar-mech",
  ...over,
});

const dictEntry = (over: Partial<SpecimenDictEntry> = {}): SpecimenDictEntry => ({
  inspection_object_code: "OBJ-SP01-P5",
  name: "42.5",
  sort_order: 3,
  source: "GB 175 强度等级",
  ...over,
});

const manifest = (over: Partial<SpecimenManifest> = {}): SpecimenManifest => ({
  interfaces: [iface()],
  links: [link()],
  dictionaries: { grades: [dictEntry()] },
  ...over,
});

const seedBundle = (over: Partial<Parameters<typeof runSpecimenConfigGate>[1]> = {}) =>
  ({
    interfaces: [],
    links: [],
    reportNameCodes: ["RN-102-1", "RN-102-2"],
    objectCodes: ["OBJ-SP01-P1", "OBJ-SP01-P5"],
    dictionaries: { brands: [], grades: [], models: [], specs: [] },
    ...over,
  }) as Parameters<typeof runSpecimenConfigGate>[1];

/** gate → enabled（管线只消费规范形） */
function gateEnabled(m: SpecimenManifest) {
  const g = runSpecimenConfigGate(m, seedBundle());
  if (g.rejected.length > 0) {
    throw new Error("测试夹具拒收: " + JSON.stringify(g.rejected));
  }
  return g.enabled;
}

const ifaceRow = (
  over: Partial<SpecimenSeedRow> & { code: string },
): SpecimenSeedRow => ({
  name: "钢筋原材样品扩展属性",
  description: "RN-102-1 钢筋力学性能样品扩展属性：质保单编号。",
  version: 1,
  config: { fields: [{ field: "qualityCertNo", label: "质保单编号", type: "input" }] },
  created_at: "2026-11-10T00:00:00Z",
  updated_at: "2026-11-10T00:00:00Z",
  ...over,
});

const linkRow = (rn: string, ic: string): SpecimenLinkSeedRow => ({
  report_name_code: rn,
  report_name_interface_code: ic,
  created_at: "2026-11-10T00:00:00Z",
  updated_at: "2026-11-10T00:00:00Z",
});

const dictRow = (
  over: Partial<SpecimenDictSeedRow> & { code: string },
): SpecimenDictSeedRow => ({
  inspection_object_code: "OBJ-SP01-P5",
  name: "42.5",
  remark: "",
  sort_order: 3,
  created_at: "2026-11-10T00:00:00Z",
  updated_at: "2026-11-10T00:00:00Z",
  ...over,
});

describe("runSpecimenConfigPipeline interfaces（版本感知回放）", () => {
  it("①回放幂等钉子：现行行进→全 skip、rows 零翻动", () => {
    const current = [ifaceRow({ code: "sri-rebar-mech" })];
    const r = runSpecimenConfigPipeline(
      gateEnabled(manifest()),
      { interfaces: current, links: [], dictionaries: emptyDicts() },
      NOW,
    );
    expect(r.report.interfaces.skippedExisting).toBe(1);
    expect(r.report.interfaces.acceptedNew).toBe(0);
    expect(r.report.interfaces.superseded).toHaveLength(0);
    expect(r.interfaces).toEqual(current);
  });

  it("②append：新 code → v1 行，created/updated=now", () => {
    const r = runSpecimenConfigPipeline(
      gateEnabled(
        manifest({ interfaces: [iface({ code: "sri-new-domain" })], links: [] }),
      ),
      { interfaces: [], links: [], dictionaries: emptyDicts() },
      NOW,
    );
    expect(r.report.interfaces.acceptedNew).toBe(1);
    const row = r.interfaces.find((x) => x.code === "sri-new-domain");
    if (!row) throw new Error("append 行缺失");
    expect(row.version).toBe(1);
    expect(row.created_at).toBe(NOW);
    expect(row.updated_at).toBe(NOW);
  });

  it("③version+1：改 fields → superseded + 原位替换（created_at 保留、updated_at=now）", () => {
    const current = [ifaceRow({ code: "sri-rebar-mech" })];
    const m = manifest({
      interfaces: [
        iface({
          fields: [
            field(),
            field({
              field: "curingCondition",
              label: "养护条件",
              type: "select",
              options: ["自然养护", "蒸汽养护"],
              defaultValue: "自然养护",
              source: "养护台账",
            }),
          ],
        }),
      ],
    });
    const r = runSpecimenConfigPipeline(
      gateEnabled(m),
      { interfaces: current, links: [], dictionaries: emptyDicts() },
      NOW,
    );
    expect(r.report.interfaces.superseded).toHaveLength(1);
    const d = r.report.interfaces.superseded[0];
    if (!d) throw new Error("superseded 缺失");
    expect(d.code).toBe("sri-rebar-mech");
    expect(d.fromVersion).toBe(1);
    expect(d.toVersion).toBe(2);
    const row = r.interfaces[0];
    if (!row) throw new Error("rows[0] 缺失");
    expect(row.version).toBe(2);
    expect(row.created_at).toBe("2026-11-10T00:00:00Z");
    expect(row.updated_at).toBe(NOW);
  });
});

describe("runSpecimenConfigPipeline links（无 version：append/update/skip）", () => {
  it("④新挂 append（created/updated=now）+ 等值 skip", () => {
    const current = [linkRow("RN-102-1", "sri-rebar-mech")];
    const m = manifest({
      links: [
        link(),
        link({
          report_name_code: "RN-102-2",
          report_name_interface_code: "sri-rebar-mech",
        }),
      ],
    });
    const r = runSpecimenConfigPipeline(
      gateEnabled(m),
      { interfaces: [], links: current, dictionaries: emptyDicts() },
      NOW,
    );
    expect(r.report.links.appended).toBe(1);
    expect(r.report.links.skipped).toBe(1);
    const added = r.links.find((x) => x.report_name_code === "RN-102-2");
    if (!added) throw new Error("append link 缺失");
    expect(added.created_at).toBe(NOW);
    expect(added.updated_at).toBe(NOW);
  });

  it("⑤现行行改挂=update 原位替换（created_at 保留、updated_at=now）非拒收", () => {
    const current = [linkRow("RN-102-2", "sri-mech-joint")];
    const m = manifest({
      links: [
        link({
          report_name_code: "RN-102-2",
          report_name_interface_code: "sri-rebar-mech",
        }),
      ],
    });
    const r = runSpecimenConfigPipeline(
      gateEnabled(m),
      { interfaces: [], links: current, dictionaries: emptyDicts() },
      NOW,
    );
    expect(r.report.links.updated).toBe(1);
    const row = r.links[0];
    if (!row) throw new Error("links[0] 缺失");
    expect(row.report_name_interface_code).toBe("sri-rebar-mech");
    expect(row.created_at).toBe("2026-11-10T00:00:00Z");
    expect(row.updated_at).toBe(NOW);
  });
});

describe("runSpecimenConfigPipeline 字典三态（append/skip/update）", () => {
  it("⑥append（构词码）+ skip（等值）+ sort_order 旗标（非补全行重排）", () => {
    const current = [
      dictRow({ code: "GR-OBJ-SP01-P5-42.5" }),
      dictRow({ code: "GR-OBJ-SP01-P5-C35", name: "C35", sort_order: 7 }),
    ];
    const m = manifest({
      dictionaries: {
        grades: [
          dictEntry(),
          dictEntry({ name: "C35", sort_order: 9, source: "GB/T 50081 分级" }),
          dictEntry({ name: "C40", sort_order: 4, source: "GB/T 50081 分级" }),
        ],
      },
    });
    const r = runSpecimenConfigPipeline(
      gateEnabled(m),
      { interfaces: [], links: [], dictionaries: { ...emptyDicts(), grades: current } },
      NOW,
    );
    expect(r.report.dicts.appended).toBe(1);
    expect(r.report.dicts.skipped).toBe(1);
    expect(r.report.dicts.updated).toHaveLength(1);
    // append 构词码 = GR-<obj>-<name>
    const appended = r.dictionaries.grades.find((x) => x.name === "C40");
    if (!appended) throw new Error("append 行缺失");
    expect(appended.code).toBe("GR-OBJ-SP01-P5-C40");
    expect(appended.remark).toBe("");
    expect(appended.created_at).toBe(NOW);
    // 非补全行 sort_order 改写 → 旗标
    expect(r.report.dicts.sortOrderFlags).toHaveLength(1);
    const flag = r.report.dicts.sortOrderFlags[0];
    if (!flag) throw new Error("旗标缺失");
    expect(flag.table).toBe("grades");
    expect(flag.code).toBe("GR-OBJ-SP01-P5-C35");
    expect(flag.from).toBe(7);
    expect(flag.to).toBe(9);
  });

  it("⑥b撞码探测：构词码被异 object 行占用 → append 落 -2（终审 Important 封面）", () => {
    // 撞码路径：同 code 已被其它 object 占用（find 按 object+code 匹配不中，
    // append 时 existing 探测 -2 起递增）。同名跨 object 撞码产出码形在此钉死。
    const current = [
      dictRow({ code: "GR-OBJ-SP01-P5-C40", inspection_object_code: "OBJ-SP01-P4" }),
    ];
    const m = manifest({
      dictionaries: {
        grades: [dictEntry({ name: "C40", sort_order: 4, source: "GB/T 50081 分级" })],
      },
    });
    const r = runSpecimenConfigPipeline(
      gateEnabled(m),
      { interfaces: [], links: [], dictionaries: { ...emptyDicts(), grades: current } },
      NOW,
    );
    expect(r.report.dicts.appended).toBe(1);
    const appended = r.dictionaries.grades.find(
      (x) => x.name === "C40" && x.inspection_object_code === "OBJ-SP01-P5",
    );
    if (!appended) throw new Error("append 行缺失");
    expect(appended.code).toBe("GR-OBJ-SP01-P5-C40-2");
  });

  it("⑦裸名码兼容：补全行（code=裸名）收敛 update——name 去后缀、remark 清空、sort 落正供值、零旗标", () => {
    const current = [
      dictRow({
        code: "C30",
        name: "C30（seed 补全）",
        remark: "seed-db：tech-req/calc-rule FK 引用但码表缺失，灌库时合成",
        sort_order: 9999,
      }),
    ];
    const m = manifest({
      dictionaries: {
        grades: [dictEntry({ name: "C30", sort_order: 1, source: "GB/T 50081 分级" })],
      },
    });
    const r = runSpecimenConfigPipeline(
      gateEnabled(m),
      { interfaces: [], links: [], dictionaries: { ...emptyDicts(), grades: current } },
      NOW,
    );
    expect(r.report.dicts.updated).toHaveLength(1);
    expect(r.report.dicts.sortOrderFlags).toHaveLength(0);
    const row = r.dictionaries.grades[0];
    if (!row) throw new Error("grades[0] 缺失");
    expect(row.code).toBe("C30");
    expect(row.name).toBe("C30");
    expect(row.remark).toBe("");
    expect(row.sort_order).toBe(1);
    expect(row.created_at).toBe("2026-11-10T00:00:00Z");
    expect(row.updated_at).toBe(NOW);
  });

  it("⑧明列才 update：清单未列的补全行原样保留", () => {
    const backfill = dictRow({
      code: "P·O 42.5",
      name: "P·O 42.5（seed 补全）",
      remark: "seed-db：tech-req/calc-rule FK 引用但码表缺失，灌库时合成",
      sort_order: 9999,
    });
    const current = [backfill];
    const r = runSpecimenConfigPipeline(
      gateEnabled(manifest({ dictionaries: {} })),
      { interfaces: [], links: [], dictionaries: { ...emptyDicts(), grades: current } },
      NOW,
    );
    expect(r.dictionaries.grades).toEqual([backfill]);
    expect(r.report.dicts.updated).toHaveLength(0);
    expect(r.report.dicts.skipped).toBe(0);
  });
});

describe("runSpecimenConfigPipeline 纯度", () => {
  it("⑨干跑零写盘：管线跑前后 shared 字典种子文件字节不变", () => {
    const p = resolve(
      process.cwd(),
      "..",
      "lab-management-system-shared",
      "seeds",
      "inspection_grades.json",
    );
    const before = readFileSync(p);
    runSpecimenConfigPipeline(
      gateEnabled(
        manifest({ interfaces: [], links: [], dictionaries: { grades: [dictEntry()] } }),
      ),
      { interfaces: [], links: [], dictionaries: emptyDicts() },
      NOW,
    );
    const after = readFileSync(p);
    expect(Buffer.compare(before, after)).toBe(0);
  });
});

function emptyDicts(): {
  brands: SpecimenDictSeedRow[];
  grades: SpecimenDictSeedRow[];
  models: SpecimenDictSeedRow[];
  specs: SpecimenDictSeedRow[];
} {
  return { brands: [], grades: [], models: [], specs: [] };
}
