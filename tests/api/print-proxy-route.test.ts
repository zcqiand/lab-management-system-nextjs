// /api/print/* 薄代理路由——print 立项批次 Task 10（锚 shared 契约 M06.F11 print 三端点，
// 注释锚不进标题：fnReporter 正则会误吸作 functional coverage）。
//
// 契约面：同源 /api/print/* → 转发 PRINT_SERVICE_URL（print 服务 5215）。
//   - PRINT_SERVICE_URL 无默认值（ADR-0019 禁 env 兜底）——缺失 → 500 SERVICE_MISCONFIGURED
//   - 透传 Authorization（print 侧租户身份=Bearer JWT 的 tenant_id claim，无独立租户头）
//   - 二进制响应原样回传（Content-Type 不变，字节 ArrayBuffer 透传）
//   - 上游 4xx/5xx 原样透传（404 TEMPLATE_NOT_FOUND / 400 FIELD_SCHEMA_MISMATCH /
//     401 UNAUTHORIZED / 403 FORBIDDEN 均 print 侧语义，代理不改写）
//
// 测试法：global fetch 桩 + vi.resetModules 动态 import route（env 模块顶层快照，
// rules-dispatch.test.ts 同款手法），零网络零真实 print 服务。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PRINT_KEY = "PRINT_SERVICE_URL";
const BASE = "http://127.0.0.1:5215";

const fetchMock = vi.fn();

async function loadRoute() {
  vi.resetModules();
  return await import("@/app/api/print/[...path]/route");
}

const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7

