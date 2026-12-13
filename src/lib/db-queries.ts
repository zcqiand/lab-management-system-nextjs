// src/lib/db-queries.ts — DB 数据访问层：row↔DTO 映射 + 各路由域查询/写入函数。
// 语义真相源 = 各 route.ts 头部注释所引的 lab-msw handler 行为。
// 映射器实现零 import 放在 db-map.ts（seed 脚本复用）；本文件 re-export，
// 域查询函数（真正 import { db, schema } from "@/db"）追加在下方。
export { toCamel, toSnake, rowToDto, dtoToRow, PG_TABLES } from "./db-map";

// ———— receipts 域（Task 4：三态流转 SQL + applyFlowActionDb 事务）————
//
// 语义对齐 src/app/api/receipts/route.ts（msw in-memory 版，同款过滤族）与
// src/lib/api-helpers.ts applyFlowAction（flow 流转，2026-08-16 修订版）。
// FK 列空串在库里是 null 不是 ''（seed 归一，carried ruling 3）：DTO 保持 null
// 原样返回，不转回 ''。
import {
  and,
  asc,
  eq,
  ne,
  desc,
  inArray,
  or,
  like,
  ilike,
  sql as dsql,
} from "drizzle-orm";
import { db, schema } from "@/db";
import { rowToDto as toDto } from "./db-map";

// BFF 全域 token 化（2026-09-23）：租户身份不再由模块常量 TENANT-001 兜底，
// 一律由路由层 requireTenant 从 Bearer tenant_id claim 解出后**显式传参**进来
//（首参数，无缺省——可选缺省即兜底，ADR-0019 禁）。

type Row = Record<string, unknown>;

/**
 * receipt 行 → DTO：toDto 兜底命名 + issuedAt 归一化。
 * 列是 timestamp(mode:'string')，但 drizzle PgTimestampString 未覆写
 * mapFromDriverValue，postgres-js 把 timestamptz 读回 Date 对象——msw 版
 * issuedAt 是 ISO 字符串，这里统一转回 string（JSON 序列化形状与 msw 一致）。
 */
function receiptToDto(row: Row): Row {
  const dto = toDto(row);
  if (dto.issuedAt instanceof Date) dto.issuedAt = dto.issuedAt.toISOString();
  return dto;
}

export interface ListReceiptsQuery {
  flowStatus?: string;
  contractId?: string;
  categoryCode?: string;
  lastSubmittedBy?: string;
  operator?: string;
  keyword?: string;
  filter?: string;
  page: number;
  pageSize: number;
}

