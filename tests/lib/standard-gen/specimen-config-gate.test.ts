import { describe, expect, it } from "vitest";
import {
  runSpecimenConfigGate,
  writeBlockReason,
  type SpecimenDictEntry,
  type SpecimenFieldDef,
  type SpecimenInterfaceEntry,
  type SpecimenLinkEntry,
  type SpecimenManifest,
} from "@/lib/standard-gen/specimen-config-gate";

// 样品界面配置生成面门（spec 2026-11-14-specimen-config-generation-design §3/§3b）：
// 清单供货六门（溯源/schema/边界/命名/单挂/FK 存在性）+ 字典四门（FK/溯源/重复/命名）
// + 深等口径（source 剥离不落种子、required 缺省=false 视同）。
// Ruling（builder check 落稿）：现行行改挂非 LINK_CONFLICT（links 无 supersede，
// 管线 update）；manifest 内部同 RN 双挂才是拒收。字典 (object,name) 命中现行行
// 非拒收（管线 skip/update 走幂等），manifest 内部重复才拒。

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
  inspection_object_code: "OBJ-SP01-P1",
  name: "某厂",
  sort_order: 1,
  source: "厂家名录",
  ...over,
});

const manifest = (over: Partial<SpecimenManifest> = {}): SpecimenManifest => ({
  interfaces: [iface()],
  links: [link()],
  dictionaries: { brands: [dictEntry()] },
  ...over,
});

/** 门输入的种子侧 bundle（现行行/FK 码集，纯函数零 IO） */
const seedBundle = (over: Partial<Parameters<typeof runSpecimenConfigGate>[1]> = {}) =>
  ({
    interfaces: [],
    links: [],
    reportNameCodes: ["RN-102-1"],
    objectCodes: ["OBJ-SP01-P1"],
    dictionaries: { brands: [], grades: [], models: [], specs: [] },
    ...over,
  }) as ReturnType<typeof runSpecimenConfigGate> extends never
    ? never
    : Parameters<typeof runSpecimenConfigGate>[1];

function firstRejection(result: { rejected: { reason: string; detail: string }[] }) {
  const rej = result.rejected[0];
  if (!rej) throw new Error("预期拒收缺失");
  return rej;
}

describe("runSpecimenConfigGate 正常面", () => {
  it("①合法清单全过门：enabled 含规范形（source 剥离、required=false 不落键）", () => {
    const m = manifest({
      interfaces: [
        iface({
          fields: [
            field(),
            field({
              field: "curingCondition",
              label: "养护条件",
              type: "select",
              required: false,
              options: ["自然养护", "蒸汽养护"],
              defaultValue: "自然养护",
              source: "养护台账",
            }),
          ],
        }),
      ],
      links: [
        link(),
        link({
          report_name_code: "RN-102-2",
          report_name_interface_code: "sri-rebar-mech",
        }),
      ],
      dictionaries: {
        brands: [dictEntry()],
        grades: [dictEntry({ name: "C30", sort_order: 2, source: "GB/T 50081 分级" })],
        models: [],
        specs: [],
      },
    });
    const result = runSpecimenConfigGate(
      m,
      seedBundle({ reportNameCodes: ["RN-102-1", "RN-102-2"] }),
    );
    expect(result.rejected).toHaveLength(0);
    expect(result.enabled.interfaces).toHaveLength(1);
    const normalized = result.enabled.interfaces[0];
    if (!normalized) throw new Error("enabled 缺失");
    // source 剥离：规范化形不含 source 键
    expect(JSON.stringify(normalized.config)).not.toContain("source");
    // required=false 视同缺省：不落 required 键（回放基线全 skip 的深等前提）
    expect(JSON.stringify(normalized.config)).not.toContain("required");
    // select defaultValue 保留
    const fields = (
      normalized.config as { fields: { field: string; defaultValue?: string }[] }
    ).fields;
    expect(fields[1]?.defaultValue).toBe("自然养护");
    // links 一 interface 多 RN 挂接合法（多对一）
    expect(result.enabled.links).toHaveLength(2);
    // 字典四表分箱
    expect(result.enabled.dictionaries.brands).toHaveLength(1);
    expect(result.enabled.dictionaries.grades).toHaveLength(1);
  });

  it("②深等口径钉子：规范化形与现行 sri 种子行 config 全等（回放基线 skip 的前提）", () => {
    // 现行种子形状（shared/seeds/inspection_report_name_interfaces.json sri-rebar-mech）
    const currentConfig = {
      fields: [{ field: "qualityCertNo", label: "质保单编号", type: "input" }],
    };
    const m = manifest();
    const result = runSpecimenConfigGate(m, seedBundle());
    const normalized = result.enabled.interfaces[0];
    if (!normalized) throw new Error("enabled 缺失");
    expect(normalized.config).toEqual(currentConfig);
  });
});

