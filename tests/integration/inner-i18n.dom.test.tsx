// 六语内页波（2026-12-27，Phase 1 UI chrome）。
// 工程设施测试（不挂功能 ID）：验证内页共享组件与页面的六语接线，
// 默认 zh-CN 字面量与既有测试契约保持一致，切到 en 后文案即时切换。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { server } from "../setup.dom";
import { installShapeAdapters } from "../helpers/seed";
import { DEFAULT_LOCALE, setLocale, t } from "@/i18n";
import { ConfirmModal } from "@/components/ConfirmModal";
import { PageLoading } from "@/components/app/page-loading";
import { InlineLoading } from "@/components/app/inline-loading";
import { TaskAssignmentPage } from "@/features/task-assignment/TaskAssignmentPage";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function mountWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
});

afterEach(() => {
  cleanup();
  setLocale(DEFAULT_LOCALE);
  vi.restoreAllMocks();
});

describe("六语内页波：共享组件", () => {
  it("ConfirmModal 默认按钮走目录；语言切换后即时重译", () => {
    render(
      <ConfirmModal
        open
        title="标题"
        message="消息"
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "取消" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "确认" })).toBeTruthy();

    act(() => setLocale("en"));
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeTruthy();
  });

  it("PageLoading / InlineLoading 在 en 下显示英文加载文案", () => {
    setLocale("en");
    const { unmount } = render(<PageLoading />);
    expect(screen.getByText("Loading…")).toBeTruthy();
    unmount();
    render(<InlineLoading />);
    expect(screen.getByText("Loading...")).toBeTruthy();
  });

  it("目录键：dict 弹窗模板与流程阶段标签在 en 下可用", () => {
    setLocale("en");
    expect(t("dict.dialog.create", { entity: t("dict.entity.models") })).toBe(
      "Create Model",
    );
    expect(t("flow.stage.review")).toBe("Under Review");
    expect(t("common.itemsCount", { count: 3 })).toBe("3 items");
  });
});

describe("六语内页波：页面", () => {
  it("ContractsPage 在 en 下渲染英文标题/筛选/表头/空态", async () => {
    setLocale("en");
    server.use(
      http.get("*/api/contracts", () =>
        HttpResponse.json({ items: [], page: 1, pageSize: 20, total: 0 }),
      ),
    );
    const { default: ContractsPage } = await import("@/app/(console)/contracts/page");
    mountWithQuery(<ContractsPage />);
    expect(await screen.findByText("Contract Management")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New Contract" })).toBeTruthy();
    expect(await screen.findByText("Contract Code")).toBeTruthy();
    expect(screen.getByText("Project Name")).toBeTruthy();
    expect(screen.getByText("(No data)")).toBeTruthy();
  });

  it("TaskAssignmentPage 在 en 下渲染英文标题/列头/操作按钮", async () => {
    setLocale("en");
    installShapeAdapters(server);
    server.use(
      http.get("*/api/receipts", () =>
        HttpResponse.json({
          items: [
            {
              id: "r-1",
              commissionCode: "C-EN-001",
              commissionDate: "2026-07-01",
              categoryCode: "steel",
              contractId: "c1",
              reportCode: "R-001",
              testCategory: "钢筋",
              receivedBy: "张三",
              assigneeId: "u-1",
              assigneeName: "张三",
              plannedTestDate: "2026-07-15",
              result: "pass",
              flowStatus: "task_assignment",
              createdAt: "",
              updatedAt: "",
            },
          ],
          total: 1,
        }),
      ),
    );
    render(<TaskAssignmentPage />);
    await waitFor(() =>
      expect(screen.getAllByText("C-EN-001").length).toBeGreaterThan(0),
    );
    expect(screen.getByText("Task Assignment")).toBeTruthy();
    expect(screen.getByText("Assignee")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Assign" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Cancel Task" }).length).toBeGreaterThan(
      0,
    );
  });
});
