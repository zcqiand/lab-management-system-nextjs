// 报告名称列表「完成度」列（2026-11-29 人批 + 同日口径二修）。
// 口径 v2（用户裁定）：参数挂链 >0 且模板路径非空，且逐参数满足——
// ①专属卡（report 级 param_interface_link）→ 齐；
// ②无专属卡但有计算方法 → 仍用默认卡，「缺专属卡」；
// ③无专属卡无计算方法但标准导入过（standard_parameters ∪ tech_requirements 有行）
//   → 判定真不需要计算方法，齐；
// ④无任何导入痕迹 → 「缺导入」。
// 种子实况锚：RN-102-2/RN-108-2 全配置=已完成；RN-103-5 缺导入 4（IP-0186/0187/
// 0578/0579）；RN-101 缺专属卡 11；RN-102-1 缺专属卡 1（IP-0560）。
import { describe, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { render, screen, cleanup, within } from "@testing-library/react";
import { fnTest } from "../../fn";
import {
  resetFixtures,
  installShapeAdapters,
  seedMasterDataIntoMockDb,
} from "../../helpers/seed";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";

describe("ReportNameList 配置完成度列（口径 v2：专属卡/缺导入）", () => {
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

  /** 等关联数据载入完：每行都会落一个 verdict 徽标（已完成/缺*） */
  function flushAll() {
    return screen.findAllByText(/已完成|缺/);
  }

  fnTest(["M06.F07.I01"], "全配置报告显示「已完成」（RN-102-2，绿）", async () => {
    render(<ReportNameList />);
    await flushAll();

    const cell = within(rowOf("RN-102-2")).getByText("已完成");
    expect(cell.className).toContain("green");
    expect(cell.className).not.toContain("amber");
  });

  fnTest(
    ["M06.F07.I01"],
    "有专属卡有计算但缺模板 → 「缺专属卡 1、缺模板」（RN-102-1 模板置空 override）",
    async () => {
      const payload = await fetchReportNamesPayload();
      const items = payload.items.map((r) =>
        r.code === "RN-102-1" ? { ...r, templatePath: "" } : r,
      );
      server.use(
        http.get("*/api/report-names", () => HttpResponse.json({ ...payload, items })),
      );
      render(<ReportNameList />);
      await flushAll();

      const cell = within(rowOf("RN-102-1")).getByText(/缺模板/);
      expect(cell.textContent).toBe("缺专属卡 1、缺模板");
      expect(cell.className).toContain("amber");
    },
  );

  fnTest(["M06.F07.I01"], "参数挂链清空 → 「缺参数」（amber）", async () => {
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

  fnTest(
    ["M06.F07.I01"],
    "种子面钉实值：RN-103-5「缺导入 4、缺专属卡 6」/ RN-101「缺专属卡 11」/ RN-102-1「缺专属卡 1」",
    async () => {
      render(<ReportNameList />);
      await flushAll();

      expect(within(rowOf("RN-103-5")).getByText(/缺导入/).textContent).toBe(
        "缺导入 4、缺专属卡 6",
      );
      expect(within(rowOf("RN-101")).getByText(/缺专属卡/).textContent).toBe(
        "缺专属卡 11",
      );
      expect(within(rowOf("RN-102-1")).getByText(/缺专属卡/).textContent).toBe(
        "缺专属卡 1",
      );
    },
  );
});
