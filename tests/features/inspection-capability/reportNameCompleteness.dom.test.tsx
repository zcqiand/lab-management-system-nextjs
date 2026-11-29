// 报告名称列表「完成度」列（2026-11-29 人批：一眼看哪些报告配置全部完成）。
// 口径 = 现行 UI 语义三面：参数挂链 >0、界面卡全可解（报告专属优先+通用兜底，
// 批R23/24 口径）、模板路径非空。齐=绿「已完成」，缺=琥珀缺面徽标。
// 种子面 30/30 全完成 → 缺面分支用 server.use override 制造（loadingGating 先例）。
import { describe, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { render, screen, cleanup, within, waitFor } from "@testing-library/react";
import { fnTest } from "../../fn";
import {
  resetFixtures,
  installShapeAdapters,
  seedMasterDataIntoMockDb,
} from "../../helpers/seed";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";

describe("ReportNameList 配置完成度列", () => {
  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    seedMasterDataIntoMockDb(server);
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  /** 拉种子 report-names 全量 payload（供 override 改形） */
  async function fetchReportNamesPayload(): Promise<{
    items: Record<string, unknown>[];
    total: number;
  }> {
    const res = await fetch("/api/report-names?page=1&pageSize=10000");
    return (await res.json()) as { items: Record<string, unknown>[]; total: number };
  }

  function rowOf(code: string): HTMLElement {
    return screen.getByText(code).closest("tr")!;
  }

  async function flushAll() {
    await screen.findByText("RN-101");
    // 关联数据（参数/卡统计）异步晚于主表——等全部行落定（无等待态「…」）
    await waitFor(() => {
      const pending = screen.queryAllByText("…");
      expect(pending).toEqual([]);
    });
  }

  fnTest(["M06.F07.I01"], "现行种子面 RN-102-1 三面齐显示「已完成」（绿）", async () => {
    render(<ReportNameList />);
    await flushAll();

    const cell = within(rowOf("RN-102-1")).getByText("已完成");
    expect(cell.className).toContain("green");
    expect(cell.className).not.toContain("amber");
  });

  fnTest(["M06.F07.I01"], "模板路径置空 → 显示「缺模板」（amber）", async () => {
    const payload = await fetchReportNamesPayload();
    const items = payload.items.map((r) =>
      r.code === "RN-102-1" ? { ...r, templatePath: "" } : r,
    );
    server.use(
      http.get("*/api/report-names", () => HttpResponse.json({ ...payload, items })),
    );
    render(<ReportNameList />);
    await flushAll();

    const cell = within(rowOf("RN-102-1")).getByText("缺模板");
    expect(cell.className).toContain("amber");
  });

  fnTest(["M06.F07.I01"], "参数挂链清空 → 显示「缺参数」（amber）", async () => {
    server.use(
      http.get("*/api/report-names/links/parameter", () =>
        HttpResponse.json({ items: [], total: 0 }),
      ),
    );
    render(<ReportNameList />);
    await flushAll();

    const cell = within(rowOf("RN-102-1")).getByText("缺参数");
    expect(cell.className).toContain("amber");
  });

  fnTest(["M06.F07.I01"], "现行种子全页零缺面徽标（防口径漂移锚）", async () => {
    render(<ReportNameList />);
    await flushAll();

    expect(screen.getByText("完成度")).toBeTruthy();
    const missing = screen.queryAllByText(/^缺(参数|模板|卡 \d+\/\d+)$/);
    expect(
      missing,
      `缺面徽标行（种子面应全完成）: ${missing.map((el) => el.textContent).join(",")}`,
    ).toEqual([]);
    // 每一行都应出现「已完成」
    const done = screen.getAllByText("已完成");
    expect(done.length).toBe(30);
  });
});
