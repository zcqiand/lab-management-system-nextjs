// REQ-2026-040 T5 接样族加载态补门控——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §2/§3：
//  - ReceiptDetail：数据区按 loading 真值门控（refetch/receiptId 变化期间旧样品数据
//    不可见；error 分支 role=alert 可见、不停在加载态）；
//  - ReceiptFormModal：来源（报告名称/标准/参数）加载期间弹窗体数据区行内「加载中...」，
//    标题与取消按钮保持可交互；合同来源（contractsLoading）加载期间所属合同下拉区
//    行内「加载中...」；
//  - ReceiptList：合同 store 来源加载期间，打开的新建接样弹窗下拉区「加载中...」。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，contractsLoadingGating 同款）。
// 网络全 mock（msw node server + delay('infinite') 制造 pending），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { server } from "../../setup.dom";
import { installShapeAdapters, resetFixtures, tablesOf } from "../../helpers/seed";
import { ReceiptDetail } from "@/features/receipts/ReceiptDetail";
import { ReceiptFormModal } from "@/features/receipts/ReceiptFormModal";
import { ReceiptList } from "@/features/receipts/ReceiptList";
import { useContractStore } from "@/state/contractStore";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// FlowStagePage（ReceiptList 内嵌）用 next/navigation 的 useRouter——jsdom 无
// AppRouter context，mock 掉（本套件不点查看详情）。
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

type FetchMode = "ok" | "hold" | "error";

const { receiptTable, sampleTable } = tablesOf();

describe("ReceiptDetail 加载态门控（REQ-2026-040 T5）", () => {
  const mode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    mode.value = "ok";
    resetFixtures();
    installShapeAdapters(server);
    // rc-ld-2 也要有单据行：否则 refetch 的 receiptsGetReceipt 404 会让 Promise.all
    // 快速失败→finally setLoading(false)，样品 hold 就挂不住 loading 了
    const insertReceipt = (id: string, commissionCode: string) =>
      receiptTable.insert({
        id,
        tenantId: "TENANT-001",
        contractId: "c1",
        commissionCode,
        categoryCode: "RN-101",
        commissionDate: "2026-11-01",
        receivedBy: "王五",
        sampleSource: "施工送检",
        testCategory: "委托检验",
        flowStatus: "receiving",
        flowHistory: [],
        createdAt: "",
        updatedAt: "",
      } as never);
    insertReceipt("rc-ld-1", "RC-LD-1");
    insertReceipt("rc-ld-2", "RC-LD-2");
    sampleTable.insert({
      id: "s-ld-1",
      tenantId: "TENANT-001",
      receiptId: "rc-ld-1",
      sampleCode: "LD-S-001",
      sampleName: "水泥",
      ext: {},
      createdAt: "",
      updatedAt: "",
    } as never);
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
    vi.restoreAllMocks();
  });

  function renderDetail(receiptId = "rc-ld-1") {
    return render(<ReceiptDetail receiptId={receiptId} categoryCode="RN-101" />);
  }

  it("refetch（receiptId 变化）期间数据区按 loading 真值门控：加载中可见、旧样品数据不可见", async () => {
    const { rerender } = renderDetail();
    await screen.findAllByText("LD-S-001"); // 首载样品数据已渲染（页签 + 样品编号两处）

    mode.value = "hold";
    server.use(
      http.get("*/api/samples", async () => {
        await delay("infinite");
      }),
    );
    rerender(<ReceiptDetail receiptId="rc-ld-2" categoryCode="RN-101" />);
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeInTheDocument();
    });
    // 门控写 loading 真值：旧样品页签/样品信息不可见（现状红：旧行随 loading 并存）
    expect(screen.queryAllByText("LD-S-001").length).toBe(0);
  });

  it("error 分支：加载失败错误条可见（role=alert）、加载中消失，不停在加载态", async () => {
    mode.value = "error";
    server.use(
      http.get("*/api/samples", () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    renderDetail();
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
    expect(screen.queryByText("LD-S-001")).toBeNull();
  });
});

