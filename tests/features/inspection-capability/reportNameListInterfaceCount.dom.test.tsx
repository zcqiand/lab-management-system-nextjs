// 批R23（2026-11-26 用户需求）：报告名称列表「检测参数」列增加参数界面数量——
// 不开预览就能看出哪个报告名称还有参数没配界面（批R22/R22b 缺卡排查的工作面前移）。
// 口径与 ReportNamePreviewModal 缺卡数一致：报告专属 link 优先、通用（report 空）兜底。
// 种子实况锚点：RN-103-1=15/15（批R22b 收口）；批R24（2026-11-26「还有很多报告
// 参数界面缺少，请补充」81 缺口参数挂全局 default 后）RN-110-1=12/12、全页无
// amber 行——amber 分支在现行种子面不可达，用例改钉收口面 + 全页零告警。
import { describe, expect, beforeEach } from "vitest";
import { server } from "../../setup.dom";
import { render, screen, cleanup, within } from "@testing-library/react";
import { fnTest } from "../../fn";
import {
  resetFixtures,
  installShapeAdapters,
  seedMasterDataIntoMockDb,
} from "../../helpers/seed";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";

describe("ReportNameList 检测参数列参数界面数量（批R23）", () => {
  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    seedMasterDataIntoMockDb(server);
  });

  async function flush() {
    await screen.findByText("RN-101");
  }

  /** 取某报告名称行的「参数界面 X/Y」徽标元素 */
  function ifaceBadge(row: HTMLElement): HTMLElement {
    const badge = within(row)
      .getAllByText(/^参数界面 \d+\/\d+$/)
      .find((el) => el.textContent?.trim() === el.textContent);
    expect(badge, "检测参数列缺「参数界面 X/Y」徽标").toBeTruthy();
    return badge!;
  }

  function rowOf(code: string): HTMLElement {
    return screen.getByText(code).closest("tr")!;
  }

  fnTest(
    ["M06.F07.I01"],
    "检测参数列显示参数界面配置数 X/Y（RN-103-1 全配置 15/15）",
    async () => {
      render(<ReportNameList />);
      await flush();

      expect(ifaceBadge(rowOf("RN-103-1")).textContent?.trim()).toBe("参数界面 15/15");
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "批R24 收口后 RN-110-1 全配置 12/12（原 0/12 全缺卡面已收口）",
    async () => {
      render(<ReportNameList />);
      await flush();

      const badge = ifaceBadge(rowOf("RN-110-1"));
      expect(badge.textContent?.trim()).toBe("参数界面 12/12");
      expect(badge.className).not.toContain("amber");
    },
  );

  fnTest(["M06.F07.I01"], "全配置行不告警（RN-102-1 9/9 灰显，无 amber）", async () => {
    render(<ReportNameList />);
    await flush();

    const badge = ifaceBadge(rowOf("RN-102-1"));
    expect(badge.textContent?.trim()).toBe("参数界面 9/9");
    expect(badge.className).not.toContain("amber");
  });

  fnTest(
    ["M06.F07.I01"],
    "批R24 全表面收口：全页零 amber 告警行（260/260 引用对全解析）",
    async () => {
      render(<ReportNameList />);
      await flush();

      // 每个有徽标的行都应全配置——任何一行 hit<total 都会以 amber 上屏
      const badges = screen
        .getAllByText(/^参数界面 \d+\/\d+$/)
        .filter((el) => el.textContent?.trim() === el.textContent);
      expect(badges.length, "有徽标的报告名称行数").toBeGreaterThan(0);
      const short = badges.filter((el) => el.className.includes("amber"));
      expect(
        short,
        `缺卡 amber 行（应为零）: ${short.map((el) => el.textContent).join(",")}`,
      ).toEqual([]);
    },
  );
});
