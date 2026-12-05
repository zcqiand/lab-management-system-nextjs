import { describe, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { fnTest } from "../../fn";
import { server } from "../../setup.dom";
import { installShapeAdapters } from "../../helpers/seed";
import { TaskAssignmentPage } from "@/features/task-assignment/TaskAssignmentPage";

// FlowStagePage 用 next/navigation 的 useRouter（查看详情跳转）——
// jsdom 无 AppRouter context，mock 掉（本测试不点查看详情，只保 render 不炸）。
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const ASSIGNED_RECEIPT = {
  id: "r-assigned",
  commissionCode: "C-ASSIGNED-001",
  commissionDate: "2026-07-01",
  categoryCode: "steel",
  contractId: "c1",
  reportCode: "R-001",
  testCategory: "钢筋",
  receivedBy: "张三",
  assigneeId: "u-zhangsan",
  assigneeName: "张三",
  plannedTestDate: "2026-07-15",
  result: "pass" as const,
  flowStatus: "task_assignment" as const,
  createdAt: "",
  updatedAt: "",
};

// 有状态行存储 + 最近一次 PUT 记录（beforeEach 重置；PUT /task 单一 handler，
// 测试体内不再 server.use 覆盖——内层覆盖会绕过 rows 变异致刷新假旧值）
let rows: (typeof ASSIGNED_RECEIPT)[];
let lastPut: { id: string; body: Record<string, unknown> } | null = null;

beforeEach(() => {
  cleanup();
  // 形状适配层（report-names 等 {items} 包装）；GET /receipts 有状态（取消后
  // 行回「待安排」断言依赖 PUT 清空真实生效）
  rows = [{ ...ASSIGNED_RECEIPT }];
  lastPut = null;
  installShapeAdapters(server);
  server.use(
    http.get("*/api/receipts", () =>
      HttpResponse.json({ items: rows, total: rows.length }),
    ),
    http.put("*/api/receipts/:id/task", async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      lastPut = { id: String(params.id), body };
      rows = rows.map((r) =>
        r.id === params.id ? ({ ...r, ...body } as typeof ASSIGNED_RECEIPT) : r,
      );
      return HttpResponse.json(rows[0]);
    }),
  );
});

describe("TaskAssignmentPage 任务取消（M03.F02.I03）", () => {
  // 锚点存在性验证：页面容器（I01）+ 安排按钮（I01）+ 三态过滤器（I04）
  fnTest(["M03.F02.I01", "M03.F02.I04"], "任务安排页 3 锚点存在", async () => {
    const { container } = render(<TaskAssignmentPage />);
    await waitFor(() =>
      expect(screen.getAllByText("C-ASSIGNED-001").length).toBeGreaterThan(0),
    );
    // I01 页面容器
    expect(container.querySelector('[data-fn="M03.F02.I01"]')).not.toBeNull();
    // I04 三态过滤器
    expect(container.querySelector('[data-fn="M03.F02.I04"]')).not.toBeNull();
  });

  fnTest(
    ["M03.F02.I03"],
    "已安排的接样单显示「取消任务」按钮 + 点击触发 PUT 清空 assignee",
    async () => {
      const { container } = render(<TaskAssignmentPage />);
      await waitFor(() =>
        expect(screen.getAllByText("C-ASSIGNED-001").length).toBeGreaterThan(0),
      );
      // 「取消任务」按钮挂 data-fn="M03.F02.I03"
      expect(container.querySelector('[data-fn="M03.F02.I03"]')).not.toBeNull();
      // 「安排」按钮也挂 I01（已存在测试，但这里一起断言）
      expect(container.querySelector('[data-fn="M03.F02.I01"]')).not.toBeNull();
      // 点击「取消任务」触发 PUT
      const cancelBtn = container.querySelector(
        '[data-fn="M03.F02.I03"]',
      ) as HTMLButtonElement;
      cancelBtn.click();
      await waitFor(() => expect(lastPut).not.toBeNull());
      // 请求体清空 assignee
      expect(lastPut!.body.assigneeName).toBe("");
      // 取消后人员列回「待安排」占位（2026-12-05 人裁：extraColumns 回退链
      // `||` 兜空串——取消后 assigneeName="" 非 nullish，?? 不触发回退致空白，
      // react taskAssignmentList.dom.test 同款断言两仓同批）。
      await waitFor(() => {
        const row = screen.getByText("C-ASSIGNED-001").closest("tr")!;
        expect(row.textContent).toContain("待安排");
        expect(container.querySelector('[data-fn="M03.F02.I03"]')).toBeNull();
      });
    },
  );
});
