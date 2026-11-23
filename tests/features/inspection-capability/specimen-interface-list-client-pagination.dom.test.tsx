// rules 域直连分页适配（spec docs/superpowers/plans/2026-11-23-rules-domain-direct-connection
// Task 5）——rules 契约不切片：page/pageSize 仅回显、items 全量回。SpecimenInterfaceList
// 改客户端分页：取数 page:1+BIG_PAGE 一次拉全量，渲染 slice((page-1)*PAGE_SIZE, page*PAGE_SIZE)。
// 本文件钉客户端切片行为：首屏条带 / 翻页条带 / 跨页集合不相交（重复行回归锚）/
// 删除后 refetch 切片保持正确。工程适配测试：不挂 fn ID（loadingGating 同款纪律）。
// mock 按 rules 语义恒回全量（忽略 page/pageSize 切片），2×PAGE_SIZE+3=103 条。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { SpecimenInterfaceList } from "@/features/inspection-capability/SpecimenInterfaceList";
import { useAuthStore } from "@/state/authStore";

// 内存饥饿下 jsdom 启动可超 10s——loadingGating.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

const PAGE_SIZE = 50;
const COUNT = 2 * PAGE_SIZE + 3; // 103

const rowOf = (n: number) => {
  const code = `SI-${String(n).padStart(3, "0")}`;
  return {
    id: code,
    code,
    name: `样品界面 ${code}`,
    config: null,
    description: "",
  };
};

/** rules 语义 mock：忽略 page/pageSize 切片恒回全量（total=items.length）；DELETE 真删。 */
function installFullListHandler() {
  let items = Array.from({ length: COUNT }, (_, i) => rowOf(i + 1));
  server.use(
    http.get("*/api/report-name-interfaces", () =>
      HttpResponse.json({ items, total: items.length, page: 1, pageSize: 10000 }),
    ),
    http.delete("*/api/report-name-interfaces/:code", ({ params }) => {
      const code = String(params.code);
      items = items.filter((r) => r.code !== code);
      return HttpResponse.json({});
    }),
  );
}

function loginAsAdmin() {
  useAuthStore.setState({
    user: {
      id: "u-admin",
      username: "labadmin",
      displayName: "实验室管理员",
      permissions: ["user:read", "report:read", "report:write", "report:issue"],
    },
    token: "test-token",
  });
}

/** 当前渲染的数据行编码（每行第一个 td=编码列，跳过表头）。 */
function codesOnScreen(): string[] {
  return screen
    .getAllByRole("row")
    .map((r) => r.querySelector("td")?.textContent ?? "")
    .filter(Boolean);
}

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  loginAsAdmin();
  installFullListHandler();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

describe("SpecimenInterfaceList 客户端分页（rules 不切片语义适配）", () => {
  it("首屏渲染前 50 条且共 103 条", async () => {
    render(<SpecimenInterfaceList />);
    await screen.findByRole("button", { name: "编辑 SI-001" });

    expect(screen.getByText("共 103 条")).toBeTruthy();
    const codes = codesOnScreen();
    expect(codes).toHaveLength(50);
    expect(codes[0]).toBe("SI-001");
    expect(codes[49]).toBe("SI-050");
    expect(screen.queryByRole("button", { name: "编辑 SI-051" })).toBeNull();
  });

  it("翻第 2 页渲染第 51-100 条条带", async () => {
    const user = userEvent.setup();
    render(<SpecimenInterfaceList />);
    await screen.findByRole("button", { name: "编辑 SI-001" });
    await user.click(screen.getByRole("button", { name: "下一页" }));
    await screen.findByRole("button", { name: "编辑 SI-051" });

    const codes = codesOnScreen();
    expect(codes).toHaveLength(50);
    expect(codes[0]).toBe("SI-051");
    expect(codes[49]).toBe("SI-100");
    expect(screen.queryByRole("button", { name: "编辑 SI-050" })).toBeNull();
    expect(screen.queryByRole("button", { name: "编辑 SI-101" })).toBeNull();
  });

  it("跨页集合不相交（重复行回归锚）", async () => {
    const user = userEvent.setup();
    render(<SpecimenInterfaceList />);
    await screen.findByRole("button", { name: "编辑 SI-001" });
    const page1 = codesOnScreen();
    await user.click(screen.getByRole("button", { name: "下一页" }));
    await screen.findByRole("button", { name: "编辑 SI-051" });
    const page2 = codesOnScreen();

    expect(new Set(page1).size).toBe(50);
    expect(new Set(page2).size).toBe(50);
    expect(page1.filter((c) => page2.includes(c))).toEqual([]);
  });

  it("第 2 页删除后 refetch 切片保持正确", async () => {
    const user = userEvent.setup();
    render(<SpecimenInterfaceList />);
    await screen.findByRole("button", { name: "编辑 SI-001" });
    await user.click(screen.getByRole("button", { name: "下一页" }));
    await screen.findByRole("button", { name: "编辑 SI-051" });

    await user.click(screen.getByRole("button", { name: "删除 SI-051" }));
    await waitFor(() => {
      expect(screen.getByText("共 102 条")).toBeTruthy();
    });
    // 切片保持正确：删除行后第 2 页起点前移一位（SI-052..SI-101 共 50 条）
    expect(screen.queryByRole("button", { name: "编辑 SI-051" })).toBeNull();
    expect(screen.getByRole("button", { name: "编辑 SI-052" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "编辑 SI-101" })).toBeTruthy();
    expect(codesOnScreen()).toHaveLength(50);
  });
});
