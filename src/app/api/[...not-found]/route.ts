import { NextResponse, type NextRequest } from "next/server";

/**
 * Route Handler /api/[...not-found] —— API 面未知路径 404 JSON catch-all。
 *
 * REQ-2026-044 批②（ADR-0061 2026-12-13 人裁）CT 定性普查实锤：M06/M04 route
 * 面摘除后，未知 /api/* 落到 (console)/[...path] 页面壳，渲染 HTML 壳并以 200
 * 应答——家族指纹「catch-all HTML(200) 假红」（rules-domain-catchall-fake-red
 * 在册）。页面级 notFound() 在 dev 流式响应下状态码仍是 200，不可依赖。
 *
 * 本 route 以静态段 /api 的高路由优先级截住全部未匹配 /api/*（page.tsx 的
 * [...path] 首段是动态段，必输给本 route），按家族 NOT_FOUND 信封 404 应答；
 * 写方法同信封（不留 405 缝——摘面端点对所有动词一律 404，CT expectAllGone
 * 按 404 钉值断言）。
 *
 * 信封形状对齐既有 API 面：{ code: "NOT_FOUND", message: "..." }
 * （contracts/[id]/route.ts 同款）。
 */

function gone(req: NextRequest, segments: string[]): NextResponse {
  return NextResponse.json(
    {
      code: "NOT_FOUND",
      message: `API route not found: ${req.method} /api/${segments.join("/")}`,
    },
    { status: 404 },
  );
}

type RouteCtx = { params: Promise<{ "not-found": string[] }> };

export async function GET(req: NextRequest, ctx: RouteCtx): Promise<NextResponse> {
  return gone(req, (await ctx.params)["not-found"]);
}
export async function POST(req: NextRequest, ctx: RouteCtx): Promise<NextResponse> {
  return gone(req, (await ctx.params)["not-found"]);
}
export async function PUT(req: NextRequest, ctx: RouteCtx): Promise<NextResponse> {
  return gone(req, (await ctx.params)["not-found"]);
}
export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<NextResponse> {
  return gone(req, (await ctx.params)["not-found"]);
}
export async function DELETE(req: NextRequest, ctx: RouteCtx): Promise<NextResponse> {
  return gone(req, (await ctx.params)["not-found"]);
}
