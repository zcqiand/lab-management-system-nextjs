// src/lib/db-queries-calc-techreq.ts — calc-methods / tech-req 域 DB 函数。
// 从 db-queries.ts 拆出（本文件经 db-queries.ts re-export，消费面不变）：
// 2026-11-14 批6 书写期长 CJK Edit 连续三欠坏片段（ledger 有实录），按
// 「长 CJK 生成退化→停手→确定性变换重拼」纪律拆短文件降风险。
// R6-1: calc PK 3 键(object,parameter,standard)，复合键路径仅 2 段(object,parameter)
//       ——2 键路径 = standard 升序首个；DELETE 删该 obj+param 全部 standard 行
//       （lab_dev 实存歧义组 OBJ-SP01-P1/IP-0003×2 std；前端零消费复合键路径）。
// R6-2: 契约 testingStandardCode 可空，但 DB NN（standard 兼 PK+FK 成员）、
//       techreq comparison NN 无默认——POST 缺必填列由 route 层 400 指名（fail-fast
//       禁兜底），db 层零缺省填充。
// R6-3: 两表无 tenant_id = 平台级编目（springboot @IdClass 注释同语义）——
//       全域无租户过滤，认证但全局（standards 域早前批形状）。
import { and, asc, eq, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { rowToDto as toDto } from "./db-map";

type Row = Record<string, unknown>;

/** 编目行 DTO：null/undefined 键剔除 + Date→ISO（summaryRowToDto 同款）。 */
function catalogRowToDto(row: Row): Row {
  const dto = toDto(row);
  for (const k of Object.keys(dto)) {
    const v = dto[k];
    if (v === null || v === undefined) delete dto[k];
    else if (v instanceof Date) dto[k] = v.toISOString();
  }
  return dto;
}

export interface ListCalcMethodsQuery {
  inspectionObjectCode?: string;
  inspectionParameterCode?: string;
  testingStandardCode?: string;
}

/** 列表（平台级编目无租户过滤，R6-3；三键独立等值过滤）。ORDER BY standard asc。 */
export async function listCalcMethodsDb(q: ListCalcMethodsQuery): Promise<Row[]> {
  const cm = schema.inspectionCalculationMethods;
  const conds: SQL[] = [];
  if (q.inspectionObjectCode)
    conds.push(eq(cm.inspectionObjectCode, q.inspectionObjectCode));
  if (q.inspectionParameterCode)
    conds.push(eq(cm.inspectionParameterCode, q.inspectionParameterCode));
  if (q.testingStandardCode)
    conds.push(eq(cm.testingStandardCode, q.testingStandardCode));
  const rows = (await db
    .select()
    .from(cm)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(cm.testingStandardCode))) as Row[];
  return rows.map(catalogRowToDto);
}

/** 单条（2 键路径 = standard 升序首个，R6-1；未命中 → null）。 */
export async function getCalcMethodDb(obj: string, param: string): Promise<Row | null> {
  const cm = schema.inspectionCalculationMethods;
  const rows = (await db
    .select()
    .from(cm)
    .where(and(eq(cm.inspectionObjectCode, obj), eq(cm.inspectionParameterCode, param)))
    .orderBy(asc(cm.testingStandardCode))
    .limit(1)) as Row[];
  return rows[0] ? catalogRowToDto(rows[0]) : null;
}

/** INSERT（dup 3 键预查 → false，route 层批6 R6-2 同族「已存在」语义）。 */
export async function createCalcMethodDb(dto: Row): Promise<Row | false> {
  const cm = schema.inspectionCalculationMethods;
  const dup = await db
    .select({ o: cm.inspectionObjectCode })
    .from(cm)
    .where(
      and(
        eq(cm.inspectionObjectCode, String(dto.inspectionObjectCode ?? "")),
        eq(cm.inspectionParameterCode, String(dto.inspectionParameterCode ?? "")),
        eq(cm.testingStandardCode, String(dto.testingStandardCode ?? "")),
      ),
    )
    .limit(1);
  if (dup.length > 0) return false;
  const vals = Object.fromEntries(Object.entries(dto).filter(([k]) => k in cm));
  const inserted = (await db
    .insert(cm)
    .values(vals as never)
    .returning()) as Row[];
  return catalogRowToDto(inserted[0]!);
}

