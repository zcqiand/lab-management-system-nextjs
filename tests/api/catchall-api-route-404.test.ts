// /api/[...not-found] catch-all route —— API 面未知路径 404 JSON（REQ-2026-044 批②）。
//
// 背景：M06/M04 route 面摘除后，未知 /api/* 落到 (console)/[...path] 页面壳，
// HTML 200 应答（家族指纹「catch-all HTML(200) 假红」；页面级 notFound() 在
// dev 流式响应下状态码仍是 200，不可依赖）。本 route 以静态段 /api 更高优先级
// 截住全部未匹配 /api/*，按家族 NOT_FOUND 信封应答 404。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { describe, expect, it } from "vitest";

import { NextRequest } from "next/server";

import { DELETE, GET, PATCH, POST, PUT } from "@/app/api/[...not-found]/route";

const REQ = new NextRequest("http://localhost:5201/api/inspection/specialties");

function ctx(segments: string[]) {
  return { params: Promise.resolve({ "not-found": segments }) };
}

describe("api catch-all route answers 404 envelope", () => {
  it("GET 未知 api 路径 404 + NOT_FOUND 信封", async () => {
    const res = await GET(REQ, ctx(["inspection", "specialties"]));
    expect(res.status).toBe(404);
    const body = (await res.json()) as { code?: string };
    expect(body.code).toBe("NOT_FOUND");
  });

  it("GET 单段未知路径同样 404", async () => {
    const res = await GET(REQ, ctx(["catalog"]));
    expect(res.status).toBe(404);
  });

  it("POST/PUT/PATCH/DELETE 同信封 404（写方法不留 405 缝）", async () => {
    for (const handler of [POST, PUT, PATCH, DELETE]) {
      const res = await handler(REQ, ctx(["inspection", "objects"]));
      expect(res.status).toBe(404);
      const body = (await res.json()) as { code?: string };
      expect(body.code).toBe("NOT_FOUND");
    }
  });

  it("PATCH 也应 404", async () => {
    const res = await PATCH(REQ, ctx(["test-records", "TR-x", "verdict"]));
    expect(res.status).toBe(404);
  });
});
