// calc 代理 route（POST /api/calc/evaluate + GET /api/calc/records/:recordId）。
//
// R3（spec docs/superpowers/specs/2026-11-23-r3-calc-frontend-design.md G1）：
// 浏览器只打同源 route，route 转发 LAB_RULES_API_URL（rules 5214）。
// 语义表（错误形状透传不加工，rules 定义 400/401/404；nextjs 只新增）：
//   无 Bearer → 本地 401 {"code":"UNAUTHORIZED"} 且 fetch 零调用（menus 先例，
//   不外发裸请求）；上游 2xx/4xx/5xx → 原样透传 status+body；fetch 网络错误
//   （上游不可达）→ 502 {"code":"RULES_UNREACHABLE"}（REQ-2026-023 502 语义）；
//   LAB_RULES_API_URL 缺失 → 500 且 message 指名键名（ADR-0019 部署错误≠上游故障）。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fnTest } from "../fn";

const fetchMock = vi.fn();

const RULES_BASE = "http://localhost:5214";
const EVAL_RESULT = { strengths: [32.5, 33.1], mean: 32.8, errors: [], verdict: "合格" };

function installFetchRouter(
  opts: { reject?: Error; status?: number; body?: unknown } = {},
) {
  fetchMock.mockImplementation(async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (!u.startsWith(RULES_BASE)) return new Response("{}", { status: 404 });
    if (opts.reject) throw opts.reject;
    if (init?.headers && !(init.headers as Record<string, string>).authorization) {
      // rules 侧自身语义：无 Bearer 401（透传用例不该走到这——route 已本地拦）
      return new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401 });
    }
    return new Response(JSON.stringify(opts.body ?? EVAL_RESULT), {
      status: opts.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  });
}

async function postEvaluate(bearer?: string) {
  const { POST } = await import("@/app/api/calc/evaluate/route");
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  return POST(
    new Request("http://localhost:5201/api/calc/evaluate", {
      method: "POST",
      headers,
      body: JSON.stringify({
        formula: "Rm*1000/(3.14159*d*d)",
        contexts: [{ Rm: 500, d: 18 }],
      }),
    }),
  );
}

async function getRecord(bearer: string | undefined, recordId: string) {
  const { GET } = await import("@/app/api/calc/records/[recordId]/route");
  const headers: Record<string, string> = {};
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  return GET(
    new Request(`http://localhost:5201/api/calc/records/${recordId}`, { headers }),
    { params: { recordId } },
  );
}

beforeEach(() => {
  process.env.LAB_RULES_API_URL = RULES_BASE;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("calc 代理 route（R3 spec G1）", () => {
  fnTest(
    ["M06.F10.I01"],
    "代理转发 evaluate：Bearer 与请求体透传 rules，结果原样返回",
    async () => {
      installFetchRouter();
      const res = await postEvaluate("tok-123");
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(EVAL_RESULT);
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(String(url)).toBe(`${RULES_BASE}/api/calc/evaluate`);
      expect((init!.headers as Record<string, string>).authorization).toBe(
        "Bearer tok-123",
      );
      expect(JSON.parse(String(init!.body))).toEqual({
        formula: "Rm*1000/(3.14159*d*d)",
        contexts: [{ Rm: 500, d: 18 }],
      });
    },
  );

  fnTest(
    ["M06.F10.I02"],
    "代理转发 records：动态段拼入上游路径，结果原样返回",
    async () => {
      installFetchRouter();
      const res = await getRecord("tok-123", "rec-42");
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(EVAL_RESULT);
      expect(String(fetchMock.mock.calls[0]![0])).toBe(
        `${RULES_BASE}/api/calc/records/rec-42`,
      );
    },
  );

  it("无 Bearer 本地 401 且不外发（menus 先例，fetch 零调用）", async () => {
    installFetchRouter();
    const res = await postEvaluate();
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code?: string };
    expect(body.code).toBe("UNAUTHORIZED");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("上游错误形状透传不加工（404 语义归 rules）", async () => {
    installFetchRouter({ status: 404, body: { code: "CALC_METHOD_NOT_FOUND" } });
    const res = await getRecord("tok-123", "rec-404");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: "CALC_METHOD_NOT_FOUND" });
  });

  it("rules 不可达返回 502（REQ-2026-023 上游故障语义）", async () => {
    installFetchRouter({ reject: new TypeError("fetch failed") });
    const res = await postEvaluate("tok-123");
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: "RULES_UNREACHABLE" });
  });

  it("env 缺失返回 500 且 message 指名键名（ADR-0019 部署错误）", async () => {
    delete process.env.LAB_RULES_API_URL;
    const res = await postEvaluate("tok-123");
    expect(res.status).toBe(500);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toContain("LAB_RULES_API_URL");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