describe("ReceiptFormModal 来源加载态（REQ-2026-040 T5）", () => {
  beforeEach(() => {
    cleanup();
    installShapeAdapters(server);
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  function renderModal(props?: { contractsLoading?: boolean }) {
    return render(
      <ReceiptFormModal
        open
        mode="create"
        contracts={[]}
        contractsLoading={props?.contractsLoading}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
  }

  it("来源（报告名称）加载期间弹窗体数据区行内加载中；标题与取消按钮可交互；数据到才渲染字段", async () => {
    const onCancel = vi.fn();
    server.use(
      http.get("*/api/report-names", async () => {
        await delay("infinite");
      }),
    );
    render(
      <ReceiptFormModal
        open
        mode="create"
        contracts={[]}
        onSubmit={vi.fn()}
        onCancel={onCancel}
      />,
    );
    // chrome：弹窗标题恒渲染
    expect(screen.getByText("新建接样单")).toBeInTheDocument();
    // 数据区：来源加载期间行内加载中（现状红：表单字段空渲染、无加载指示）
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeInTheDocument();
    });
    expect(screen.queryByLabelText("复验方式")).toBeNull(); // 表单字段不先渲染
    // 标题与关闭/取消按钮保持可交互
    fireEvent.click(screen.getByText("取消"));
    expect(onCancel).toHaveBeenCalledTimes(1);

    // 放行 + 重挂载：来源到才渲染表单字段，加载指示消失
    cleanup();
    server.resetHandlers(); // 撤 hold 覆盖（连同适配层）
    installShapeAdapters(server); // 适配层重装（resetHandlers 会连同适配层一起撤）
    render(
      <ReceiptFormModal
        open
        mode="create"
        contracts={[]}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(await screen.findByLabelText("复验方式")).toBeTruthy();
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
  });

  it("合同来源加载期间所属合同下拉区行内加载中（下拉本体不渲染）", async () => {
    renderModal({ contractsLoading: true });
    // 表单字段已就绪（报告名称等来源已到）
    expect(await screen.findByLabelText("复验方式")).toBeTruthy();
    // 所属合同下拉区：加载中指示，下拉本体不渲染（现状红：prop 不存在、下拉空选项渲染）
    expect(screen.getByText("加载中...")).toBeInTheDocument();
    expect(screen.queryByText("请选择合同")).toBeNull();
  });
});

describe("ReceiptList 合同来源加载态（REQ-2026-040 T5）", () => {
  beforeEach(() => {
    cleanup();
    installShapeAdapters(server);
    useContractStore.setState({
      list: [],
      total: 0,
      current: null,
      // REQ-2026-040 T7：重置回 store 声明的初始 loading（不硬编码 false）
      loading: useContractStore.getInitialState().loading,
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
    useContractStore.setState({
      list: [],
      total: 0,
      current: null,
      loading: useContractStore.getInitialState().loading,
      error: null,
    });
  });

  it("合同来源加载期间打开新建接样：下拉区加载中且弹窗可关闭", async () => {
    server.use(
      http.get("*/api/contracts", async () => {
        await delay("infinite");
      }),
    );
    render(<ReceiptList />);
    await screen.findByText("接样管理"); // 页面 chrome 已渲染
    fireEvent.click(screen.getByRole("button", { name: "新建接样" }));
    expect(screen.getByText("新建接样单")).toBeInTheDocument(); // 弹窗打开
    // 合同 store 来源 pending：所属合同下拉区加载中（现状红：无加载指示、空下拉）
    await waitFor(() => {
      expect(screen.getAllByText("加载中...").length).toBeGreaterThan(0);
    });
    // 弹窗可关闭（取消按钮可交互）
    fireEvent.click(screen.getByText("取消"));
    expect(screen.queryByText("新建接样单")).toBeNull();
  });
});