/** 列表查询（tenant 隔离 + 三态 filter + 精确过滤 + keyword + 分页）。 */
export async function listReceiptsDb(
  tenantId: string,
  q: ListReceiptsQuery,
): Promise<{
  items: Row[];
  page: number;
  pageSize: number;
  total: number;
}> {
  const t = schema.sampleReceipts;
  const conds = [eq(t.tenantId, tenantId)];
  // 三态 filter（FlowStagePage）语义相对 flowStatus 环节（与 msw handler 同款）：
  //   not_yet   = 停在本环节待提交（无 flowStatus 时 = 无流转记录的新单）
  //   submitted = 已从本环节 submit 至下一环节（history 有 submit from 本环节且
  //               当前不在本环节）；无 flowStatus 时 = 有流转记录且记录了提交人
  if (q.filter === "not_yet") {
    conds.push(
      q.flowStatus
        ? eq(t.flowStatus, q.flowStatus as never)
        : dsql`jsonb_array_length(${t.flowHistory}) = 0`,
    );
  } else if (q.filter === "submitted") {
    if (q.flowStatus) {
      conds.push(ne(t.flowStatus, q.flowStatus as never));
      conds.push(
        dsql`exists (select 1 from jsonb_array_elements(${t.flowHistory}) h
          where h->>'action' = 'submit' and h->>'from' = ${q.flowStatus})`,
      );
    } else {
      conds.push(
        dsql`jsonb_array_length(${t.flowHistory}) > 0 and ${t.lastSubmittedBy} is not null`,
      );
    }
  } else if (q.flowStatus) {
    conds.push(eq(t.flowStatus, q.flowStatus as never));
  }
  if (q.contractId) conds.push(eq(t.contractId, q.contractId));
  if (q.categoryCode) conds.push(eq(t.categoryCode, q.categoryCode));
  if (q.lastSubmittedBy) conds.push(eq(t.lastSubmittedBy, q.lastSubmittedBy));
  if (q.operator)
    conds.push(
      dsql`(${t.receivedBy} = ${q.operator} or ${t.testOperator} = ${q.operator})`,
    );
  if (q.keyword) {
    // 字段集对齐 msw 版 route（commissionCode/reportCode/receivedBy 三字段）；
    // ilike 是纯增强（不改变 msw 区分大小写匹配的结果集语义边界）
    const k = `%${q.keyword}%`;
    conds.push(
      dsql`(${t.commissionCode} ilike ${k}
        or ${t.reportCode} ilike ${k}
        or ${t.receivedBy} ilike ${k})`,
    );
  }
  const where = and(...conds);
  const rows = await db
    .select()
    .from(t)
    .where(where)
    // 排序=家族约定（springboot SampleReceiptRepository：commissionDate DESC,
    // commissionCode）。此前只有 commissionDate DESC：同日期平局序=堆序不定，
    // e2e 残留行攒多后新建行会随堆位漂出首屏窗口（2026-11-02 e2e AC-4 实证）。
    .orderBy(desc(t.commissionDate), asc(t.commissionCode))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  const counted = await db
    .select({ n: dsql<number>`count(*)::int` })
    .from(t)
    .where(where);
  return {
    // drizzle select() 返回 camelCase 属性行（jsonb 已反序列化为 JS 数组），
    // toDto 兜底统一形状（幂等：camelCase 输入经 toCamel 不变）。
    items: rows.map((r) => receiptToDto(r as Row)),
    page: q.page,
    pageSize: q.pageSize,
    total: counted[0]?.n ?? 0,
  };
}

/** 单条查询（tenant 隔离）。 */
export async function getReceiptDb(
  tenantId: string,
  id: string,
): Promise<Row | undefined> {
  const t = schema.sampleReceipts;
  const rows = await db
    .select()
    .from(t)
    .where(and(eq(t.id, id), eq(t.tenantId, tenantId)))
    .limit(1);
  return rows[0] ? receiptToDto(rows[0] as Row) : undefined;
}

// ———— flow 状态流转（M03 7 阶段全 act 模式；stage-guard 版 actForStageDb 是
// 唯一写路径——2026-09-17 SSOT 清理删除了 stage 无关的 applyFlowActionDb
// 及其私生路由 POST /api/receipts/flow）————

export const FLOW_ORDER_FULL = [
  "receiving",
  "task_assignment",
  "data_entry",
  "review",
  "approval",
  "issuance",
  "archived",
  "completed",
] as const;

export type FlowStatusFull = (typeof FLOW_ORDER_FULL)[number];
export type FlowActionFull = "submit" | "return" | "withdraw";

export type FlowActionResult =
  | { id: string; ok: true; flowStatus: string }
  | { id: string; ok: false; message: string };

