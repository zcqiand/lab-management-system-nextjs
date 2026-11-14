// 样品界面配置生成面 · 机械门（spec 2026-11-14-specimen-config-generation-design §3）。
// 清单供货（src/data/specimen-interface-manifest.json，人工维护，字段语义来源=业务
// 单据/标准实文出处）→ 六门（溯源/schema/边界/命名/单挂/FK 存在性）→ 规范形输出
// （source 剥离、required=false 视同缺省——回放基线全 skip 的深等前提）。
// 边界（spec §6）：禁语料抽取/禁语义字典/禁锚规则——样品支与参数支的唯一供货差异
// 钉死在此；本门是清单的形状门，不是从条文推导字段的抽取门。
// 纯函数，无 IO 无 env。
//
// 字典门（§3b，四张样品事实字典表）：FK 存在性 / 溯源 / manifest 内部重复三族；
// (object,name) 命中现行行非拒收（管线 skip/update 幂等）。links 无 supersede：
// 现行行改挂由管线整行替换，manifest 内部同 RN 双挂才拒（builder check 裁定）。

/** field 定义（清单形状；source 为清单侧溯源，gate 后剥离不落种子） */
export interface SpecimenFieldDef {
  field: string;
  label: string;
  type: "input" | "select" | "number" | "textarea";
  required?: boolean;
  options?: string[];
  tag?: string;
  defaultValue?: string;
  /** 业务单据/标准条款出处（禁幻觉字段机器牙；不入种子） */
  source: string;
}

export interface SpecimenInterfaceEntry {
  code: string;
  name: string;
  description: string;
  fields: SpecimenFieldDef[];
}

export interface SpecimenLinkEntry {
  report_name_code: string;
  report_name_interface_code: string;
}

export interface SpecimenDictEntry {
  inspection_object_code: string;
  name: string;
  sort_order: number;
  /** 溯源（厂家名录/质保单/产品标准分级…；不入种子） */
  source: string;
}

export interface SpecimenManifest {
  interfaces: SpecimenInterfaceEntry[];
  links: SpecimenLinkEntry[];
  dictionaries?: Partial<
    Record<"brands" | "grades" | "models" | "specs", SpecimenDictEntry[]>
  >;
}

