// 报告名称预览弹窗 dom 测试（2026-11-18 用户报：水泥 RN-101 预览里水泥胶砂抗折
// 强度出现两个一模一样的界面）。根因：IP-0555（3 天抗折）/IP-0557（28 天抗折）
// 两参数通用 link 同指 cement-flexural 界面，逐参数渲染成两卡，且预览 mock 把
// 卡头参数名取界面名（水泥胶砂抗折强度）——3 天/28 天区分丢失。
// 裁定（2026-11-18）：不去重（3 天/28 天是两次真实录入会话，去重失真），
// 卡头显示真实参数名（inspection dictionary name）。
import { describe, expect, beforeEach } from "vitest";
import { server } from "../../setup.dom";
import {
  render,
  screen,
  waitFor,
  cleanup,
  fireEvent,
  within,
} from "@testing-library/react";
import { fnTest } from "../../fn";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { ReportNamePreviewModal } from "@/features/inspection-capability/ReportNamePreviewModal";
import { useAuthStore } from "@/state/authStore";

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

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  loginAsAdmin();
});

describe("报告名称预览弹窗（RN 预览）", () => {
  fnTest(
    ["M06.F09.I02"],
    "水泥 RN-101：3 天/28 天抗折同界面两卡各带真实参数名（不是两个一模一样的卡）",
    async () => {
      render(<ReportNamePreviewModal code="RN-101" name="水泥" onClose={() => {}} />);
      await waitFor(
        () => {
          expect(screen.getByText(/3 天抗折强度/)).toBeTruthy();
          expect(screen.getByText(/28 天抗折强度/)).toBeTruthy();
        },
        { timeout: 5000 },
      );
      // 设计克制原则 1（零废话文案）：说明行退役（2026-11-28 用户点名）
      expect(screen.queryByText(/实际录入以数据录入页为准/)).toBeNull();
    },
  );

  fnTest(
    ["M06.F09.I02"],
    "序号只挂参数界面段（2026-11-19 用户裁定：样品界面段无序号；参数段自 1 连续编号）",
    async () => {
      // RN-102-1 有样品界面绑定（sri-rebar-mech）——RN-101 零样品绑定鉴别不了旧形状
      render(
        <ReportNamePreviewModal code="RN-102-1" name="钢筋力学性能" onClose={() => {}} />,
      );
      await waitFor(
        () => {
          expect(screen.getAllByText(/屈服强度/).length).toBeGreaterThan(0);
        },
        { timeout: 5000 },
      );
      const specimenSection = screen.getByLabelText("样品界面");
      const paramSection = screen.getByLabelText("参数界面");
      // 样品段零序号
      expect(within(specimenSection).queryAllByText(/^\d+\.$/)).toEqual([]);
      // 参数段连续编号：1. 2. 3. … 不跳号
      const nums = within(paramSection)
        .getAllByText(/^\d+\.$/)
        .map((el) => el.textContent);
      expect(nums.length).toBeGreaterThanOrEqual(2);
      expect(nums).toEqual(nums.map((_, i) => `${i + 1}.`));
    },
  );

  fnTest(
    ["M06.F09.I02"],
    "预览弹窗标题栏可拖拽（点住移动，2026-11-18 用户需求）",
    async () => {
      render(<ReportNamePreviewModal code="RN-101" name="水泥" onClose={() => {}} />);
      await waitFor(
        () => {
          expect(screen.getByText(/3 天抗折强度/)).toBeTruthy();
        },
        { timeout: 5000 },
      );
      const dialog = screen.getByRole("dialog");
      const panel = dialog.firstElementChild as HTMLElement;
      expect(panel.style.transform).toBe("");
      const header = screen.getByRole("heading", {
        name: "预览 — 水泥（RN-101）",
      }).parentElement as HTMLElement;
      fireEvent.pointerDown(header, { clientX: 100, clientY: 100, button: 0 });
      fireEvent.pointerMove(window, { clientX: 140, clientY: 130 });
      fireEvent.pointerUp(window, { clientX: 140, clientY: 130 });
      expect(panel.style.transform).toContain("translate(40px");
      expect(panel.style.transform).toContain("30px");
    },
  );

  fnTest(
    ["M06.F09.I02"],
    "标题栏最大化/恢复切换（2026-11-27 用户需求：所有对话框 X 左侧最大化钮；最大化清拖拽位移）",
    async () => {
      render(<ReportNamePreviewModal code="RN-101" name="水泥" onClose={() => {}} />);
      await waitFor(
        () => {
          expect(screen.getByText(/3 天抗折强度/)).toBeTruthy();
        },
        { timeout: 5000 },
      );
      const panelOf = () => screen.getByRole("dialog").firstElementChild as HTMLElement;
      const headerBarOf = () =>
        screen.getByRole("heading", {
          name: "预览 — 水泥（RN-101）",
        }).parentElement as HTMLElement;
      // 初始：非最大化（保持 max-w 框），标题栏三钮齐全（刷新/最大化/关闭）
      expect(panelOf().className).not.toContain("max-w-none");
      expect(
        within(headerBarOf()).getByRole("button", { name: "刷新数据" }),
      ).toBeTruthy();
      expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
      // 先拖走再最大化：位移被清（满屏面板带 translate 无意义）
      const header = screen.getByRole("heading", {
        name: "预览 — 水泥（RN-101）",
      }).parentElement as HTMLElement;
      fireEvent.pointerDown(header, { clientX: 100, clientY: 100, button: 0 });
      fireEvent.pointerMove(window, { clientX: 140, clientY: 130 });
      fireEvent.pointerUp(window, { clientX: 140, y: 130 } as never);
      expect(panelOf().style.transform).toContain("translate(40px");
      fireEvent.click(screen.getByRole("button", { name: "最大化" }));
      expect(panelOf().className).toContain("max-w-none");
      expect(panelOf().style.transform).toBe("");
      expect(screen.getByRole("button", { name: "恢复" })).toBeTruthy();
      // 恢复：回常规框
      fireEvent.click(screen.getByRole("button", { name: "恢复" }));
      expect(panelOf().className).not.toContain("max-w-none");
      // 关闭钮统一 lucide 图标，可访问名=「关闭」（不再用 × 字符）；
      // 标题栏作用域断言（底部另有文字「关闭」钮，不能全局撞名）
      const headerBar = screen.getByRole("heading", {
        name: "预览 — 水泥（RN-101）",
      }).parentElement as HTMLElement;
      expect(within(headerBar).getByRole("button", { name: "关闭" })).toBeTruthy();
    },
  );
});
