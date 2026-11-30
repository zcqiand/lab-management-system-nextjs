// REQ-2026-040 T6 录入/预览族加载态——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §2/§3：
//  - ReportPreviewModal：A4 预览**数据区**严格门控——模板数据未到只显示
//    「生成预览中...」行内提示、正文（report-print-wrap）不渲染；外壳（标题）/
//    工具栏/关闭钮不动，加载中弹窗仍可关闭（ReceiptFormModal a3d2d48 同款形状）；
//  - C 组合规锚（行为已合规，只补「挂载即加载中」断言；计划预授权允许直接绿，
//    性质=锚不是行为变更）：EntryModal（DataEntryPage 录入弹窗，loading 初始 true）、
//    ReceiptDetailPage（loading 初始 true → 整页 PageLoading）。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，sampleLoadingGating 同款）。
// 网络全 mock（msw node server），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import {
  render,
  screen,
  waitFor,
  cleanup,
  fireEvent,
  within,
} from "@testing-library/react";
import { server } from "../../setup.dom";
import { installShapeAdapters } from "../../helpers/seed";
import { ReportPreviewModal } from "@/features/data-entry/ReportPreviewModal";
import { EntryModal } from "@/features/data-entry/DataEntryPage";
import { ReceiptDetailPage } from "@/features/receipts/ReceiptDetailPage";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// ReceiptDetailPage 用 next/navigation 的 useParams 取路由参数（ReceiptDetailPage.dom 同款）
const mockParams = vi.hoisted(() => ({ id: "rc-t6-anchor" as string }));
vi.mock("next/navigation", () => ({
  useParams: () => mockParams,
  useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }),
}));

// pending 挂起：Promise 永不落定（锚用例只断言首帧，不需要放行）
function pendingGet(url: string) {
  return http.get(url, async () => {
    await delay("infinite");
    return HttpResponse.json({}, { status: 200 });
  });
}

// 无 templatePath 的类别——放行后 pickTemplateUrl=null 走「暂无报告模板」终态，
// 不触发 docx 渲染链（渲染链已有 reportTemplateRender/entryToReportChain 覆盖）
const T6_RECEIPT = {
  id: "rc-t6-1",
  commissionCode: "WT-T6-001",
  categoryCode: "RN-T6-NOTPL",
} as never;

// 受控 deferral gate（task-5-report brandsGate 配方）：挂住 initReportTemplateData
// 的 report-names 拉取，同一挂载实例上可放行测「挂起→放行→收口」全路径。
const tplGate: { hold: boolean; release: (() => void) | null } = {
  hold: false,
  release: null,
};

beforeEach(() => {
  cleanup();
  tplGate.hold = false;
  tplGate.release = null;
  installShapeAdapters(server);
});

afterEach(() => {
  tplGate.release?.(); // 放行可能仍挂着的拉取，避免悬挂请求跨用例
  cleanup();
  server.resetHandlers();
});

describe("ReportPreviewModal A4 预览数据区门控（REQ-2026-040 T6）", () => {
  beforeEach(() => {
    server.use(
      http.get("*/api/report-names", async () => {
        if (tplGate.hold) {
          await new Promise<void>((resolve) => {
            tplGate.release = resolve;
          });
        }
        return HttpResponse.json({
          items: [
            {
              id: "rn-t6",
              code: "RN-T6-NOTPL",
              name: "T6 无模板类别",
              sortOrder: 0,
            },
          ],
          page: 1,
          pageSize: 200,
          total: 1,
        });
      }),
    );
  });

  it("模板数据未到：正文区无 A4 数据渲染、「生成预览中」提示可见；加载中弹窗仍可关闭", async () => {
    const onClose = vi.fn();
    tplGate.hold = true;
    render(<ReportPreviewModal open receipt={T6_RECEIPT} onClose={onClose} />);

    // 数据区严格门控：提示可见、A4 正文不渲染
    //（现状红：loading 初始 false + 提示与空 A4 壳并存渲染）
    await waitFor(() => {
      expect(screen.getByText("生成预览中...")).toBeInTheDocument();
    });
    expect(document.getElementById("report-print-wrap")).toBeNull();

    // 外壳/标题栏不动：标题、打印/最大化/关闭钮保持可交互（加载中弹窗仍可关闭）；
    // 2026-11-27 统一对话框头：× 字符钮退役换共享按钮组；
    // 2026-11-30 用户反馈：v1 叠印遗留的 X/Y 偏移/套打工具栏与底部 关闭/打印 footer
    // 整体退役——打印钮入共享标题栏组，关闭走标题栏
    expect(screen.getByText("报告预览", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("X 偏移(mm)")).toBeNull();
    const headerBar = screen.getByText("报告预览", {
      exact: true,
    }).parentElement as HTMLElement;
    expect(within(headerBar).getByRole("button", { name: "打印" })).toBeTruthy();
    expect(within(headerBar).getByRole("button", { name: "刷新数据" })).toBeTruthy();
    expect(within(headerBar).getByRole("button", { name: "最大化" })).toBeTruthy();
    fireEvent.click(within(headerBar).getByRole("button", { name: "关闭" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("数据到：提示消失、门控解除（无模板类别走「暂无报告模板」终态，不停在加载态）", async () => {
    const onClose = vi.fn();
    tplGate.hold = true;
    render(<ReportPreviewModal open receipt={T6_RECEIPT} onClose={onClose} />);
    await screen.findByText("生成预览中...");

    // 放行 initReportTemplateData：init 落定 → 无模板终态 → loading 解除
    tplGate.hold = false;
    tplGate.release?.();
    await screen.findByText(/暂无报告模板/);
    expect(screen.queryByText("生成预览中...")).not.toBeInTheDocument();
  });
});

describe("C 组合规锚：挂载即加载中（REQ-2026-040 T6，行为已合规只补锚，允许直接绿）", () => {
  it("EntryModal（数据录入弹窗）挂载即显示加载指示，数据区不先渲染（锚）", () => {
    server.use(pendingGet("*/api/samples*"));
    render(<EntryModal receipt={T6_RECEIPT} onClose={() => {}} />);
    // 2026-11-10 门：loading 初始 true——首帧即 spinner + 文案
    //（同步断言，不给任何源落定机会；挂 samples 一源即整链挂起）
    expect(screen.getByRole("status", { name: "加载中" })).toBeInTheDocument();
    expect(screen.getByText("加载中，请稍候...")).toBeInTheDocument();
    expect(screen.queryByText("暂无样品")).toBeNull();
  });

  it("ReceiptDetailPage 挂载即整页 PageLoading，详情内容不先渲染（锚）", () => {
    mockParams.id = "rc-t6-anchor";
    server.use(pendingGet("*/api/receipts/rc-t6-anchor"));
    render(<ReceiptDetailPage />);
    expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    expect(screen.queryByText("详情信息")).toBeNull();
  });
});
