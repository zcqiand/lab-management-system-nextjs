// 样品界面配置生成面 · 管线（spec 2026-11-14-specimen-config-generation-design §3b/§4/§4b；
// plan Task 2）。消费 runSpecimenConfigGate 产出的规范形（Pre-flight 裁定：禁消费原始
// manifest 二次判 source）。
//
// interfaces：版本感知回放（param 支 runInterfaceConfigPipeline 同构）——无现行行 →
// v1 append；config+name+description 深等 → skip；有差 → version+1 原位替换，差异逐键
// 进 superseded（换版行写 name/description，翻向可见；批内同 code 后到弃先到）。
// links：无 version——新 RN → append（created/updated=now）；同 RN 同 interface →
// skip；同 RN 改挂 → update 原位替换（created_at 保留、updated_at=now；gate 已保证
// manifest 内部无同 RN 双挂，现行行改挂非拒收）。
// 字典（brands/grades/models/specs）：无 version，三态——构词码/裸名码均未命中 →
// append（code=BR|GR|MO|SP-<obj>-<name>，撞码 -n 序号递增）；等值 → skip；有差 →
// 原位 update。裸名码兼容：补全行（remark 带 seed-db 标记 / name 带「（seed 补全）」
// 后缀）code=裸名，清单明列条目按裸名码命中 → 收敛 update（name 去后缀、remark 清空、
// sort_order 落正供值，不触发 sort_order 旗标）；清单未列的现行行原样保留（明列才
// update）。sort_order 旗标：非补全行 sort_order 被改写（清单重排现行排序）→
// report.dicts.sortOrderFlags（人核输入，非拒收）。
//
// 纯函数，无 IO 无 env。
import { diffAgainstCurated } from "./interface-config-gate";
import {
  type SpecimenDictSeedRow,
  type SpecimenGateResult,
  type SpecimenLinkSeedRow,
  type SpecimenNormalizedInterface,
  type SpecimenSeedRow,
} from "./specimen-config-gate";

export type SpecimenDictTable = "brands" | "grades" | "models" | "specs";
export const SPECIMEN_DICT_TABLES: readonly SpecimenDictTable[] = [
  "brands",
  "grades",
  "models",
  "specs",
];
/** 字典构词码前缀（现行种子域惯例；grades 新行照 GR-） */
const DICT_PREFIX: Record<SpecimenDictTable, string> = {
  brands: "BR",
  grades: "GR",
  models: "MO",
  specs: "SP",
};

export type SpecimenDictRows = Record<SpecimenDictTable, SpecimenDictSeedRow[]>;

export interface SpecimenPipelineCurrent {
  interfaces: SpecimenSeedRow[];
  links: SpecimenLinkSeedRow[];
  dictionaries: SpecimenDictRows;
}

export interface SpecimenSupersededEntry {
  code: string;
  fromVersion: number;
  toVersion: number;
  entries: ReturnType<typeof diffAgainstCurated>;
}

export interface SpecimenLinkChange {
  report_name_code: string;
  from: string;
  to: string;
}

export interface SpecimenDictChange {
  table: SpecimenDictTable;
  code: string;
  changes: { key: string; from: unknown; to: unknown }[];
}

export interface SpecimenSortOrderFlag {
  table: SpecimenDictTable;
  code: string;
  from: number;
  to: number;
}

export interface SpecimenPipelineReport {
  interfaces: {
    acceptedNew: number;
    skippedExisting: number;
    superseded: SpecimenSupersededEntry[];
  };
  links: {
    appended: number;
    updated: number;
    skipped: number;
    changes: SpecimenLinkChange[];
  };
  dicts: {
    appended: number;
    skipped: number;
    updated: SpecimenDictChange[];
    sortOrderFlags: SpecimenSortOrderFlag[];
  };
}

export interface SpecimenPipelineResult {
  interfaces: SpecimenSeedRow[];
  links: SpecimenLinkSeedRow[];
  dictionaries: SpecimenDictRows;
  report: SpecimenPipelineReport;
}

/** 补全行判别：灌库合成行 remark 带 seed-db 标记（name 带「（seed 补全）」后缀为同义冗余锚） */
function isBackfillRow(r: SpecimenDictSeedRow): boolean {
  return r.remark.startsWith("seed-db") || r.name.includes("（seed 补全）");
}