/** shared/seeds 现行行形状（子集，深等对照用） */
export interface SpecimenSeedRow {
  code: string;
  name: string;
  description: string;
  config: unknown;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface SpecimenLinkSeedRow {
  report_name_code: string;
  report_name_interface_code: string;
  created_at: string;
  updated_at: string;
}

export interface SpecimenDictSeedRow {
  code: string;
  inspection_object_code: string;
  name: string;
  remark: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** 门输入的种子侧 bundle（现行行/FK 码集） */
export interface SpecimenSeedBundle {
  interfaces: SpecimenSeedRow[];
  links: SpecimenLinkSeedRow[];
  reportNameCodes: string[];
  objectCodes: string[];
  dictionaries: {
    brands: SpecimenDictSeedRow[];
    grades: SpecimenDictSeedRow[];
    models: SpecimenDictSeedRow[];
    specs: SpecimenDictSeedRow[];
  };
}

export type SpecimenRejectionReason =
  | "SPECIMEN_SOURCE_MISSING"
  | "SPECIMEN_SCHEMA_INVALID"
  | "SPECIMEN_BOUNDARY_INVALID"
  | "SPECIMEN_CODE_INVALID"
  | "SPECIMEN_LINK_CONFLICT"
  | "SPECIMEN_LINK_TARGET_MISSING"
  | "SPECIMEN_DICT_TARGET_MISSING"
  | "SPECIMEN_DICT_DUP";

export interface SpecimenRejection {
  key: string;
  reason: SpecimenRejectionReason;
  detail: string;
}

/** 规范化 interface（source 剥离后的落库形） */
export interface SpecimenNormalizedInterface {
  code: string;
  name: string;
  description: string;
  config: { fields: Record<string, unknown>[] };
}

export interface SpecimenNormalizedDictEntry {
  inspection_object_code: string;
  name: string;
  sort_order: number;
}

export interface SpecimenGateResult {
  enabled: {
    interfaces: SpecimenNormalizedInterface[];
    links: SpecimenLinkEntry[];
    dictionaries: {
      brands: SpecimenNormalizedDictEntry[];
      grades: SpecimenNormalizedDictEntry[];
      models: SpecimenNormalizedDictEntry[];
      specs: SpecimenNormalizedDictEntry[];
    };
  };
  rejected: SpecimenRejection[];
}

const FIELD_TYPES: readonly string[] = ["input", "select", "number", "textarea"];
/** field 对象允许键全集——出现键外键（formula/computed/…) 即边界违规（纯采集面） */
const FIELD_ALLOWED_KEYS: readonly string[] = [
  "field",
  "label",
  "type",
  "required",
  "options",
  "tag",
  "defaultValue",
  "source",
];
/** 样品事实键黑名单（spec §4-1：样品事实走 Sample 内建列，禁走 extFields） */
const FIELD_BLACKLIST: readonly string[] = [
  "sampleModel",
  "sampleGrade",
  "sampleBrand",
  "sampleSpec",
];
const SRI_CODE_RE = /^sri-[a-z0-9]+(-[a-z0-9]+)*$/;
const CAMEL_RE = /^[a-z][a-zA-Z0-9]*$/;
const DICT_TABLES = ["brands", "grades", "models", "specs"] as const;

/**
 * field → 落库形规范化：剥离 source；required 仅 true 落键（缺省/false 视同——
 * 现行种子行无 required 键，规范化必须与之深等，回放基线才能全 skip）。
 * 键序 field,label,type,required?,options?,tag?,defaultValue?（JSON 深等与键序无关，
 * 此序只为报告可读）。
 */
function normalizeField(f: SpecimenFieldDef): Record<string, unknown> {
  const out: Record<string, unknown> = {
    field: f.field,
    label: f.label,
    type: f.type,
  };
  if (f.required === true) out.required = true;
  if (f.options !== undefined) out.options = f.options;
  if (f.tag !== undefined) out.tag = f.tag;
  if (f.defaultValue !== undefined) out.defaultValue = f.defaultValue;
  return out;
}

/** 单 field 校验（返回拒收 reason+detail；合法 → null） */
function validateField(
  f: SpecimenFieldDef,
): { reason: SpecimenRejectionReason; detail: string } | null {
  if (typeof f.source !== "string" || f.source.trim() === "") {
    return {
      reason: "SPECIMEN_SOURCE_MISSING",
      detail: `field="${f.field}" source 缺失（业务单据/标准条款出处必填，禁幻觉字段）`,
    };
  }
  if (!CAMEL_RE.test(f.field)) {
    return {
      reason: "SPECIMEN_CODE_INVALID",
      detail: `field="${f.field}" 非 camelCase`,
    };
  }
  if (FIELD_BLACKLIST.includes(f.field)) {
    return {
      reason: "SPECIMEN_BOUNDARY_INVALID",
      detail: `field="${f.field}" 是样品事实键（黑名单）——样品事实走 Sample 内建列（spec §4-1）`,
    };
  }
  const unknownKeys = Object.keys(f).filter((k) => !FIELD_ALLOWED_KEYS.includes(k));
  if (unknownKeys.length > 0) {
    return {
      reason: "SPECIMEN_BOUNDARY_INVALID",
      detail: `field="${f.field}" 携带键外键 ${unknownKeys.join("/")}（纯采集面，禁 formula/computed 列）`,
    };
  }
  if (!FIELD_TYPES.includes(f.type)) {
    return {
      reason: "SPECIMEN_SCHEMA_INVALID",
      detail: `field="${f.field}" type="${String(f.type)}" 四枚举外（input/select/number/textarea）`,
    };
  }
  if (f.required !== undefined && typeof f.required !== "boolean") {
    return {
      reason: "SPECIMEN_SCHEMA_INVALID",
      detail: `field="${f.field}" required 非布尔（缺省=false 视同）`,
    };
  }
  if (f.type === "select") {
    if (!Array.isArray(f.options) || f.options.length === 0) {
      return {
        reason: "SPECIMEN_SCHEMA_INVALID",
        detail: `field="${f.field}" select options 必带非空数组`,
      };
    }
    if (f.defaultValue !== undefined && !f.options.includes(f.defaultValue)) {
      return {
        reason: "SPECIMEN_SCHEMA_INVALID",
        detail: `field="${f.field}" defaultValue="${String(f.defaultValue)}" ∉ options`,
      };
    }
  } else if (f.defaultValue !== undefined) {
    return {
      reason: "SPECIMEN_SCHEMA_INVALID",
      detail: `field="${f.field}" defaultValue 仅 select 支持`,
    };
  }
  return null;
}

/**
 * 机械门：manifest 六门 + 字典三门，产规范化形。门序按 interface/link/dict 条目
 * 独立判定；interface 级违规整行拒（fields 任一坏=行坏），dict 级违规逐条拒。
 */
/** --write 机器牙（终审 Important 修复）：存在拒收时给出阻断理由（CLI 据此拒绝
 * 落库——报告可见但种子零改动），零拒收 → null 放行。 */
export function writeBlockReason(gate: SpecimenGateResult): string | null {
  if (gate.rejected.length === 0) return null;
  const reasons = [...new Set(gate.rejected.map((r) => r.reason))].join("/");
  return `清单存在 ${gate.rejected.length} 条拒收（${reasons}），--write 拒绝落库——先修正单再写`;
}

export function runSpecimenConfigGate(
  manifest: SpecimenManifest,
  seedBundle: SpecimenSeedBundle,
): SpecimenGateResult {
  const rejected: SpecimenRejection[] = [];
  const enabledInterfaces: SpecimenNormalizedInterface[] = [];
  const enabledDictionaries: SpecimenGateResult["enabled"]["dictionaries"] = {
    brands: [],
    grades: [],
    models: [],
    specs: [],
  };

  // ---- interface 行门 ----
  for (const entry of manifest.interfaces) {
    const reject = (reason: SpecimenRejectionReason, detail: string): void => {
      rejected.push({ key: entry.code, reason, detail });
    };

    if (!SRI_CODE_RE.test(entry.code)) {
      reject("SPECIMEN_CODE_INVALID", `code="${entry.code}" 非 sri-<域>[-<子域>] 构词`);
      continue;
    }
    if (
      typeof entry.name !== "string" ||
      entry.name.trim() === "" ||
      typeof entry.description !== "string" ||
      entry.description.trim() === "" ||
      !Array.isArray(entry.fields) ||
      entry.fields.length === 0
    ) {
      reject(
        "SPECIMEN_SCHEMA_INVALID",
        `code="${entry.code}" name/description/fields 基础形状缺失`,
      );
      continue;
    }
    // field 键 interface 内唯一
    const seen = new Set<string>();
    const dupKey = entry.fields.find((f) => {
      if (seen.has(f.field)) return true;
      seen.add(f.field);
      return false;
    });
    if (dupKey) {
      reject(
        "SPECIMEN_SCHEMA_INVALID",
        `code="${entry.code}" field 键重复: ${dupKey.field}`,
      );
      continue;
    }
    // 逐 field 门
    let bad: ReturnType<typeof validateField> = null;
    for (const f of entry.fields) {
      const verdict = validateField(f);
      if (verdict) {
        bad = verdict;
        break;
      }
    }
    if (bad) {
      reject(bad.reason, `code="${entry.code}" ${bad.detail}`);
      continue;
    }
    enabledInterfaces.push({
      code: entry.code,
      name: entry.name,
      description: entry.description,
      config: { fields: entry.fields.map(normalizeField) },
    });
  }

  // ---- links 门 ----
  const manifestIfaceCodes = new Set([
    ...manifest.interfaces.map((i) => i.code),
    ...seedBundle.interfaces.map((i) => i.code),
  ]);
  const seenRn = new Set<string>();
  for (const l of manifest.links) {
    if (seenRn.has(l.report_name_code)) {
      rejected.push({
        key: l.report_name_code,
        reason: "SPECIMEN_LINK_CONFLICT",
        detail: `report_name_code="${l.report_name_code}" manifest 内双挂（反向单挂，一 RN 至多一份 interface）`,
      });
      continue;
    }
    seenRn.add(l.report_name_code);
    if (!seedBundle.reportNameCodes.includes(l.report_name_code)) {
      rejected.push({
        key: l.report_name_code,
        reason: "SPECIMEN_LINK_TARGET_MISSING",
        detail: `report_name_code="${l.report_name_code}" 不在 report_names 种子（FK 存在性）`,
      });
      continue;
    }
    if (!manifestIfaceCodes.has(l.report_name_interface_code)) {
      rejected.push({
        key: l.report_name_interface_code,
        reason: "SPECIMEN_LINK_TARGET_MISSING",
        detail: `interface 码="${l.report_name_interface_code}" 不在 manifest/现行 interfaces（FK 存在性）`,
      });
      continue;
    }
  }
  // 拒收必须生效于输出（终审 Critical 修复）：RN 被拒（TARGET_MISSING）或 interface
  // 码不在「过门」集合（含 manifest 内被门拒收的 interface——码集只认 enabledInterfaces，
  // 不认原始 manifest 码）的 link 不得进 enabled，否则 --write 会把 FK 违例行写进种子 SSOT。
  const rejectedLinkRns = new Set(
    rejected
      .filter(
        (r) =>
          r.reason === "SPECIMEN_LINK_TARGET_MISSING" ||
          r.reason === "SPECIMEN_LINK_CONFLICT",
      )
      .map((r) => r.key),
  );
  const enabledIfaceCodes = new Set([
    ...enabledInterfaces.map((i) => i.code),
    ...seedBundle.interfaces.map((i) => i.code),
  ]);
  const enabledLinks = manifest.links.filter(
    (l) =>
      !rejectedLinkRns.has(l.report_name_code) &&
      enabledIfaceCodes.has(l.report_name_interface_code),
  );

  // ---- 字典门（逐条独立判定）----
  for (const table of DICT_TABLES) {
    const entries = manifest.dictionaries?.[table] ?? [];
    const seen = new Set<string>();
    const enabled: SpecimenNormalizedDictEntry[] = [];
    for (const e of entries) {
      if (typeof e.source !== "string" || e.source.trim() === "") {
        rejected.push({
          key: `${table}.${e.name}`,
          reason: "SPECIMEN_SOURCE_MISSING",
          detail: `字典 ${table} name="${e.name}" source 缺失（厂家名录/质保单/产品标准出处必填）`,
        });
        continue;
      }
      if (!seedBundle.objectCodes.includes(e.inspection_object_code)) {
        rejected.push({
          key: `${table}.${e.name}`,
          reason: "SPECIMEN_DICT_TARGET_MISSING",
          detail: `字典 ${table} name="${e.name}" inspection_object_code="${e.inspection_object_code}" 不在 objects 种子（FK 存在性）`,
        });
        continue;
      }
      const dupId = `${e.inspection_object_code}\u0000${e.name}`;
      if (seen.has(dupId)) {
        rejected.push({
          key: `${table}.${e.name}`,
          reason: "SPECIMEN_DICT_DUP",
          detail: `字典 ${table} object="${e.inspection_object_code}" name="${e.name}" manifest 内重复（同 object 内 name 唯一）`,
        });
        continue;
      }
      seen.add(dupId);
      // (object,name) 命中现行行 → 非拒收，进 enabled（管线按码走 skip/update 幂等）
      enabled.push({
        inspection_object_code: e.inspection_object_code,
        name: e.name,
        sort_order: e.sort_order,
      });
    }
    enabledDictionaries[table] = enabled;
  }

  return {
    enabled: {
      interfaces: enabledInterfaces,
      links: enabledLinks,
      dictionaries: enabledDictionaries,
    },
    rejected,
  };
}