function jsonRes(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeReq(url: string, init?: RequestInit): Request {
  return new Request(url, init);
}

describe("print 薄代理路由", () => {
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    process.env[PRINT_KEY] = BASE;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env[PRINT_KEY] = "";
    vi.restoreAllMocks();
  });

  it("GET templates 转发上游并原样回 JSON（Authorization 透传）", async () => {
    const manifest = [
      { code: "105", name: "混凝土抗压强度报告", fieldCount: 62 },
      { code: "201", name: "钢筋力学性能报告", fieldCount: 30 },
    ];
    fetchMock.mockResolvedValueOnce(jsonRes(manifest));

    const { GET } = await loadRoute();
    const res = await GET(
      makeReq("http://localhost:5201/api/print/templates", {
        headers: { authorization: "Bearer tok-abc" },
      }),
      { params: { path: ["templates"] } },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(manifest);
    // 上游 URL：PRINT_SERVICE_URL + /api/print/... 逐字拼接
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [upstreamUrl, upstreamInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(upstreamUrl)).toBe(`${BASE}/api/print/templates`);
    const fwdHeaders = new Headers(upstreamInit.headers);
    expect(fwdHeaders.get("authorization")).toBe("Bearer tok-abc");
    expect(upstreamInit.method).toBe("GET");
  });

  it("POST render 回 PDF 字节 Content-Type 不变（二进制原样回传）", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(PDF_BYTES.slice().buffer as ArrayBuffer, {
        status: 200,
        headers: { "content-type": "application/pdf" },
      }),
    );

    const { POST } = await loadRoute();
    const reqBody = JSON.stringify({ templateCode: "105", data: { bgmc: "报告" } });
    const res = await POST(
      makeReq("http://localhost:5201/api/print/render", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer tok-pdf" },
        body: reqBody,
      }),
      { params: { path: ["render"] } },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(Array.from(bytes)).toEqual(Array.from(PDF_BYTES));
    // POST body 原样转发
    const [upstreamUrl, upstreamInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(upstreamUrl)).toBe(`${BASE}/api/print/render`);
    expect(upstreamInit.method).toBe("POST");
    expect(new TextDecoder().decode(upstreamInit.body as ArrayBuffer)).toBe(reqBody);
    expect(new Headers(upstreamInit.headers).get("authorization")).toBe("Bearer tok-pdf");
  });

  // 六语化批 2026-12-31 Task 9：accept-language 进透传白名单（print 侧 AL 头选模板语种）
  it("POST render 透传 accept-language 头（不带该头时上游收不到）", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(PDF_BYTES.slice().buffer as ArrayBuffer, {
        status: 200,
        headers: { "content-type": "application/pdf" },
      }),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(PDF_BYTES.slice().buffer as ArrayBuffer, {
        status: 200,
        headers: { "content-type": "application/pdf" },
      }),
    );

    const { POST } = await loadRoute();
    const body = JSON.stringify({ templateCode: "105", fields: {} });
    await POST(
      makeReq("http://localhost:5201/api/print/render", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer tok-al",
          "accept-language": "en",
        },
        body,
      }),
      { params: { path: ["render"] } },
    );
    await POST(
      makeReq("http://localhost:5201/api/print/render", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer tok-al",
        },
        body,
      }),
      { params: { path: ["render"] } },
    );

    const [, withHeader] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [, withoutHeader] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new Headers(withHeader.headers).get("accept-language")).toBe("en");
    expect(new Headers(withoutHeader.headers).get("accept-language")).toBeNull();
  });

  it("模板 schema 子路径逐段拼接（templates/{code}/schema）", async () => {
    const schema = { code: "105", fields: [{ key: "bgmc", required: true }] };
    fetchMock.mockResolvedValueOnce(jsonRes(schema));

    const { GET } = await loadRoute();
    const res = await GET(
      makeReq("http://localhost:5201/api/print/templates/105/schema", {
        headers: { authorization: "Bearer tok-schema" },
      }),
      { params: { path: ["templates", "105", "schema"] } },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(schema);
    expect(String((fetchMock.mock.calls[0] as [string, RequestInit])[0])).toBe(
      `${BASE}/api/print/templates/105/schema`,
    );
  });

  it("PRINT_SERVICE_URL 缺失 → 500 SERVICE_MISCONFIGURED（禁 env 兜底，零上游调用）", async () => {
    delete process.env[PRINT_KEY];

    const { GET } = await loadRoute();
    const res = await GET(makeReq("http://localhost:5201/api/print/templates"), {
      params: { path: ["templates"] },
    });

    expect(res.status).toBe(500);
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe("SERVICE_MISCONFIGURED");
    expect(typeof body.message).toBe("string");
    expect(body.message.length).toBeGreaterThan(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("上游 404 TEMPLATE_NOT_FOUND 原样透传（状态码与错误体不改写）", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonRes(
        { code: "TEMPLATE_NOT_FOUND", message: "print template not found: 999" },
        404,
      ),
    );

    const { GET } = await loadRoute();
    const res = await GET(
      makeReq("http://localhost:5201/api/print/templates/999/schema", {
        headers: { authorization: "Bearer tok-404" },
      }),
      { params: { path: ["templates", "999", "schema"] } },
    );

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe("application/json");
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe("TEMPLATE_NOT_FOUND");
    expect(body.message).toBe("print template not found: 999");
    expect(String((fetchMock.mock.calls[0] as [string, RequestInit])[0])).toBe(
      `${BASE}/api/print/templates/999/schema`,
    );
  });

  // ── 挂账①（2026-12-01 收官批，随 print deploy 链批落地）：上游不可达/超时 →
  // 502 PRINT_SERVICE_UNAVAILABLE 包装，零上游异常信息泄漏（栈内机器名/IP 不出域）。

  it("上游 fetch 抛错（不可达）→ 502 PRINT_SERVICE_UNAVAILABLE，异常信息不泄漏", async () => {
    fetchMock.mockRejectedValueOnce(
      new TypeError("fetch failed: connect ECONNREFUSED 10.0.0.5:5215"),
    );

    const { POST } = await loadRoute();
    const res = await POST(
      makeReq("http://localhost:5201/api/print/render", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer tok-502" },
        body: JSON.stringify({ templateCode: "105", data: {} }),
      }),
      { params: { path: ["render"] } },
    );

    expect(res.status).toBe(502);
    expect(res.headers.get("content-type")).toBe("application/json");
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe("PRINT_SERVICE_UNAVAILABLE");
    expect(typeof body.message).toBe("string");
    expect(body.message.length).toBeGreaterThan(0);
    // 泄漏面：上游异常的机器名/IP/errno 不得出现在响应体
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("ECONNREFUSED");
    expect(raw).not.toContain("10.0.0.5");
    expect(raw).not.toContain("TypeError");
  });

  it("上游 AbortError（超时）→ 同一 502 PRINT_SERVICE_UNAVAILABLE 语义；fetch 带 AbortSignal", async () => {
    fetchMock.mockRejectedValueOnce(
      Object.assign(new Error("The operation was aborted"), { name: "AbortError" }),
    );

    const { GET } = await loadRoute();
    const res = await GET(
      makeReq("http://localhost:5201/api/print/templates", {
        headers: { authorization: "Bearer tok-timeout" },
      }),
      { params: { path: ["templates"] } },
    );

    expect(res.status).toBe(502);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe("PRINT_SERVICE_UNAVAILABLE");
    // 上游调用必须带超时 AbortSignal（裸 fetch 无超时=挂死浏览器面）
    const [, upstreamInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(upstreamInit.signal).toBeInstanceOf(AbortSignal);
  });
});