describe("runSpecimenConfigGate 六门反例", () => {
  it("③溯源门：field.source 缺失 → SPECIMEN_SOURCE_MISSING", () => {
    const bad = field({ source: "" });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(result.enabled.interfaces).toHaveLength(0);
    expect(firstRejection(result).reason).toBe("SPECIMEN_SOURCE_MISSING");
  });

  it("④schema 门：select options 空数组 → SPECIMEN_SCHEMA_INVALID", () => {
    const bad = field({ type: "select", options: [], source: "焊工证" });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_SCHEMA_INVALID");
  });

  it("⑤schema 门：defaultValue 落在 input → SPECIMEN_SCHEMA_INVALID（仅 select）", () => {
    const bad = field({ defaultValue: "x" });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_SCHEMA_INVALID");
  });

  it("⑥schema 门：select defaultValue ∉ options → SPECIMEN_SCHEMA_INVALID", () => {
    const bad = field({
      type: "select",
      options: ["自然养护"],
      defaultValue: "蒸汽养护",
      source: "养护台账",
    });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_SCHEMA_INVALID");
  });

  it("⑦schema 门：required 非布尔 → SPECIMEN_SCHEMA_INVALID", () => {
    const bad = field({ required: "yes" as unknown as boolean });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_SCHEMA_INVALID");
  });

  it("⑧schema 门：interface 内 field 键重复 → SPECIMEN_SCHEMA_INVALID", () => {
    const result = runSpecimenConfigGate(
      manifest({
        interfaces: [iface({ fields: [field(), field({ label: "重复键" })] })],
      }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_SCHEMA_INVALID");
  });

  it("⑨schema 门：type 四枚举外 → SPECIMEN_SCHEMA_INVALID", () => {
    const bad = field({ type: "date" as SpecimenFieldDef["type"] });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_SCHEMA_INVALID");
  });

  it("⑩边界门：样品事实键黑名单 sampleModel → SPECIMEN_BOUNDARY_INVALID", () => {
    const bad = field({ field: "sampleModel" });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_BOUNDARY_INVALID");
  });

  it("⑪边界门：field 对象带 formula 键 → SPECIMEN_BOUNDARY_INVALID（纯采集面）", () => {
    const bad = { ...field(), formula: "Rm=F/A" } as unknown as SpecimenFieldDef;
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_BOUNDARY_INVALID");
  });

  it("⑫命名门：code 非 sri- 构词 → SPECIMEN_CODE_INVALID", () => {
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ code: "SRI-Bad.Code" })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_CODE_INVALID");
  });

  it("⑬命名门：field 非 camelCase → SPECIMEN_CODE_INVALID", () => {
    const bad = field({ field: "QualityCertNo" });
    const result = runSpecimenConfigGate(
      manifest({ interfaces: [iface({ fields: [bad] })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_CODE_INVALID");
  });

  it("⑭单挂门：manifest 内同 report_name_code 双挂 → SPECIMEN_LINK_CONFLICT", () => {
    const result = runSpecimenConfigGate(
      manifest({ links: [link(), link({ report_name_interface_code: "sri-welding" })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_LINK_CONFLICT");
  });

  it("⑮存在门：report_name_code 不在 report_names 种子 → SPECIMEN_LINK_TARGET_MISSING", () => {
    const result = runSpecimenConfigGate(
      manifest({ links: [link({ report_name_code: "RN-9999" })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_LINK_TARGET_MISSING");
  });

  it("⑯存在门：link 的 interface 码不在 manifest/现行行 → SPECIMEN_LINK_TARGET_MISSING", () => {
    const result = runSpecimenConfigGate(
      manifest({ links: [link({ report_name_interface_code: "sri-ghost" })] }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_LINK_TARGET_MISSING");
  });

  // 终审 Critical 修复：被拒 link/interface 不得泄漏进 enabled.links（否则 --write
  // 把 FK 违例行写进种子 SSOT——gate 拒收必须生效于输出，不只进报告）。
  it("⑯a拒收生效于输出：RN 不在种子 → enabled.links 为空（不泄漏）", () => {
    const result = runSpecimenConfigGate(
      manifest({ links: [link({ report_name_code: "RN-9999" })] }),
      seedBundle(),
    );
    expect(result.enabled.links).toHaveLength(0);
  });

  it("⑯b拒收生效于输出：interface 码不存在 → enabled.links 为空（不泄漏）", () => {
    const result = runSpecimenConfigGate(
      manifest({ links: [link({ report_name_interface_code: "sri-ghost" })] }),
      seedBundle(),
    );
    expect(result.enabled.links).toHaveLength(0);
  });

  it("⑯c拒收生效于输出：link 指向被门拒收的 manifest interface → enabled.links 为空", () => {
    // interface 因 field 缺 source 被拒，但其 code 仍在 manifest 内——
    // FK 门若只查 manifest 码集会放行；必须只认「过门」的 interface。
    const result = runSpecimenConfigGate(
      manifest({
        interfaces: [iface({ fields: [field({ source: "" })] })],
        links: [link()],
      }),
      seedBundle(),
    );
    expect(result.rejected.some((r) => r.reason.startsWith("SPECIMEN_"))).toBe(true);
    expect(result.enabled.links).toHaveLength(0);
  });
});

describe("writeBlockReason --write 机器牙（终审 Important 修复）", () => {
  it("存在拒收 → 给出阻断理由（含拒收条数）", () => {
    const gate = runSpecimenConfigGate(
      manifest({ links: [link({ report_name_code: "RN-9999" })] }),
      seedBundle(),
    );
    const reason = writeBlockReason(gate);
    expect(reason).not.toBeNull();
    expect(reason).toContain("1");
  });

  it("零拒收 → null（放行）", () => {
    const gate = runSpecimenConfigGate(manifest(), seedBundle());
    expect(writeBlockReason(gate)).toBeNull();
  });
});

describe("runSpecimenConfigGate 字典四门反例（§3b）", () => {
  it("⑰字典溯源门：dict 条目 source 空 → SPECIMEN_SOURCE_MISSING", () => {
    const result = runSpecimenConfigGate(
      manifest({ dictionaries: { brands: [dictEntry({ source: "" })] } }),
      seedBundle(),
    );
    expect(result.enabled.dictionaries.brands).toHaveLength(0);
    expect(firstRejection(result).reason).toBe("SPECIMEN_SOURCE_MISSING");
  });

  it("⑱字典存在门：inspection_object_code 不在 objects 种子 → SPECIMEN_DICT_TARGET_MISSING", () => {
    const result = runSpecimenConfigGate(
      manifest({
        dictionaries: { brands: [dictEntry({ inspection_object_code: "OBJ-GHOST" })] },
      }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_DICT_TARGET_MISSING");
  });

  it("⑲字典重复门：manifest 内同表同 (object,name) 重复 → SPECIMEN_DICT_DUP", () => {
    const result = runSpecimenConfigGate(
      manifest({
        dictionaries: {
          brands: [dictEntry({ sort_order: 1 }), dictEntry({ sort_order: 2 })],
        },
      }),
      seedBundle(),
    );
    expect(firstRejection(result).reason).toBe("SPECIMEN_DICT_DUP");
  });

  it("⑳字典 (object,name) 命中现行行 → 非拒收（管线 skip/update 幂等）", () => {
    const result = runSpecimenConfigGate(
      manifest({
        dictionaries: {
          brands: [dictEntry()],
        },
      }),
      seedBundle({
        dictionaries: {
          brands: [
            {
              code: "BR-OBJ-SP01-P1-1",
              inspection_object_code: "OBJ-SP01-P1",
              name: "某厂",
              remark: "",
              sort_order: 5,
              created_at: "t",
              updated_at: "t",
            },
          ],
          grades: [],
          models: [],
          specs: [],
        },
      }),
    );
    expect(result.rejected).toHaveLength(0);
    expect(result.enabled.dictionaries.brands).toHaveLength(1);
  });
});
