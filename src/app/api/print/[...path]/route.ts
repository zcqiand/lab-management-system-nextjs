// /api/print/* 薄代理 —— print 立项批次 Task 10（锚 shared 契约 M06.F11 print 三端点）。
//
// 契约面：同源 /api/print/* → 逐字转发 PRINT_SERVICE_URL（print 服务 5215）。
//   - GET  /api/print/templates                     → 模板清单（JSON）
//   - GET  /api/print/templates/{code}/schema       → 模板 schema（JSON）
//   - POST /api/print/render                        → 渲染 PDF（application/pdf 字节）
//
// 语义：
//   - PRINT_SERVICE_URL **无默认值**（ADR-0019 禁 env 兜底）——缺失 → 500
//     SERVICE_MISCONFIGURED，不发上游请求
//   - 租户身份=Bearer JWT 的 tenant_id claim（print 侧 AuthConfig requireTenant，
//     R16 口径：401=无/坏 token、403=有效 token 缺 claim）——代理透传 Authorization
//     头即可，无独立租户头；不改写、不校验（nextjs requireTenant 语义面归 Task 12）
//   - 状态码与响应体原样回传：上游 400 FIELD_SCHEMA_MISMATCH / 404 TEMPLATE_NOT_FOUND
//     等错误体 {code,message[,missingKeys]} 是 print 侧语义，代理不改写
//   - 上游不可达/超时（print 容器未起/挂死）→ 502 PRINT_SERVICE_UNAVAILABLE 包装，
//     上游异常信息（errno/机器名/IP/栈）不出域——挂账①（2026-12-01 print 收官批，
//     随 print deploy 链批落地）；超时 30s 固定常量（OpenPDF 渲染毫秒级，30s 已是
//     三个数量级余量）
//   - 二进制响应原样回传：ArrayBuffer 透传 + Content-Type 保留（responseType 显式面，
//     浏览器侧 SDK printRenderPrint responseType:'blob' 拿到的就是这里的字节流）
//
// 注：服务端转发直接 fetch 契约面（三端点 path 与 shared 生成 SDK
// src/api/endpoints/print/print.ts 同源逐字）——orval 生成物面向浏览器
// custom-fetch/baseURL 注入，服务端薄代理走原生 fetch 更贴合仓内
// auth/login 代理先例（native-login/login 同款 fetch 转发形状）。

import { NextResponse } from "next/server";

const UPSTREAM_PATH_PREFIX = "/api/print";

/** 上游超时上限：固定常量非 env 键（调优面不进 env 契约，禁默认值兜底纪律不涉） */
const UPSTREAM_TIMEOUT_MS = 30_000;

type RouteContext = { params: { path: string[] } };

/** 薄代理核心：GET/POST 同一转发形状，只差 method。 */
async function proxy(req: Request, ctx: RouteContext): Promise<NextResponse> {
  const base = process.env.PRINT_SERVICE_URL;
  if (!base) {
    return NextResponse.json(
      {
        code: "SERVICE_MISCONFIGURED",
        message:
          "PRINT_SERVICE_URL is required (print service proxy, ADR-0019 no-default)",
      },
      { status: 500 },
    );
  }

  // 逐段拼接 catch-all path（templates / render / templates/{code}/schema），
  // query string 逐字保留（new URL(req.url) 同收敛 NextRequest 与裸 Request 两形态）
  const upstreamUrl = `${base}${UPSTREAM_PATH_PREFIX}/${ctx.params.path.join("/")}${new URL(req.url).search}`;

  // 透传鉴权与请求形状头；租户身份在 JWT claim 内，无独立租户头
  const headers = new Headers();
  const authorization = req.headers.get("authorization");
  if (authorization !== null) headers.set("authorization", authorization);
  const contentType = req.headers.get("content-type");
  if (contentType !== null) headers.set("content-type", contentType);
  const accept = req.headers.get("accept");
  if (accept !== null) headers.set("accept", accept);
  // accept-language：print 侧 AL 头选模板语种（六语化批 2026-12-31 Task 9），缺头不转发
  const acceptLanguage = req.headers.get("accept-language");
  if (acceptLanguage !== null) headers.set("accept-language", acceptLanguage);

  // 上游不可达/超时 → 502 包装（挂账①）：异常 message 含 errno/机器名/IP，
  // 一律不出域，固定文案；上游 4xx/5xx 走下方原样透传通道，不入此 catch
  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      body:
        req.method === "GET" || req.method === "HEAD"
          ? undefined
          : await req.arrayBuffer(),
    });
  } catch {
    return NextResponse.json(
      {
        code: "PRINT_SERVICE_UNAVAILABLE",
        message: "print service unreachable or timed out",
      },
      { status: 502 },
    );
  }

  // 响应原样回传：状态码 + 字节 + Content-Type（二进制 PDF 与 JSON 同一通道）
  const body = await upstream.arrayBuffer();
  const resHeaders = new Headers();
  const upstreamContentType = upstream.headers.get("content-type");
  if (upstreamContentType !== null) resHeaders.set("content-type", upstreamContentType);

  return new NextResponse(body, { status: upstream.status, headers: resHeaders });
}

// req 形状=裸 Request（NextRequest 是其子类型，Next 运行时传入兼容——代理只消费
// url/method/headers/arrayBuffer 基面，也让测试可用裸 Request 构造零 next 依赖）
export async function GET(req: Request, ctx: RouteContext) {
  return proxy(req, ctx);
}

export async function POST(req: Request, ctx: RouteContext) {
  return proxy(req, ctx);
}