/** PATCH 合并（作用于 2 键路径首个行，R6-1；PK 三键不可被 patch 改写；盖戳）。 */
export async function updateCalcMethodDb(
  obj: string,
  param: string,
  patch: Row,
): Promise<Row | null> {
  const cm = schema.inspectionCalculationMethods;
  const first = (await db
    .select()
    .from(cm)
    .where(and(eq(cm.inspectionObjectCode, obj), eq(cm.inspectionParameterCode, param)))
    .orderBy(asc(cm.testingStandardCode))
    .limit(1)) as Row[];
  if (!first[0]) return null;
  const vals: Row = { updatedAt: new Date().toISOString() };
  for (const [k, v] of Object.entries(patch)) {
    if (
      ["inspectionObjectCode", "inspectionParameterCode", "testingStandardCode"].includes(
        k,
      )
    )
      continue;
    if (!(k in cm)) continue;
    vals[k] = v;
  }
  const rows = (await db
    .update(cm)
    .set(vals as never)
    .where(
      and(
        eq(cm.inspectionObjectCode, String(first[0].inspectionObjectCode)),
        eq(cm.inspectionParameterCode, String(first[0].inspectionParameterCode)),
        eq(cm.testingStandardCode, String(first[0].testingStandardCode)),
      ),
    )
    .returning()) as Row[];
  return rows[0] ? catalogRowToDto(rows[0]) : null;
}

/** DELETE 2 键路径（删该 obj+param 全部 standard 行；幂等 boolean）。 */
export async function deleteCalcMethodDb(obj: string, param: string): Promise<boolean> {
  const cm = schema.inspectionCalculationMethods;
  const deleted = await db
    .delete(cm)
    .where(and(eq(cm.inspectionObjectCode, obj), eq(cm.inspectionParameterCode, param)))
    .returning({ o: cm.inspectionObjectCode });
  return deleted.length > 0;
}

export interface ListTechReqQuery {
  inspectionObjectCode?: string;
  inspectionParameterCode?: string;
  judgmentStandardCode?: string;
}

/** 列表（平台级编目；三键独立等值过滤）。ORDER BY standard asc + 变体稳定序（V020：sort_order→brand→model→spec→grade→sieve 全 PK 兜底，防翻页/首行漂移）。 */
export async function listTechReqDb(q: ListTechReqQuery): Promise<Row[]> {
  const trq = schema.inspectionTechnicalRequirements;
  const conds: SQL[] = [];
  if (q.inspectionObjectCode)
    conds.push(eq(trq.inspectionObjectCode, q.inspectionObjectCode));
  if (q.inspectionParameterCode)
    conds.push(eq(trq.inspectionParameterCode, q.inspectionParameterCode));
  if (q.judgmentStandardCode)
    conds.push(eq(trq.judgmentStandardCode, q.judgmentStandardCode));
  const rows = (await db
    .select()
    .from(trq)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(
      asc(trq.judgmentStandardCode),
      asc(trq.sortOrder),
      asc(trq.brand),
      asc(trq.model),
      asc(trq.spec),
      asc(trq.grade),
      asc(trq.sieve),
    )) as Row[];
  return rows.map(catalogRowToDto);
}

/** 单条（三元组精确命中 '' 哨兵行，账 51 人裁：变体列全 '' 才算命中，变体行不入三键寻址；0016 起 conditions 在哨兵键集；未命中 → null）。 */
export async function getTechReqDb(
  obj: string,
  param: string,
  std: string,
): Promise<Row | null> {
  const trq = schema.inspectionTechnicalRequirements;
  const rows = (await db
    .select()
    .from(trq)
    .where(
      and(
        eq(trq.inspectionObjectCode, obj),
        eq(trq.inspectionParameterCode, param),
        eq(trq.judgmentStandardCode, std),
        eq(trq.conditions, ""),
        eq(trq.brand, ""),
        eq(trq.model, ""),
        eq(trq.spec, ""),
        eq(trq.grade, ""),
        eq(trq.sieve, ""),
      ),
    )
    .limit(1)) as Row[];
  return rows[0] ? catalogRowToDto(rows[0]) : null;
}

