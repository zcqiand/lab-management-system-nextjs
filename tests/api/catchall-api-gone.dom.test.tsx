// catch-all 路由对 /api/* 必须让路（REQ-2026-044 批② CT 定性普查实锤）。
//
// 背景：src/app/(console)/[...path] 是 SPA history-fallback catch-all——批②
// M06/M04 route 摘除后，未知 /api/* 路径落到此页，渲染 HTML 壳并以 200 应答
// （家族指纹「catch-all HTML(200) 假红」：CT gone 断言被 200 伪绿蒙蔽）。
// 修法：/api/* 一律 notFound()——API 面未知路径必须 404，catch-all 只服务页面路由。
//
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const { notFoundMock, useParamsMock } = vi.hoisted(() => ({
  notFoundMock: vi.fn(),
  useParamsMock: vi.fn<() => { path?: string[] }>(() => ({})),
}));

vi.mock("next/navigation", () => ({
  useParams: useParamsMock,
  notFound: notFoundMock,
}));
vi.mock("@/components/app/sidebar-nav", () => ({
  useBackendMenus: () => ({ data: [] }),
}));

import CatchAllPage from "@/app/(console)/[...path]/page";

describe("catch-all page yields to unknown /api paths", () => {
  beforeEach(() => {
    notFoundMock.mockClear();
    useParamsMock.mockClear();
  });

  it("api 前缀路径调用 notFound（不渲染页面壳）", () => {
    useParamsMock.mockReturnValue({ path: ["api", "inspection", "specialties"] });
    render(<CatchAllPage />);
    expect(notFoundMock).toHaveBeenCalled();
  });

  it("api 深层任意段同样让路", () => {
    useParamsMock.mockReturnValue({ path: ["api", "catalog", "brands"] });
    render(<CatchAllPage />);
    expect(notFoundMock).toHaveBeenCalled();
  });

  it("页面路由不触发 notFound（history-fallback 语义保留）", () => {
    useParamsMock.mockReturnValue({ path: ["inspection-specialties"] });
    render(<CatchAllPage />);
    expect(notFoundMock).not.toHaveBeenCalled();
  });
});