/**
 * M03 7 阶段全 act 模式（2026-09-17 SSOT 清理 Phase B1）：stage-guard 版批量流转。
 * 语义对齐 springboot ReportFlowService.actForStage / aspnetcore ReportFlowService.ActForStage
 * （契约 SSOT = shared sample-receipts.tsp 7 个 act op；本仓此前用私生
 * POST /api/receipts/flow 实现 stage 无关版本，已删）：
 *   - receipt 必须处于路径 stage 对应的 flowStatus，不匹配该条 ok:false
 *     "Stage mismatch: requires X but is Y"
 *   - submit→下一阶 / return→上一阶；withdraw 仅 receiving 合法（自转移）
 *   - archived 终态只收 submit（自转移，history 追加当 audit，reason 缺省
 *     "archived: post-archive audit"）
 *   - 每条独立事务（select for update），单条失败不拖垮整批
 * 附加维护（nextjs 侧既有约定，不影响跨后端比对面）：submit 写 lastSubmittedBy、
 * 进入 issuance 补 issuedAt；withdraw 清 lastSubmittedBy。
 */
const ACT_STAGE_TO_STATUS: Record<string, FlowStatusFull> = {
  receiving: "receiving",
  assigning: "task_assignment",
  "data-entry": "data_entry",
  review: "review",
  approve: "approval",
  issuance: "issuance",
  archived: "archived",
};

export async function actForStageDb(
  tenantId: string,
  stagePath: string,
  ids: string[],
  action: FlowActionFull,
  operator: string,
  reason?: string,
): Promise<FlowActionResult[]> {
  const required = ACT_STAGE_TO_STATUS[stagePath];
  if (!required) throw new Error(`Unknown act stage: ${stagePath}`);
  const results: FlowActionResult[] = [];
  for (const id of ids) {
    results.push(await actOneForStage(tenantId, id, required, action, operator, reason));
  }
  return results;
}

async function actOneForStage(
  tenantId: string,
  id: string,
  required: FlowStatusFull,
  action: FlowActionFull,
  operator: string,
  reason?: string,
): Promise<FlowActionResult> {
  const t = schema.sampleReceipts;
  const now = new Date().toISOString();
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(t)
      .where(and(eq(t.id, id), eq(t.tenantId, tenantId)))
      .for("update")
      .limit(1);
    const r = rows[0] as
      | (Row & {
          flowStatus: string;
          lastSubmittedBy: string | null;
          issuedAt: string | null;
          flowHistory: unknown[];
        })
      | undefined;
    if (!r) return { id, ok: false as const, message: `Receipt not found: ${id}` };
    const current = r.flowStatus as FlowStatusFull;
    if (current !== required) {
      return {
        id,
        ok: false as const,
        message: `Stage mismatch: requires ${required} but is ${current}`,
      };
    }
    // 终态 archived：只收 submit，自转移写 history 当 audit（springboot 同款）
    let to: FlowStatusFull | undefined;
    if (required === "archived") {
      if (action !== "submit") {
        return {
          id,
          ok: false as const,
          message: `Invalid transition from ${current} with ${action}`,
        };
      }
      to = "archived";
    } else {
      const idx = FLOW_ORDER_FULL.indexOf(current);
      to =
        action === "submit"
          ? FLOW_ORDER_FULL[idx + 1]
          : action === "return"
            ? FLOW_ORDER_FULL[idx - 1]
            : // withdraw 仅 receiving 合法（自转移，对齐 springboot/aspnetcore）
              current === "receiving"
              ? "receiving"
              : (undefined as never);
      if (!to) {
        return {
          id,
          ok: false as const,
          message: `Invalid transition from ${current} with ${action}`,
        };
      }
    }
    const hist = [
      ...(Array.isArray(r.flowHistory) ? r.flowHistory : []),
      {
        action,
        from: current,
        to,
        operator,
        at: now,
        reason:
          required === "archived" && reason === undefined
            ? "archived: post-archive audit"
            : reason,
      },
    ];
    const updated = await tx
      .update(t)
      .set({
        flowStatus: to as never,
        lastSubmittedBy:
          action === "submit"
            ? operator
            : action === "withdraw"
              ? null
              : (r.lastSubmittedBy as never),
        issuedAt: action === "submit" && to === "issuance" ? now : (r.issuedAt as never),
        flowHistory: hist as never,
        updatedAt: now,
      })
      .where(and(eq(t.id, id), eq(t.tenantId, tenantId)))
      .returning();
    const after = updated[0] as Row | undefined;
    return { id, ok: true as const, flowStatus: String(after?.flowStatus ?? to) };
  });
}