/** INSERT（dup 9 键预查 → false，V020 PK 扩维 + 0016 conditions 入 PK；变体列 undefined 归一 ''——'' 哨兵=不限维度）。 */
export async function createTechReqDb(dto: Row): Promise<Row | false> {
  const trq = schema.inspectionTechnicalRequirements;
  const dup = await db
    .select({ o: trq.inspectionObjectCode })
    .from(trq)
    .where(
      and(
        eq(trq.inspectionObjectCode, String(dto.inspectionObjectCode ?? "")),
        eq(trq.inspectionParameterCode, String(dto.inspectionParameterCode ?? "")),
        eq(trq.judgmentStandardCode, String(dto.judgmentStandardCode ?? "")),
        eq(trq.conditions, String(dto.conditions ?? "")),
        eq(trq.brand, String(dto.brand ?? "")),
        eq(trq.model, String(dto.model ?? "")),
        eq(trq.spec, String(dto.spec ?? "")),
        eq(trq.grade, String(dto.grade ?? "")),
        eq(trq.sieve, String(dto.sieve ?? "")),
      ),
    )
    .limit(1);
  if (dup.length > 0) return false;
  const vals = Object.fromEntries(Object.entries(dto).filter(([k]) => k in trq));
  // 终审 Important #1（2026-11-15）：契约 optional 面合法的显式 null 变体列——
  // dup 预查按 '' 判重，insert vals 透传 null 则 23502→500（DEFAULT 不兜底显式
  // NULL）——落库前与 dup 预查同款归一（终审 fix pass；0016 起 conditions 在族）
  for (const k of ["brand", "model", "spec", "grade", "sieve", "conditions"]) {
    if (vals[k] === null || vals[k] === undefined) vals[k] = "";
  }
  const inserted = (await db
    .insert(trq)
    .values(vals as never)
    .returning()) as Row[];
  return catalogRowToDto(inserted[0]!);
}

/** PATCH 合并（三元组路径 = 精确命中 '' 哨兵行，账 51 人裁：变体列全 '' 才算命中；PK 9 键成员不可被 patch 改写（0016 起 conditions 在族）；盖戳；未命中 → null）。 */
export async function updateTechReqDb(
  obj: string,
  param: string,
  std: string,
  patch: Row,
): Promise<Row | null> {
  const trq = schema.inspectionTechnicalRequirements;
  const vals: Row = { updatedAt: new Date().toISOString() };
  for (const [k, v] of Object.entries(patch)) {
    if (
      [
        "inspectionObjectCode",
        "inspectionParameterCode",
        "judgmentStandardCode",
        "conditions",
        "brand",
        "model",
        "spec",
        "grade",
        "sieve",
      ].includes(k)
    )
      continue;
    if (k in trq) vals[k] = v;
  }
  const rows = (await db
    .update(trq)
    .set(vals as never)
    .where(
      and(
        eq(trq.inspectionObjectCode, obj),
        eq(trq.inspectionParameterCode, param),
        eq(trq.judgmentStandardCode, std),
        eq(trq.conditions, ""),
        eq(trq.brand, ""),
        eq(trq.model, ""),
        eq(trq.spec, ""),
        eq(trq.grade, ""),
        eq(trq.sieve, ""),
      ),
    )
    .returning()) as Row[];
  return rows[0] ? catalogRowToDto(rows[0]) : null;
}

/** DELETE（三元组路径 = 精确删 '' 哨兵行，账 51 人裁：变体族保留（旧「删全族」作废）；幂等 boolean）。 */
export async function deleteTechReqDb(
  obj: string,
  param: string,
  std: string,
): Promise<boolean> {
  const trq = schema.inspectionTechnicalRequirements;
  const deleted = await db
    .delete(trq)
    .where(
      and(
        eq(trq.inspectionObjectCode, obj),
        eq(trq.inspectionParameterCode, param),
        eq(trq.judgmentStandardCode, std),
        eq(trq.conditions, ""),
        eq(trq.brand, ""),
        eq(trq.model, ""),
        eq(trq.spec, ""),
        eq(trq.grade, ""),
        eq(trq.sieve, ""),
      ),
    )
    .returning({ o: trq.inspectionObjectCode });
  return deleted.length > 0;
}