/** interface 回放（param 支同构） */
function replayInterfaces(
  enabled: SpecimenNormalizedInterface[],
  currentRows: SpecimenSeedRow[],
  now: string,
): { rows: SpecimenSeedRow[]; report: SpecimenPipelineReport["interfaces"] } {
  const currentByCode = new Map(currentRows.map((r) => [r.code, r]));
  const superseded: SpecimenSupersededEntry[] = [];
  let acceptedNew = 0;
  let skippedExisting = 0;
  const rows = [...currentRows];
  const seenCodes = new Set<string>();

  for (const item of enabled) {
    // 批内同 code 预去重：先到处理，后到弃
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
    // 换版替换行写 name/description（翻向可见）；反向：config 深等但名称面有差亦换版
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
  return { rows, report: { acceptedNew, skippedExisting, superseded } };
}

/** links 回放（无 version：append/update/skip） */
function replayLinks(
  enabled: SpecimenGateResult["enabled"]["links"],
  currentRows: SpecimenLinkSeedRow[],
  now: string,
): { rows: SpecimenLinkSeedRow[]; report: SpecimenPipelineReport["links"] } {
  const rows = [...currentRows];
  const byRn = new Map(rows.map((r) => [r.report_name_code, r]));
  let appended = 0;
  let updated = 0;
  let skipped = 0;
  const changes: SpecimenLinkChange[] = [];
  const seenRn = new Set<string>();
  for (const l of enabled) {
    // gate 已拒 manifest 内同 RN 双挂；防御性跳过
    if (seenRn.has(l.report_name_code)) {
      skipped += 1;
      continue;
    }
    seenRn.add(l.report_name_code);
    const current = byRn.get(l.report_name_code);
    if (!current) {
      appended += 1;
      rows.push({
        report_name_code: l.report_name_code,
        report_name_interface_code: l.report_name_interface_code,
        created_at: now,
        updated_at: now,
      });
      continue;
    }
    if (current.report_name_interface_code === l.report_name_interface_code) {
      skipped += 1;
      continue;
    }
    updated += 1;
    changes.push({
      report_name_code: l.report_name_code,
      from: current.report_name_interface_code,
      to: l.report_name_interface_code,
    });
    const idx = rows.indexOf(current);
    rows[idx] = {
      ...current,
      report_name_interface_code: l.report_name_interface_code,
      updated_at: now,
    };
  }
  return { rows, report: { appended, updated, skipped, changes } };
}

/** 字典回放（三态 + 裸名码兼容 + sort_order 旗标） */
function replayDicts(
  enabled: SpecimenGateResult["enabled"]["dictionaries"],
  currentRows: SpecimenDictRows,
  now: string,
): { rows: SpecimenDictRows; report: SpecimenPipelineReport["dicts"] } {
  const rows: SpecimenDictRows = {
    brands: [...currentRows.brands],
    grades: [...currentRows.grades],
    models: [...currentRows.models],
    specs: [...currentRows.specs],
  };
  let appended = 0;
  let skipped = 0;
  const updated: SpecimenDictChange[] = [];
  const sortOrderFlags: SpecimenSortOrderFlag[] = [];

  for (const table of SPECIMEN_DICT_TABLES) {
    const current = rows[table];
    const seen = new Set<string>();
    for (const e of enabled[table]) {
      const dupId = `${e.inspection_object_code}\u0000${e.name}`;
      // gate 已拒 manifest 内重复；防御性跳过
      if (seen.has(dupId)) {
        skipped += 1;
        continue;
      }
      seen.add(dupId);
      // 候选码：构词码 + 裸名码（补全行 code=裸名）
      const baseCode = `${DICT_PREFIX[table]}-${e.inspection_object_code}-${e.name}`;
      const matched = current.find(
        (r) =>
          r.inspection_object_code === e.inspection_object_code &&
          (r.code === baseCode || r.code === e.name),
      );
      if (!matched) {
        // append：构词码撞码时 -n 序号递增（max+1）
        const existing = new Set(rows[table].map((r) => r.code));
        let code = baseCode;
        let n = 2;
        while (existing.has(code)) {
          code = `${baseCode}-${n}`;
          n += 1;
        }
        current.push({
          code,
          inspection_object_code: e.inspection_object_code,
          name: e.name,
          remark: "",
          sort_order: e.sort_order,
          created_at: now,
          updated_at: now,
        });
        appended += 1;
        continue;
      }
      const backfill = isBackfillRow(matched);
      const changes: { key: string; from: unknown; to: unknown }[] = [];
      if (matched.name !== e.name) {
        changes.push({ key: "name", from: matched.name, to: e.name });
      }
      if (matched.sort_order !== e.sort_order) {
        changes.push({ key: "sort_order", from: matched.sort_order, to: e.sort_order });
      }
      if (backfill && matched.remark !== "") {
        changes.push({ key: "remark", from: matched.remark, to: "" });
      }
      if (changes.length === 0) {
        skipped += 1;
        continue;
      }
      const idx = current.indexOf(matched);
      current[idx] = {
        ...matched,
        name: e.name,
        sort_order: e.sort_order,
        remark: backfill ? "" : matched.remark,
        updated_at: now,
      };
      updated.push({ table, code: matched.code, changes });
      // sort_order 旗标仅非补全行（补全行 9999→正供值=预期收敛，不旗标）
      if (!backfill && matched.sort_order !== e.sort_order) {
        sortOrderFlags.push({
          table,
          code: matched.code,
          from: matched.sort_order,
          to: e.sort_order,
        });
      }
    }
  }
  return { rows, report: { appended, skipped, updated, sortOrderFlags } };
}

/**
 * 管线编排：gate 规范形 × 现行种子行 → 回放后完整 rows（含未触碰现行行）+ 报告。
 * 纯函数——写盘由 CLI --write 承担。
 */
export function runSpecimenConfigPipeline(
  enabled: SpecimenGateResult["enabled"],
  current: SpecimenPipelineCurrent,
  now: string,
): SpecimenPipelineResult {
  const ifaces = replayInterfaces(enabled.interfaces, current.interfaces, now);
  const links = replayLinks(enabled.links, current.links, now);
  const dicts = replayDicts(enabled.dictionaries, current.dictionaries, now);
  return {
    interfaces: ifaces.rows,
    links: links.rows,
    dictionaries: dicts.rows,
    report: {
      interfaces: ifaces.report,
      links: links.report,
      dicts: dicts.report,
    },
  };
}
