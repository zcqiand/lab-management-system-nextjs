// M03.F03.I08 / M03.F03.I09 — 检测记录列表 / 创建 API fnTest（清「已上线但无测试引用」软告警）。
//
// 直接 import 路由 handler + 构造 Request（同 m98-wiring 模式，不动 nextjs dev server）。
// B1 Phase3：route 数据源 fixtures → PG——本文件改 PG 自播（marker FK 链），
// POST 后立刻 GET 断言可见，测完 PG 直删不留种子。契约键 = ext（orval 生成物
// SSOT；mock 版 data 回显是 spread 副作用非契约，ADR-0056 采集值落 ext）。
import { describe, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { GET, POST } from "@/app/api/test-records/route";
import { LabJwtSigner } from "@/lib/auth/jwt";
import { fnTest } from "../fn";

// BFF 全域 token 化（2026-09-23 P3）：路由按 Bearer tenant_id claim 过滤，
// 直接调 handler 的测试自带 acme token（种子租户收口后的 tenant_key 世界，2026-11-02 种子 acme 收口批）
const signer = new LabJwtSigner(
  "dev-key-32-bytes-minimum-length!",
  "lab-management-system",
  3600,
  604800,
);
const AUTHZ = `Bearer ${signer.issue("USER-A", "acme")}`;

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";
const MARK = "__tr_dom_";
const NOW_STAMP = "2026-11-14T00:00:00Z";
let pgsql: ReturnType<typeof postgres> | null = null;

function req(url: string, init?: RequestInit) {
  return new Request(url, {
    ...init,
    headers: { authorization: AUTHZ, ...(init?.headers as Record<string, string>) },
  });
}

beforeAll(async () => {
  pgsql = postgres(DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  await pgsql`select 1 as ok`;
  await pgsql`delete from test_records where sample_id like ${MARK + "%"}`;
  await pgsql`delete from samples where id like ${MARK + "%"}`;
  await pgsql`delete from inspection_parameters where code like ${MARK + "%"}`;
  await pgsql`delete from sample_receipts where id like ${MARK + "%"}`;
  await pgsql`delete from inspection_report_names where code like ${MARK + "%"}`;
  await pgsql`delete from contracts where id like ${MARK + "%"}`;
  await pgsql`insert into contracts (id, contract_code, client_unit, project_name, construction_unit, witness_unit, witness, status, created_at, updated_at, tenant_id)
    values (${MARK + "C"}, ${"HT-TR-DOM"}, ${"甲方单位"}, ${"测试项目"}, ${"施工单位"}, ${"见证单位"}, ${"见证人"}, ${"active"}, ${NOW_STAMP}, ${NOW_STAMP}, ${"acme"})`;
  await pgsql`insert into inspection_report_names (code, name, template_path, sort_order, created_at, updated_at)
    values (${MARK + "CAT"}, ${"dom测试类别"}, ${"templates/tr-dom"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  await pgsql`insert into sample_receipts (id, contract_id, commission_code, commission_date, category_code, received_by, sample_source, test_category, retest_mode, ext, flow_status, flow_history, created_at, updated_at, tenant_id)
    values (${MARK + "R"}, ${MARK + "C"}, ${"WT-TR-DOM"}, ${"2026-11-14"}, ${MARK + "CAT"}, ${"收样人"}, ${"委托送检"}, ${"常规"}, ${"none"}, ${"{}"}, ${"receiving"}, ${"[]"}, ${NOW_STAMP}, ${NOW_STAMP}, ${"acme"})`;
  await pgsql`insert into inspection_parameters (code, name, raw_name, canonical_name, sort_order, created_at, updated_at)
    values (${MARK + "IP"}, ${"dom测试参数"}, ${"A"}, ${"A"}, 9999, ${NOW_STAMP}, ${NOW_STAMP})`;
  const insSample = (id: string) =>
    pgsql!`insert into samples (id, receipt_id, sample_code, sample_name, ext, created_at, updated_at, tenant_id)
      values (${id}, ${MARK + "R"}, ${id}, ${"dom样品"}, ${"{}"}, ${NOW_STAMP}, ${NOW_STAMP}, ${"acme"})`;
  await insSample(MARK + "S1");
  await insSample(MARK + "S2"); // I09 用全新 sampleId 保证过滤 total===1
  await pgsql`insert into test_records (id, sample_id, parameter_code, requirement, result, ext, created_at, updated_at, tenant_id)
    values (${MARK + "T1"}, ${MARK + "S1"}, ${MARK + "IP"}, ${"≥30"}, ${"pass"}, ${"{}"}, ${NOW_STAMP}, ${NOW_STAMP}, ${"acme"})`;
});

afterAll(async () => {
  if (!pgsql) return;
  await pgsql`delete from test_records where sample_id like ${MARK + "%"}`;
  await pgsql`delete from samples where id like ${MARK + "%"}`;
  await pgsql`delete from inspection_parameters where code like ${MARK + "%"}`;
  await pgsql`delete from sample_receipts where id like ${MARK + "%"}`;
  await pgsql`delete from inspection_report_names where code like ${MARK + "%"}`;
  await pgsql`delete from contracts where id like ${MARK + "%"}`;
  await pgsql.end({ timeout: 1 });
  pgsql = null;
});

describe("test-records API (M03.F03.I08 / I09)", () => {
  fnTest(
    ["M03.F03.I08"],
    "GET /api/test-records 按 sampleId 过滤 + 分页结构 {items,page,pageSize,total}",
    async () => {
      // PG 自播种子：marker 记录保证非空过滤命中。
      // pageSize=200 显式放宽窗口：list 按 asc(id) 排序 + route 切前 20 条，
      // MARK 行（__tr_dom_* 恒排 TR-FM-* 种子之后，151 行的第 151 位）在默认
      // 首页窗口外——首屏窗口×测试数据累积假红族（e2e 指纹同源），这里取全量断言。
      const anyList = await GET(req("http://test/api/test-records?pageSize=200"));
      expect(anyList.status).toBe(200);
      const seeded = ((await anyList.json()) as { items: Array<{ sampleId: string }> })
        .items;
      expect(seeded.some((t) => t.sampleId === MARK + "S1")).toBe(true);

      const res = await GET(
        req(`http://test/api/test-records?sampleId=${encodeURIComponent(MARK + "S1")}`),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        items: Array<{ sampleId: string }>;
        page: number;
        pageSize: number;
        total: number;
      };
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.items.every((t) => t.sampleId === MARK + "S1")).toBe(true);
      expect(body.total).toBe(body.items.length);
      expect(body.page).toBe(1);
    },
  );

  fnTest(
    ["M03.F03.I09"],
    "POST /api/test-records 创建后返回 201 带 TR- 前缀 id，GET 立即可见；清理不留种子",
    async () => {
      const res = await POST(
        req("http://test/api/test-records", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            sampleId: MARK + "S2",
            parameterCode: MARK + "IP",
            // ADR-0056：动态表单采集原值随 ext 进（requirementCode 已随契约删除）
            ext: { loads: [100, 101, 102], note: "三点试件" },
            requirement: "≥42.5",
            result: "48.2",
          }),
        }),
      );
      expect(res.status).toBe(201);
      const created = (await res.json()) as {
        id: string;
        sampleId: string;
        ext: Record<string, unknown>;
        requirementCode?: string;
      };
      expect(created.id).toMatch(/^TR-/);
      expect(created.sampleId).toBe(MARK + "S2");
      // ADR-0056：ext 原值回显；requirementCode 已随契约删除（不落不回显）
      expect(created.ext).toEqual({ loads: [100, 101, 102], note: "三点试件" });
      expect(created.requirementCode).toBeUndefined();

      const after = await GET(
        req(`http://test/api/test-records?sampleId=${MARK + "S2"}`),
      );
      const afterBody = (await after.json()) as {
        items: Array<{ id: string }>;
        total: number;
      };
      expect(afterBody.items.some((t) => t.id === created.id)).toBe(true);
      // total 是过滤后条数：全新 sampleId 下应恰好只有刚创建的这 1 条
      expect(afterBody.total).toBe(1);

      // 清理：route 落 PG 真库，按 id 直删避免污染其他测试
      await pgsql!`delete from test_records where id = ${created.id}`;
    },
  );
});