/**
 * PUT 全量更新（msw 版 Object.assign 语义 = body 键覆盖 + updatedAt 重写 +
 * id/tenantId 不可改）。body 键过滤到 schema 已知列后走类型化 update，
 * jsonb（JS 数组直传，列 codec 自动 stringify）/ timestamp（string mode）由
 * drizzle 列映射处理。未知键静默丢弃（msw 版会带上，但 SQL 侧没有归宿）。
 */
export async function putReceiptDb(
  tenantId: string,
  id: string,
  body: Row,
): Promise<Row | undefined> {
  const t = schema.sampleReceipts;
  const existing = await getReceiptDb(tenantId, id);
  if (!existing) return undefined;
  const patch: Row = { updatedAt: new Date().toISOString() };
  for (const [k, v] of Object.entries(body)) {
    if (k === "id" || k === "tenantId") continue;
    if (!(k in t)) continue;
    patch[k] = v;
  }
  const rows = await db
    .update(t)
    .set(patch as never)
    .where(and(eq(t.id, id), eq(t.tenantId, tenantId)))
    .returning();
  return rows[0] ? receiptToDto(rows[0] as Row) : undefined;
}

/** DELETE（返回是否删了行；tenant 隔离）。 */
export async function deleteReceiptDb(tenantId: string, id: string): Promise<boolean> {
  const t = schema.sampleReceipts;
  const deleted = await db
    .delete(t)
    .where(and(eq(t.id, id), eq(t.tenantId, tenantId)))
    .returning({ id: t.id });
  return deleted.length > 0;
}

/**
 * INSERT（route 侧组好含 id/tenantId 的完整 DTO；id 生成保留路由 newId 模式）。
 * 列过滤到 schema 已知列（未知键静默丢弃，同 putReceiptDb）；必填列缺失或
 * FK 违反（contract_id / category_code restrict）由数据库抛错，路由层兜底。
 */
export async function createReceiptDb(tenantId: string, dto: Row): Promise<Row> {
  const t = schema.sampleReceipts;
  const values: Row = { tenantId };
  for (const [k, v] of Object.entries(dto)) {
    if (k === "tenantId") continue;
    if (k in t) values[k] = v;
  }
  const rows = await db
    .insert(t)
    .values(values as never)
    .returning();
  return receiptToDto(rows[0] as Row);
}

