// REQ-2026-042 样品界面维护页 fnTest — 形状照 maintenance.dom.test.tsx（M06.F08 段）。
// M06.F09 树（报告名称扩展属性界面）：I01 列表 / I02 详情 / I03 创建 / I04 更新 /
// I05 删除 / I06 link / I07 unlink——后端已上线（M06.F09 全 7 子项），本文件补前端面引用。
// 数据走 hub fixtures（shared/seeds inspection_report_name_interfaces 5 行 sri-*）。
import { describe, expect, beforeEach } from "vitest";
import { server } from "../../setup.dom";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fnTest } from "../../fn";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { SpecimenInterfaceList } from "@/features/inspection-capability/SpecimenInterfaceList";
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

async function flush() {
  await waitFor(() => {
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
  });
}

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  loginAsAdmin();
});

describe("M06.F09 样品界面维护面", () => {
  fnTest(
    ["M06.F09.I01"],
    "列表渲染标题 + sri-* fixtures 行穿透（shared 种子 5 行）",
    async () => {
      render(<SpecimenInterfaceList />);
      await flush();
      expect(screen.getByText("样品界面")).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "编码" })).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "关联报告名称" })).toBeTruthy();
      await waitFor(() => {
        expect(screen.getByText("sri-rebar-mech")).toBeInTheDocument();
      });
      expect(screen.getAllByRole("row").length).toBeGreaterThan(1);
    },
  );

  fnTest(["M06.F09.I03"], "新建按钮开弹窗：编码/界面名称/描述字段齐备", async () => {
    render(<SpecimenInterfaceList />);
    await flush();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "新建样品界面" }));
    // 弹窗 h3 标题（与头部按钮同文案，取 heading role 区分）
    expect(await screen.findByRole("heading", { name: "新建样品界面" })).toBeTruthy();
    expect(screen.getByLabelText("编码")).toBeTruthy();
    expect(screen.getByLabelText("界面名称")).toBeTruthy();
    expect(screen.getByLabelText("描述")).toBeTruthy();
  });

  fnTest(
    ["M06.F09.I03"],
    "新建样品界面弹窗标题栏可拖拽（编辑界面同款，2026-11-18 用户需求）",
    async () => {
      render(<SpecimenInterfaceList />);
      await flush();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "新建样品界面" }));
      const dialog = await screen.findByRole("dialog");
      const panel = dialog.firstElementChild as HTMLElement;
      const header = screen.getByRole("heading", {
        name: "新建样品界面",
      }).parentElement as HTMLElement;
      fireEvent.pointerDown(header, { clientX: 50, clientY: 50, button: 0 });
      fireEvent.pointerMove(window, { clientX: 95, clientY: 85 });
      fireEvent.pointerUp(window, { clientX: 95, clientY: 85 });
      expect(panel.style.transform).toContain("translate(45px");
      expect(panel.style.transform).toContain("35px");
    },
  );

  fnTest(["M06.F09.I04"], "行编辑按钮开弹窗（编辑态，data-fn 挂 I04）", async () => {
    render(<SpecimenInterfaceList />);
    await flush();
    const editBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: /编辑/ })[0]!;
      expect(btn).toBeTruthy();
      return btn;
    });
    expect(editBtn.getAttribute("data-fn")).toBe("M06.F09.I04");
    const user = userEvent.setup();
    await user.click(editBtn);
    expect(await screen.findByText(/编辑样品界面/)).toBeTruthy();
  });

  fnTest(
    ["M06.F09.I05"],
    "行删除按钮存在（删除保护：被关联时后端级联/拒绝 → error 提示）",
    async () => {
      render(<SpecimenInterfaceList />);
      await flush();
      await waitFor(() => {
        const del = screen.getAllByRole("button", { name: /删除/ })[0]!;
        expect(del.getAttribute("data-fn")).toBe("M06.F09.I05");
      });
    },
  );

  fnTest(["M06.F09.I02"], "行详情按钮开只读预览弹窗（挂 I02 data-fn）", async () => {
    render(<SpecimenInterfaceList />);
    await flush();
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /预览/ }).length).toBeGreaterThan(0);
    });
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: /预览/ })[0]!);
    await waitFor(() => {
      const modal = document.querySelector('[data-fn="M06.F09.I02"]');
      expect(modal).not.toBeNull();
    });
  });

  fnTest(
    ["M06.F09.I06", "M06.F09.I07"],
    "编辑弹窗「关联报告名称」页签可达：既有 RN-102-* 链接行可见 + 移除按钮（unlink 语义）",
    async () => {
      render(<SpecimenInterfaceList />);
      await flush();
      const user = userEvent.setup();
      await waitFor(() => {
        expect(screen.getAllByRole("button", { name: /编辑/ }).length).toBeGreaterThan(0);
      });
      await user.click(screen.getAllByRole("button", { name: /编辑/ })[0]!);
      await waitFor(() => {
        expect(screen.getByRole("tab", { name: /关联报告名称/ })).toBeTruthy();
      });
      await user.click(screen.getByRole("tab", { name: /关联报告名称/ }));
      // AssociationManager（aria-label = `{code} 关联报告名称`）渲染既有链接行
      await waitFor(() => {
        expect(screen.getByLabelText(/关联报告名称/)).toBeTruthy();
      });
      await waitFor(() => {
        expect(screen.getAllByRole("button", { name: /移除/ }).length).toBeGreaterThan(0);
      });
    },
  );
});
