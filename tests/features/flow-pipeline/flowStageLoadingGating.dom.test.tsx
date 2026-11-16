// REQ-2026-040 T4 FlowStagePage 加载态翻转——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §2/§3：
//  - 门控写 loading 真值（B6 `loading && list.length === 0` 保旧行为翻转）：接样/审核/
//    批准/签发/归档五环节页（任务安排/数据录入同组件）继承——三态过滤器切换（refetch）
//    期间数据区一律 PageLoading，旧行不可见；chrome（标题/过滤条/错误条）恒渲染；
//  - 规约 5：error 分支用既有错误条（role=alert），不停在加载态。
// 至少钉接样环节一条 refetch-gating（简报 Step 1，其余环节继承同一组件行为）。
// 注：select 查询用 getByDisplayValue（RTL 对 select 匹配的是选中项文案「未提交」，非 value）。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，contractsLoadingGating 同款）。
// 网络全 mock（msw node server + delay('infinite') 制造 pending），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { server } from "../../setup.dom";
import { FlowStagePage } from "@/features/flow-pipeline/FlowStagePage";
import { useAuthStore } from "@/state/authStore";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// FlowStagePage 用 next/navigation 的 useRouter（查看详情跳 /receipts/:id）——
// jsdom 无 AppRouter context，mock 掉（本套件不点查看详情）。
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

type FetchMode = "ok" | "hold" | "error";

const receiptRow = (id: string, code: string, flowStatus: string) => ({
  id,
  commissionCode: code,
  commissionDate: "2026-11-01",
  categoryCode: "steel",
  contractId: "c-1",
  reportCode: `R-${code}`,
  testCategory: "钢筋",
  receivedBy: "张三",
  result: "pass" as const,
  flowStatus,
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
});

describe("FlowStagePage 加载态翻转（REQ-2026-040 T4，接样环节钉用例）", () => {
  const mode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    mode.value = "ok";
    server.use(
      http.get("*/api/receipts", async ({ request }) => {
        if (mode.value === "hold") {
          await delay("infinite");
        }
        if (mode.value === "error") {
          return HttpResponse.json({ message: "boom" }, { status: 500 });
        }
        const params = new URL(request.url).searchParams;
        // 「我提交的（可撤回）」查询（未登录时 fetchStage 页面侧早退，不会走到）
        if (params.get("lastSubmittedBy")) {
          return HttpResponse.json({ items: [], total: 0 });
        }
        const items =
          params.get("filter") === "submitted"
            ? [receiptRow("r-sub", "RC-B-0002", "receiving")]
            : [receiptRow("r-notyet", "RC-A-0001", "receiving")];
        return HttpResponse.json({ items, total: items.length });
      }),
      http.get("*/api/report-names", () =>
        HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 200 }),
      ),
      http.get("*/api/contracts", () =>
        HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 200 }),
      ),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
    vi.restoreAllMocks();
  });

  function renderReceivingPage() {
    return render(
      <FlowStagePage
        title="接样管理"
        stage="receiving"
        submitLabel="提交"
        dataFn="M03.F01.I01"
        filterDataFn="M03.F01.I06"
        viewDataFn="M03.F09.I01"
        actionDataFn="M03.F01.I02"
      />,
    );
  }

  it("三态过滤器切换 refetch 期间数据区 PageLoading 且旧行不可见，chrome 标题恒渲染；数据到才渲染", async () => {
    renderReceivingPage();
    await screen.findByText("RC-A-0001"); // 首载行已渲染（默认 filter=not_yet）
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();

    // 挂 pending 后切三态过滤器：数据区必须翻到加载态，旧行不可见（B6 保旧行为已翻转）
    mode.value = "hold";
    fireEvent.change(screen.getByDisplayValue("未提交"), {
      target: { value: "submitted" },
    });
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.getByText("接样管理")).toBeTruthy(); // chrome 恒渲染
    expect(screen.queryByText("RC-A-0001")).toBeNull(); // 旧行不可见

    // 放行 + 重挂载：数据到才渲染（submitted 过滤下行可见、加载态消失）
    mode.value = "ok";
    cleanup();
    renderReceivingPage();
    fireEvent.change(screen.getByDisplayValue("未提交"), {
      target: { value: "submitted" },
    });
    expect(await screen.findByText("RC-B-0002")).toBeTruthy();
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("error 分支：列表加载失败错误条可见（role=alert），不停在加载态", async () => {
    mode.value = "error";
    renderReceivingPage();
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
    expect(screen.queryByText("RC-A-0001")).toBeNull();
  });

  it("「我提交的（可撤回）」子表 fetchSubmitted pending 期间行内加载中；落定后才渲染行（T7 R3）", async () => {
    // 现状红：子表 fetchSubmitted 无 loading 位——pending 期间直接渲染
    // 「暂无可撤回的单据」空态假象（用户令「其他的都要这么过程」覆盖子表）
    useAuthStore.setState({
      user: {
        id: "u-1",
        username: "labadmin",
        displayName: "管理员",
        permissions: [],
      },
      token: "t",
    });
    // 子表查询挂起独立开关（主列表照常就绪）——可放行挂起
    //（delay('infinite') 不可中途放行，contractsLoadingGating getGate 同款）
    const subGate: { hold: boolean; release: (() => void) | null } = {
      hold: false,
      release: null,
    };
    server.use(
      http.get("*/api/receipts", async ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (params.get("lastSubmittedBy")) {
          if (subGate.hold) {
            await new Promise<void>((resolve) => {
              subGate.release = resolve;
            });
          }
          return HttpResponse.json({
            items: [receiptRow("r-wd", "RC-W-0001", "task_assignment")],
            total: 1,
          });
        }
        return HttpResponse.json({
          items: [receiptRow("r-main", "RC-A-0001", "receiving")],
          total: 1,
        });
      }),
    );
    subGate.hold = true;
    renderReceivingPage();
    await screen.findByText("RC-A-0001"); // 主列表已渲染
    // 子表 fetchSubmitted pending：行内加载中（「加载中...」三点=行内指示，
    // PageLoading 是「加载中…」单字符省略号+testid，不混淆）
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeInTheDocument();
    });
    expect(screen.queryByText("暂无可撤回的单据")).toBeNull(); // 空态不先渲染
    expect(screen.queryByText("RC-W-0001")).toBeNull();

    // 放行同一挂起拉取：子表行渲染，加载指示消失
    subGate.hold = false;
    subGate.release?.();
    expect(await screen.findByText("RC-W-0001")).toBeTruthy();
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
  });
});
