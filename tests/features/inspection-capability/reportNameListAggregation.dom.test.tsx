// REF tests/features/inspection-capability/reportNameListAggregation.test.tsx 移植。
// 差异：
// - MemoryRouter 去除（组件不走路由，直接 render）；
// - server/setup 引用改本仓路径（../../setup.dom）；
// - REF 的 seedMasterDataIntoMockDb + seedReportNames 替换为本仓范本模式：
//   resetFixtures()（msw seeds 即同一份 generated 报告名称/关联数据，快照恢复）
//   + installShapeAdapters(server)（裸数组 -> {items,total} 形状适配）。
import { describe, expect, beforeEach } from "vitest";
import { server } from "../../setup.dom";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import { fnTest } from "../../fn";
import {
  resetFixtures,
  installShapeAdapters,
  seedMasterDataIntoMockDb,
} from "../../helpers/seed";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";

describe("ReportNameList 聚合列", () => {
  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);

    seedMasterDataIntoMockDb(server);
  });

  async function flush() {
    await waitFor(() => {
      expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
    });
  }

  fnTest(
    ["M06.F07.I01"],
    "列表列：编码/简称/检测标准(聚合)/检测参数(聚合)/完成度/操作",
    async () => {
      render(<ReportNameList />);
      await flush();

      const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
      // 2026-11-29 人批：新增「完成度」列（参数挂链/界面卡/模板路径三面一眼判定）
      expect(headers).toEqual(["编码", "简称", "检测标准", "检测参数", "完成度", "操作"]);
      // 旧列已下线（扩展属性 2026-11-10 退役 → inspection_report_name_interfaces）
      expect(screen.queryByText("全称")).toBeNull();
      expect(screen.queryByText("模板路径")).toBeNull();
      expect(screen.queryByText("扩展属性")).toBeNull();
    },
  );

  fnTest(["M06.F07.I01"], "RN-101 行聚合显示其检测标准编码与检测参数名", async () => {
    render(<ReportNameList />);
    await flush();

    // 定位 RN-101 所在行
    const codeCell = await screen.findByText("RN-101");
    const row = codeCell.closest("tr")!;
    expect(row).toBeTruthy();

    // 检测标准聚合：RN-101 关联了 GB 175-2023（可见前 5 项之一，或完整清单在 title；
    // 批R22 起 title 在外层包装元素上，截断文本在内层——爬最近 title 元素断言）
    const stdCell = within(row).getByText(/GB 175-2023/);
    const titleHost = stdCell.closest("[title]");
    expect(titleHost?.getAttribute("title") ?? "").toContain("GB 175-2023");

    // 检测参数聚合：RN-101 模板引用 IP-0550（凝结时间（初凝））/IP-0551（凝结时间（终凝）），
    // 完整清单仅落在 span.title（截断后仅前 5 项可见）；按 title 查询而不是 getByText。
    const paramSpan = row.querySelector('[title*="凝结时间"]');
    expect(paramSpan).not.toBeNull();
    expect(paramSpan!.getAttribute("title") ?? "").toMatch(/凝结时间/);
  });

  // 批R22（2026-11-26 用户报告）：「检测标准也需要增加等 15 项」——旧实现把
  // 「等 N 项」后缀拼进截断文本自身，max-w-md truncate 一并 CSS 省略掉
  // （RN-101 前 5 项标准编码长，徽标整段不可见）。修复形状钉：徽标必须是
  // 独立元素且不参与截断（shrink-0 + whitespace-nowrap），截断只作用于清单本体。
  fnTest(
    ["M06.F07.I01"],
    "「等 N 项」徽标独立于截断区（长清单不得吞徽标，批R22）",
    async () => {
      render(<ReportNameList />);
      await flush();

      const codeCell = await screen.findByText("RN-101");
      const row = codeCell.closest("tr")!;
      // RN-101 检测标准聚合格（title 含标准编码）
      const agg = row.querySelector<HTMLElement>('[title*="GB"]');
      expect(agg).not.toBeNull();
      const title = agg!.getAttribute("title") ?? "";
      const total = title.split("、").length;
      expect(total, "RN-101 fixtures 应 >5 条才触发徽标").toBeGreaterThan(5);

      // 徽标 = 自身文本恰为「等 N 项」的独立元素，且不收缩不换行（防 CSS 截断吞徽标）
      const candidates = Array.from(agg!.querySelectorAll("span")).filter(
        (el) =>
          /^等 \d+ 项$/.test(el.textContent?.trim() ?? "") &&
          el.className.includes("shrink-0") &&
          el.className.includes("whitespace-nowrap"),
      );
      expect(candidates.length, "独立徽标元素缺失").toBe(1);
      expect(candidates[0]!.textContent!.trim()).toBe(`等 ${total} 项`);
    },
  );
});