/** 连接类错误判定（路由层 503 兜底用；postgres-js 的连接错误带 code 属性）。 */
export function isDbUnavailable(e: unknown): boolean {
  const err = e as { code?: string; message?: string } | null | undefined;
  if (!err) return false;
  if (
    err.code &&
    ["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "EAI_AGAIN"].includes(err.code)
  )
    return true;
  return /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|connect ECONNREFUSED|DATABASE_URL is not set/i.test(
    String(err.message ?? ""),
  );
}

// ———— contracts 域（T11：msw fixtures 内存数组 → PG 迁移）————
//
// 三后端共库（V015 seed）：aspnetcore/springboot 的 contracts 直写 lab_dev PG，
// nextjs fixtures 版是唯一不入库的漂移源 —— 本进程 POST 的合同 receipts POST
// 做.contract FK 校验时 23503 → 500（gate #4 Cluster B 实证）。
// 语义真相源 = lab-msw handlers-extra contractsExtraHandlers：status/keyword 过滤 +
// 分页 + 必填 6 项 400；这些信封/校验语义仍由路由层持有，本层只管行读写。
// 响应行来自 PG returning：未填可空列落 null（不是 undefined），
// 与 aspnetcore DTO 物化形状对齐（POST shape 四方比对 Cluster E 的分叉根因）。

/** 可经 POST/PUT 写的列（id/tenantId/createdAt 由路由层控制，不收 body）。 */
const CONTRACT_COLUMNS = [
  "contractCode",
  "clientUnit",
  "projectName",
  "projectLocation",
  "constructionUnit",
  "inspectionSpecialtyCode",
  "buildingUnit",
  "supervisorUnit",
  "inspectionPerson",
  "inspectionPhone",
  "witnessUnit",
  "witness",
  "witnessPhone",
  "contactPerson",
  "contactPhone",
  "entrustedDate",
  "status",
] as const;

export interface ListContractsQuery {
  status?: string;
  keyword?: string;
}

/** 列表（token 租户过滤 + status / keyword 过滤；keyword 对 contractCode/projectName 做
 *  case-insensitive contains，与 msw toLowerCase().includes() 同语义 → SQL ilike）。
 *  分页信封由路由层 pageOf 处理。2026-09-23 token 化：T11 落地时缺租户条件是
 *  「nextjs 显示 6 条重复」报障根因（SSO 数据面桥双世界全量返回）。 */
export async function listContractsDb(
  tenantId: string,
  q: ListContractsQuery,
): Promise<Row[]> {
  const t = schema.contracts;
  const conds = [eq(t.tenantId, tenantId)];
  if (q.status) conds.push(eq(t.status, q.status));
  if (q.keyword) {
    const like = `%${q.keyword}%`;
    conds.push(or(ilike(t.contractCode, like), ilike(t.projectName, like))!);
  }
  const rows = conds.length
    ? await db
        .select()
        .from(t)
        .where(and(...conds))
        // 排序=家族约定（springboot ContractRepository：updatedAt DESC, contractCode）。
        // 此前完全无 ORDER BY：堆序随 insert/delete 死元组复用漂移，新建行会随机
        // 落出路由层 slice 首屏窗口（2026-11-02 e2e contract AC-4 双 retry 实证）。
        .orderBy(desc(t.updatedAt), asc(t.contractCode))
    : await db.select().from(t);
  return rows as Row[];
}

export async function getContractDb(tenantId: string, id: string): Promise<Row | null> {
  const rows = await db
    .select()
    .from(schema.contracts)
    .where(and(eq(schema.contracts.id, id), eq(schema.contracts.tenantId, tenantId)));
  return (rows[0] as Row) ?? null;
}

/** POST：白名单列 + 路由层已校验的必填 6 项；同租户 contractCode 撞
 *  idx_contracts_tenant_code 唯一索引时 PG 23505 向上抛（路由层转 400）。 */
export async function createContractDb(tenantId: string, dto: Row): Promise<Row> {
  const t = schema.contracts;
  // tenantId 以显式参数为准（不信 dto 携带值——写路径身份必须来自 token，ADR-0019）
  const values: Row = { id: dto.id, tenantId };
  for (const k of CONTRACT_COLUMNS) {
    if (k in dto && dto[k] !== undefined) values[k] = dto[k];
  }
  // 2026-11-09 timestamptz 化：缺省落 now()，空串兜底退役
  values.createdAt = dto.createdAt ? String(dto.createdAt) : new Date().toISOString();
  values.updatedAt = dto.updatedAt ? String(dto.updatedAt) : new Date().toISOString();
  const rows = await db
    .insert(t)
    .values(values as never)
    .returning();
  return rows[0] as Row;
}

/** PUT 语义 = msw Object.assign：只覆盖 body 给出的字段（白名单内），id/tenantId 不动。 */
export async function updateContractDb(
  tenantId: string,
  id: string,
  patch: Row,
): Promise<Row | null> {
  const t = schema.contracts;
  const sets: Row = {};
  for (const k of CONTRACT_COLUMNS) {
    if (k in patch && patch[k] !== undefined) sets[k] = patch[k];
  }
  sets.updatedAt = patch.updatedAt ? String(patch.updatedAt) : new Date().toISOString();
  const rows = await db
    .update(t)
    .set(sets)
    .where(and(eq(t.id, id), eq(t.tenantId, tenantId)))
    .returning();
  return (rows[0] as Row) ?? null;
}

export async function deleteContractDb(tenantId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(schema.contracts)
    .where(and(eq(schema.contracts.id, id), eq(schema.contracts.tenantId, tenantId)))
    .returning();
  return rows.length > 0;
}

// ———— samples 域（B1 Phase3 9a 批3：/api/samples 3 route 从 msw fixture 数组接真库）————

const smp = schema.samples;

/**
 * samples 行 → DTO：null/undefined 键剔除（Sample 可选字段，fixtures JSON 契约
 * 无 null 值，dictRowToDto 同款）+ Date→ISO（mode:'string' 列 postgres-js 读回
 * Date，receiptToDto 同坑）。tenantId 保留——fixtures 行自带 tenantId，route 层
 * 租户过滤与断言依赖该键在响应中存在。
 */
function sampleRowToDto(row: Row): Row {
  const dto = toDto(row);
  for (const k of Object.keys(dto)) {
    const v = dto[k];
    if (v === null || v === undefined) delete dto[k];
    else if (v instanceof Date) dto[k] = v.toISOString();
  }
  return dto;
}

export interface ListSamplesQuery {
  receiptId?: string;
  /** sampleCode/sampleName 字面子串（区分大小写——mock String.includes 语义） */
  keyword?: string;
}

/**
 * 列表（tenant 行级隔离 + receiptId 精确 + keyword like）。
 * ORDER BY id：fixtures 版保插入序；SAMPLE-<base36> id 单调递增 ≈ 插入序，
 * id asc 为确定性替代（SQL 无插入序语义）。
 */
export async function listSamplesDb(
  tenantId: string,
  q: ListSamplesQuery,
): Promise<Row[]> {
  const conds = [eq(smp.tenantId, tenantId)];
  if (q.receiptId) conds.push(eq(smp.receiptId, q.receiptId));
  if (q.keyword)
    conds.push(
      or(like(smp.sampleCode, `%${q.keyword}%`), like(smp.sampleName, `%${q.keyword}%`))!,
    );
  const rows = (await db
    .select()
    .from(smp)
    .where(and(...conds))
    .orderBy(asc(smp.id))) as Row[];
  return rows.map(sampleRowToDto);
}

/** 单条（tenant 隔离；他租户 id = null，route 层转 404 not-found 语义）。 */
export async function getSampleDb(tenantId: string, id: string): Promise<Row | null> {
  const rows = (await db
    .select()
    .from(smp)
    .where(and(eq(smp.id, id), eq(smp.tenantId, tenantId)))
    .limit(1)) as Row[];
  return rows[0] ? sampleRowToDto(rows[0]) : null;
}

/**
 * INSERT（route 侧组好含 id 的完整 DTO；id 生成保留路由 SAMPLE-<base36> 模式）。
 * tenantId 恒取 claim 首参（body.tenantId 不被信任，ADR-0019）。
 */
export async function createSampleDb(tenantId: string, dto: Row): Promise<Row> {
  const values: Row = { tenantId };
  for (const [k, v] of Object.entries(dto)) {
    if (k === "tenantId") continue;
    if (k in smp) values[k] = v;
  }
  const rows = (await db
    .insert(smp)
    .values(values as never)
    .returning()) as Row[];
  return sampleRowToDto(rows[0]!);
}

/**
 * PATCH 合并更新（PUT route 全量 body 语义 = 上层组完整 DTO 后走本函数同形状）。
 * id/tenantId 不可被 body 改写；未知键静默丢弃；updatedAt 服务端盖戳。
 */
export async function updateSampleDb(
  tenantId: string,
  id: string,
  patch: Row,
): Promise<Row | null> {
  const set: Row = { updatedAt: new Date().toISOString() };
  for (const [k, v] of Object.entries(patch)) {
    if (k === "id" || k === "tenantId") continue;
    if (!(k in smp)) continue;
    set[k] = v;
  }
  const rows = (await db
    .update(smp)
    .set(set as never)
    .where(and(eq(smp.id, id), eq(smp.tenantId, tenantId)))
    .returning()) as Row[];
  return rows[0] ? sampleRowToDto(rows[0]) : null;
}

/** ext 整体替换（5.89 语义：UpdateSampleExtRequest.ext 全量覆盖非 merge）。 */
export async function updateSampleExtDb(
  tenantId: string,
  id: string,
  ext: Row,
): Promise<Row | null> {
  const rows = (await db
    .update(smp)
    .set({ ext, updatedAt: new Date().toISOString() } as never)
    .where(and(eq(smp.id, id), eq(smp.tenantId, tenantId)))
    .returning()) as Row[];
  return rows[0] ? sampleRowToDto(rows[0]) : null;
}

/** DELETE（幂等 boolean；tenant 隔离）。 */
export async function deleteSampleDb(tenantId: string, id: string): Promise<boolean> {
  const deleted = await db
    .delete(smp)
    .where(and(eq(smp.id, id), eq(smp.tenantId, tenantId)))
    .returning({ id: smp.id });
  return deleted.length > 0;
}

// ———— summary 域（B1 Phase3 9a 批4：/api/summary(+stats) 数据源 fixtures → PG）————
//
// db 层只出「租户过滤后的行 + 计数」；route 层 JS 聚合（漏斗/合格率/witnessStats）
// 原样保留——语义真相源 = 两个 route.ts 现行为。
// Ruling：contractCount/sampleCount mock 版数 fixtures 全局数组（token 化前单租户
// 时代产物），PG 版改租户过滤计数（BFF 全域 token 化语义一致化）。

/** summary/stats 行 DTO：camelCase + Date→ISO + null 键剔除（route ?? "" 语义不变）。 */
function summaryRowToDto(row: Row): Row {
  const dto = toDto(row);
  for (const k of Object.keys(dto)) {
    const v = dto[k];
    if (v === null || v === undefined) delete dto[k];
    else if (v instanceof Date) dto[k] = v.toISOString();
  }
  return dto;
}

/** 报告汇总行（tenant 隔离 + 可选 categoryCode 精确；route 层切 6 列投影）。 */
export async function listSummaryReceiptsDb(
  tenantId: string,
  categoryCode?: string,
): Promise<Row[]> {
  const rct = schema.sampleReceipts;
  const conds = [eq(rct.tenantId, tenantId)];
  if (categoryCode) conds.push(eq(rct.categoryCode, categoryCode));
  const rows = (await db
    .select()
    .from(rct)
    .where(and(...conds))
    .orderBy(asc(rct.id))) as Row[];
  return rows.map(summaryRowToDto);
}

/** stats 计数包（route 层聚合的全部输入：receipts 行 + contracts 行 + sampleCount）。 */
export async function getSummaryStatsDb(tenantId: string): Promise<{
  receipts: Row[];
  contracts: Row[];
  sampleCount: number;
}> {
  const rct = schema.sampleReceipts;
  const ctt = schema.contracts;
  const receipts = (await db
    .select()
    .from(rct)
    .where(eq(rct.tenantId, tenantId))
    .orderBy(asc(rct.id))) as Row[];
  const contractRows = (await db
    .select()
    .from(ctt)
    .where(eq(ctt.tenantId, tenantId))) as Row[];
  const counted = await db
    .select({ n: dsql<number>`count(*)::int` })
    .from(smp)
    .where(eq(smp.tenantId, tenantId));
  return {
    receipts: receipts.map(summaryRowToDto),
    contracts: contractRows.map(summaryRowToDto),
    sampleCount: counted[0]?.n ?? 0,
  };
}

// ———— test-records 域（B1 Phase3 9a 批5：/api/test-records 3 route fixtures → PG）————

const trec = schema.testRecords;

/** test_records 行 → DTO：summaryRowToDto 同款（null 键剔除 + Date→ISO）。 */
function testRecordRowToDto(row: Row): Row {
  return summaryRowToDto(row);
}

export interface ListTestRecordsQuery {
  sampleId?: string;
  /** receiptId 经 receipt→samples 归集 sampleIds（REF 语义；mock 版同） */
  receiptId?: string;
}

/** 列表（tenant 隔离 + sampleId 精确 + receiptId 归集）。ORDER BY id 同 samples 域。 */
export async function listTestRecordsDb(
  tenantId: string,
  q: ListTestRecordsQuery,
): Promise<Row[]> {
  const conds = [eq(trec.tenantId, tenantId)];
  if (q.sampleId) conds.push(eq(trec.sampleId, q.sampleId));
  if (q.receiptId) {
    const sids = await db
      .select({ id: smp.id })
      .from(smp)
      .where(eq(smp.receiptId, q.receiptId));
    conds.push(
      inArray(
        trec.sampleId,
        sids.map((r) => r.id),
      ),
    );
  }
  const rows = (await db
    .select()
    .from(trec)
    .where(and(...conds))
    .orderBy(asc(trec.id))) as Row[];
  return rows.map(testRecordRowToDto);
}

/** 单条（tenant 隔离；他租户 id = null，route 层转 404）。 */
export async function getTestRecordDb(tenantId: string, id: string): Promise<Row | null> {
  const rows = (await db
    .select()
    .from(trec)
    .where(and(eq(trec.id, id), eq(trec.tenantId, tenantId)))
    .limit(1)) as Row[];
  return rows[0] ? testRecordRowToDto(rows[0]) : null;
}

/** INSERT（route 组含 id 完整 DTO，id 保留路由 TR-<base36> 模式；tenantId 恒取 claim）。 */
export async function createTestRecordDb(tenantId: string, dto: Row): Promise<Row> {
  const values: Row = { tenantId };
  for (const [k, v] of Object.entries(dto)) {
    if (k === "tenantId") continue;
    if (k in trec) values[k] = v;
  }
  const rows = (await db
    .insert(trec)
    .values(values as never)
    .returning()) as Row[];
  return testRecordRowToDto(rows[0]!);
}

/** PATCH 合并更新（id/tenantId 不可改写；updatedAt 服务端盖戳）。 */
export async function updateTestRecordDb(
  tenantId: string,
  id: string,
  patch: Row,
): Promise<Row | null> {
  const set: Row = { updatedAt: new Date().toISOString() };
  for (const [k, v] of Object.entries(patch)) {
    if (k === "id" || k === "tenantId") continue;
    if (!(k in trec)) continue;
    set[k] = v;
  }
  const rows = (await db
    .update(trec)
    .set(set as never)
    .where(and(eq(trec.id, id), eq(trec.tenantId, tenantId)))
    .returning()) as Row[];
  return rows[0] ? testRecordRowToDto(rows[0]) : null;
}

/** 人工改判（M03.F03.I11）：verdict 整体覆盖 + updatedAt。 */
export async function updateTestRecordVerdictDb(
  tenantId: string,
  id: string,
  verdict: string,
): Promise<Row | null> {
  return updateTestRecordDb(tenantId, id, { verdict });
}

/** DELETE（幂等 boolean；tenant 隔离）。 */
export async function deleteTestRecordDb(tenantId: string, id: string): Promise<boolean> {
  const deleted = await db
    .delete(trec)
    .where(and(eq(trec.id, id), eq(trec.tenantId, tenantId)))
    .returning({ id: trec.id });
  return deleted.length > 0;
}
