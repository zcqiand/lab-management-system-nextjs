// fixtures 域路由 token 化 — BFF 全域 token 化 P3（ADR-0019）。
//
// 契约（与 aspnetcore 同语义）：
//   租户过滤域（PG 行带 tenant_id）：samples / test-records / summary(+stats)
//   —— GET 按 token 租户过滤、POST stamp claim
//   认证但全局域（批6 R6-3：PG 表无租户列=平台级编目）：calculation-methods /
//   technical-requirements / param-interfaces / inspection links —— 只加 401 门
// 直接 import 路由 handler + 构造 Request（同 test-records.dom.test.tsx 模式）。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
// B1 Phase3：全部 route 已翻 PG——本文件各域测试用 marker FK 链 PG 自播，
// fixtures 数组不再是真源。
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import type { NextRequest } from "next/server";
import postgres from "postgres";
import { LabJwtSigner } from "@/lib/auth/jwt";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54321/lab_test";
const FT_MARK = "__ft_token_";
const FT_NOW = "2026-11-14T00:00:00Z";
const FT_RCP = FT_MARK + "R";
const FT_SAMPLE = FT_MARK + "S";
let ftsql: ReturnType<typeof postgres> | null = null;

// B1 Phase3 9a 批6：全域 route 已翻 PG——本文件各域测试用 marker FK 链 PG 自播
//（contracts → inspection_report_names → sample_receipts → samples；tech-req 另有
// inspection_objects/parameters/standards 父链），fixtures 数组不再是真源。
beforeAll(async () => {
  ftsql = postgres(DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  await ftsql`select 1 as ok`;
  await ftsql`delete from samples where sample_code like ${FT_MARK + "%"}`;
  await ftsql`delete from sample_receipts where id like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_report_names where code like ${FT_MARK + "%"}`;
  await ftsql`delete from contracts where id like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_technical_requirements where inspection_object_code like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_objects where code like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_parameters where code like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_standards where code like ${FT_MARK + "%"}`;
  await ftsql`insert into contracts (id, contract_code, client_unit, project_name, construction_unit, witness_unit, witness, status, created_at, updated_at, tenant_id)
    values (${FT_MARK + "C"}, ${"HT-FT-TOKEN"}, ${"甲方单位"}, ${"测试项目"}, ${"施工单位"}, ${"见证单位"}, ${"见证人"}, ${"active"}, ${FT_NOW}, ${FT_NOW}, ${"acme"})`;
  await ftsql`insert into inspection_report_names (code, name, template_path, sort_order, created_at, updated_at)
    values (${FT_MARK + "CAT"}, ${"ft测试类别"}, ${"templates/ft"}, 9999, ${FT_NOW}, ${FT_NOW})`;
  await ftsql`insert into sample_receipts (id, contract_id, commission_code, commission_date, category_code, received_by, sample_source, test_category, retest_mode, ext, flow_status, flow_history, created_at, updated_at, tenant_id)
    values (${FT_RCP}, ${FT_MARK + "C"}, ${"WT-FT-TOKEN"}, ${"2026-11-14"}, ${FT_MARK + "CAT"}, ${"收样人"}, ${"委托送检"}, ${"常规"}, ${"none"}, ${"{}"}, ${"receiving"}, ${"[]"}, ${FT_NOW}, ${FT_NOW}, ${"acme"})`;
  await ftsql`insert into samples (id, receipt_id, sample_code, sample_name, ext, created_at, updated_at, tenant_id)
    values (${FT_SAMPLE}, ${FT_RCP}, ${FT_MARK + "SEED"}, ${"ft种子样品"}, ${"{}"}, ${FT_NOW}, ${FT_NOW}, ${"acme"})`;
  // tech-req PG 自播父链（批6 R6-3：平台级编目无租户过滤——测试改自播形状）
  await ftsql`insert into inspection_objects (code, source_project_no, source_project_name, name, created_at, updated_at)
    values (${FT_MARK + "OBJ"}, ${"FT"}, ${"ft源项目"}, ${"ft对象"}, ${FT_NOW}, ${FT_NOW})`;
  await ftsql`insert into inspection_parameters (code, name, raw_name, canonical_name, created_at, updated_at)
    values (${FT_MARK + "IP"}, ${"ft参数"}, ${"A"}, ${"A"}, ${FT_NOW}, ${FT_NOW})`;
  await ftsql`insert into inspection_standards (code, name, created_at, updated_at)
    values (${FT_MARK + "STD"}, ${"ft标准"}, ${FT_NOW}, ${FT_NOW})`;
});

afterAll(async () => {
  if (!ftsql) return;
  await ftsql`delete from inspection_technical_requirements where inspection_object_code like ${FT_MARK + "%"}`;
  await ftsql`delete from samples where sample_code like ${FT_MARK + "%"}`;
  await ftsql`delete from sample_receipts where id like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_report_names where code like ${FT_MARK + "%"}`;
  await ftsql`delete from contracts where id like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_objects where code like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_parameters where code like ${FT_MARK + "%"}`;
  await ftsql`delete from inspection_standards where code like ${FT_MARK + "%"}`;
  await ftsql.end({ timeout: 1 });
  ftsql = null;
});

const signer = new LabJwtSigner(
  "dev-key-32-bytes-minimum-length!",
  "lab-management-system",
  3600,
  604800,
);

const TOKEN_DEMO = `Bearer ${signer.issue("USER-A", "acme")}`;
const TOKEN_SSO = `Bearer ${signer.issue("USER-A", "00000000-0000-0000-0000-000000000001")}`;

function req(url: string, authz?: string, init?: RequestInit): NextRequest {
  // 路由 handler 形参标注 NextRequest，但只消费 Request 面（url/headers/json）——
  // 裸 Request 断言即可（同 test-records.dom.test.tsx 先例的运行时形状）
  return new Request(url, {
    ...init,
    headers: {
      ...(authz ? { authorization: authz } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    },
  }) as unknown as NextRequest;
}

const BASE = "http://localhost:5201/api";

describe("fixtures 域 token 化（BFF 全域 token 化 P3）", () => {
  // ———— 租户过滤域 ————

  it("samples GET：匿名 401；acme token 见 PG 种子行；SSO token 空列表", async () => {
    const { GET } = await import("@/app/api/samples/route");
    expect((await GET(req(`${BASE}/samples`))).status).toBe(401);
    const demo = (await (await GET(req(`${BASE}/samples`, TOKEN_DEMO))).json()) as {
      items: Array<{ tenantId: string }>;
      total: number;
    };
    expect(demo.total).toBeGreaterThan(0);
    expect(demo.items.every((s) => s.tenantId === "acme")).toBe(true);
    const sso = (await (await GET(req(`${BASE}/samples`, TOKEN_SSO))).json()) as {
      total: number;
    };
    expect(sso.total).toBe(0);
  });

  it("samples POST：匿名 401；token 租户 stamp（body.tenantId 不被信任）", async () => {
    const { POST } = await import("@/app/api/samples/route");
    const body = JSON.stringify({
      receiptId: FT_RCP,
      sampleCode: FT_MARK + "POSTED",
      tenantId: "TENANT-EVIL",
    });
    expect(
      (await POST(req(`${BASE}/samples`, undefined, { method: "POST", body }))).status,
    ).toBe(401);
    const res = await POST(req(`${BASE}/samples`, TOKEN_DEMO, { method: "POST", body }));
    expect(res.status).toBe(201);
    const created = (await res.json()) as { id: string; tenantId: string };
    expect(created.tenantId).toBe("acme");
    // 清理：route 落 PG 真库，按 id 直删
    await ftsql!`delete from samples where id = ${created.id}`;
  });

  it("samples [id]：他租户 id 不可见不可改不可删（404 语义）", async () => {
    const { GET, PUT, DELETE } = await import("@/app/api/samples/[id]/route");
    const anyId = FT_SAMPLE;
    expect(
      (
        await GET(req(`${BASE}/samples/${anyId}`, TOKEN_SSO), {
          params: { id: anyId },
        } as never)
      ).status,
    ).toBe(404);
    expect(
      (
        await PUT(
          req(`${BASE}/samples/${anyId}`, TOKEN_SSO, {
            method: "PUT",
            body: JSON.stringify({ sampleCode: "hacked" }),
          }),
          { params: { id: anyId } } as never,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await DELETE(req(`${BASE}/samples/${anyId}`, TOKEN_SSO), {
          params: { id: anyId },
        } as never)
      ).status,
    ).toBe(404);
    // 本租户 token 可见（PG 种子行未被破坏）
    expect(
      (
        await GET(req(`${BASE}/samples/${anyId}`, TOKEN_DEMO), {
          params: { id: anyId },
        } as never)
      ).status,
    ).toBe(200);
  });

  it("test-records GET：匿名 401；SSO token 空列表", async () => {
    const { GET } = await import("@/app/api/test-records/route");
    expect((await GET(req(`${BASE}/test-records`))).status).toBe(401);
    const sso = (await (await GET(req(`${BASE}/test-records`, TOKEN_SSO))).json()) as {
      total: number;
    };
    expect(sso.total).toBe(0);
  });

  it("summary：匿名 401；SSO token rows 空但形状完整", async () => {
    const { GET } = await import("@/app/api/summary/route");
    expect((await GET(req(`${BASE}/summary`))).status).toBe(401);
    const body = (await (
      await GET(req(`${BASE}/summary?categoryCode=ALL`, TOKEN_SSO))
    ).json()) as { rows: unknown[]; columns: unknown[] };
    expect(body.rows).toEqual([]);
    expect(body.columns.length).toBeGreaterThan(0);
  });

  it("summary/stats：匿名 401；SSO token 计数归零但形状完整", async () => {
    const { GET } = await import("@/app/api/summary/stats/route");
    expect((await GET(req(`${BASE}/summary/stats`))).status).toBe(401);
    const body = (await (
      await GET(req(`${BASE}/summary/stats`, TOKEN_SSO))
    ).json()) as Record<string, unknown>;
    expect(body["receiptCount"]).toBe(0);
    expect(body["funnelByStage"]).toBeDefined();
  });

  it("technical-requirements：匿名 401；平台级编目无租户过滤（批6 R6-3）；POST 缺 comparison 400 指名；tenantId 不可信键不落不显", async () => {
    const { GET, POST } = await import("@/app/api/technical-requirements/route");
    expect((await GET(req(`${BASE}/technical-requirements`))).status).toBe(401);
    // 平台级：任意 token 看同一全局表；按 marker 标准码过滤可见性
    const demo = (await (
      await GET(
        req(
          `${BASE}/technical-requirements?judgmentStandardCode=${FT_MARK + "STD"}`,
          TOKEN_DEMO,
        ),
      )
    ).json()) as Array<Record<string, unknown>>;
    expect(demo).toEqual([]); // 自播前 marker 过滤 = 空（形状成立）
    const sso = (await (
      await GET(
        req(
          `${BASE}/technical-requirements?judgmentStandardCode=${FT_MARK + "STD"}`,
          TOKEN_SSO,
        ),
      )
    ).json()) as unknown[];
    expect(sso).toEqual([]); // 同一全局表，非租户隔离

    // 缺 comparison → 400 指名（R6-2；库列 NN 无默认，fail-fast）
    const bad = await POST(
      req(`${BASE}/technical-requirements`, TOKEN_DEMO, {
        method: "POST",
        body: JSON.stringify({
          inspectionObjectCode: FT_MARK + "OBJ",
          inspectionParameterCode: FT_MARK + "IP",
          judgmentStandardCode: FT_MARK + "STD",
        }),
      }),
    );
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { message: string }).message).toContain("comparison");

    // tenantId:TENANT-EVIL 不可信键不落不显（平台级无租户列，列集过滤丢弃）
    const res = await POST(
      req(`${BASE}/technical-requirements`, TOKEN_SSO, {
        method: "POST",
        body: JSON.stringify({
          inspectionObjectCode: FT_MARK + "OBJ",
          inspectionParameterCode: FT_MARK + "IP",
          judgmentStandardCode: FT_MARK + "STD",
          comparison: "≥",
          tenantId: "TENANT-EVIL",
        }),
      }),
    );
    expect(res.status).toBe(201);
    const created = (await res.json()) as Record<string, unknown>;
    expect(created["tenantId"]).toBeUndefined();
    // PG 读回（marker 码直查）
    const rows = await ftsql!`select comparison from inspection_technical_requirements
      where inspection_object_code = ${FT_MARK + "OBJ"}`;
    expect(rows.length).toBe(1);
    expect(rows[0]!.comparison).toBe("≥");
  });

  it("technical-requirements 复合键：平台级任意 token 同 200（无租户 404 语义）；不存在三元组 404", async () => {
    const { GET: listGet } = await import("@/app/api/technical-requirements/route");
    const first = (
      (await (
        await listGet(
          req(
            `${BASE}/technical-requirements?judgmentStandardCode=${FT_MARK + "STD"}`,
            TOKEN_DEMO,
          ),
        )
      ).json()) as Array<Record<string, string>>
    )[0];
    expect(first).toBeDefined(); // 上一测试的 marker 行（同文件顺序执行）
    const { GET } =
      await import("@/app/api/technical-requirements/[id]/[parameter]/[standard]/route");
    const params = {
      id: first!["inspectionObjectCode"],
      parameter: first!["inspectionParameterCode"],
      standard: first!["judgmentStandardCode"],
    };
    // 平台级编目：SSO/DEMO 任意 token 都 200（租户隔离语义随 R6-3 退役）
    expect((await GET(req(`${BASE}/tr-x`, TOKEN_SSO), { params } as never)).status).toBe(
      200,
    );
    expect((await GET(req(`${BASE}/tr-x`, TOKEN_DEMO), { params } as never)).status).toBe(
      200,
    );
    // 不存在三元组 → 404
    const missing = {
      id: FT_MARK + "OBJ",
      parameter: FT_MARK + "IP",
      standard: "NO-SUCH-STD",
    };
    expect(
      (await GET(req(`${BASE}/tr-x`, TOKEN_DEMO), { params: missing } as never)).status,
    ).toBe(404);
  });

  // ———— 认证但全局域：只加 401 门 ————

  it("calculation-methods / param-interfaces / inspection links：匿名 401", async () => {
    const { GET: cmGet } = await import("@/app/api/calculation-methods/route");
    expect((await cmGet(req(`${BASE}/calculation-methods`))).status).toBe(401);
    const { GET: piGet } = await import("@/app/api/param-interfaces/route");
    expect((await piGet(req(`${BASE}/param-interfaces`))).status).toBe(401);
    const { GET: linkGet } =
      await import("@/app/api/inspection/links/object-parameter/route");
    expect((await linkGet(req(`${BASE}/inspection/links/object-parameter`))).status).toBe(
      401,
    );
  });
});
