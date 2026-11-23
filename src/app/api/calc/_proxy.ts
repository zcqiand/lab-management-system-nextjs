// calc 代理共用面（R3 spec 2026-11-23 G1）：Bearer 校验 → 透传 rules → 错误收口。
//
// 语义表（错误形状透传不加工；nextjs 只新增三个本地语义）：
//   无 Bearer → 401 UNAUTHORIZED（menus 先例，不外发裸请求，fetch 零调用）
//   fetch 网络错误 → 502 RULES_UNREACHABLE（REQ-2026-023 上游故障语义）
//   LAB_RULES_API_URL 缺失 → 500 ENV_MISSING（ADR-0019 部署错误≠上游故障，message 指名键名）
// rules 的 4xx/5xx → 原样透传 status+body（400/401/404 语义由 rules 定义）。
import { NextResponse } from "next/server";

import { requireEnv } from "@/lib/env-required";

// ADR-0019 + 惰性求值：顶层调 requireEnv 会崩 next build 的 Collecting page
// data（照 menus/route.ts 先例放函数内），运行时缺失 throw → 500。
const RULES_BASE = () => requireEnv("LAB_RULES_API_URL");

export function bearerOf(req: Request): string | null {
  const h = req.headers.get("authorization");
  if (!h) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m?.[1] ? m[1].trim() : null;
}

export async function proxyCalc(
  req: Request,
  path: string,
  init: { method: string; body?: string },
): Promise<NextResponse> {
  if (bearerOf(req) === null) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Bearer token required" },
      { status: 401 },
    );
  }
  let base: string;
  try {
    base = RULES_BASE();
  } catch (e) {
    // requireEnv 缺键是部署错误：500 + message 指名键名（与上游不可达分开）。
    return NextResponse.json(
      { code: "ENV_MISSING", message: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
  const headers: Record<string, string> = {
    authorization: req.headers.get("authorization")!,
  };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  try {
    const upstream = await fetch(`${base}${path}`, {
      method: init.method,
      headers,
      body: init.body,
    });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") ?? "application/json",
      },
    });
  } catch {
    // 上游不可达（连接拒绝/DNS/超时）。
    return NextResponse.json({ code: "RULES_UNREACHABLE" }, { status: 502 });
  }
}
