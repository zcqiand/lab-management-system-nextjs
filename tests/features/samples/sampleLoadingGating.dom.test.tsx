// REQ-2026-040 T5 样品族加载态补门控——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §2/§3：
//  - SampleList：表体数据区按 loading 真值门控（refetch/搜索期间旧行不可见，
//    :159 `loading && list.length===0` 条件行内文本随翻转收口）；
//  - SampleManagerModal：loading 初始 true（refetch 期间旧样品行不可见）+
//    加载中弹窗仍可关闭；字典（码表）来源加载期间下拉区行内「加载中...」，
//    字典到才出选项。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，contractsLoadingGating 同款）。
// 网络全 mock（msw node server + delay('infinite') 制造 pending），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { server } from "../../setup.dom";
import { installShapeAdapters } from "../../helpers/seed";
import { SampleList } from "@/features/samples/SampleList";
import { SampleManagerModal } from "@/features/samples/SampleManagerModal";
import { useSampleStore } from "@/state/sampleStore";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

type FetchMode = "ok" | "hold" | "error";

const SAMPLE_ROW = {
  id: "s-ld-1",
  tenantId: "TENANT-001",
  receiptId: "rc-ld",
  sampleCode: "LD-S-001",
  sampleName: "水泥",
  brand: "32.5",
  ext: {},
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("SampleList 表体加载态门控（REQ-2026-040 T5）", () => {
  const mode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    mode.value = "ok";
    installShapeAdapters(server);
    useSampleStore.setState({
      list: [],
      total: 0,
      current: null,
      loading: false,
      error: null,
    });
    server.use(
      http.get("*/api/samples", async () => {
        if (mode.value === "hold") {
          await delay("infinite");
        }
        if (mode.value === "error") {
          return HttpResponse.json({ message: "boom" }, { status: 500 });
        }
        return HttpResponse.json({
          items: [SAMPLE_ROW],
          page: 1,
          pageSize: 10,
          total: 1,
        });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
    useSampleStore.setState({
      list: [],
      total: 0,
      current: null,
      loading: false,
      error: null,
    });
  });

  it("搜索 refetch 期间表体按 loading 真值门控：加载中可见、旧行不可见；数据到才渲染", async () => {
    render(<SampleList />);
    await screen.findByText("LD-S-001"); // 首载行已渲染

    mode.value = "hold";
    fireEvent.click(screen.getByRole("button", { name: "搜索" }));
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeInTheDocument();
    });
    expect(screen.queryByText("LD-S-001")).toBeNull(); // 旧行不可见（现状红：B6 保旧数据）

    // 放行 + 重新拉取：数据到才渲染，加载指示消失
    mode.value = "ok";
    fireEvent.click(screen.getByRole("button", { name: "搜索" }));
    expect(await screen.findByText("LD-S-001")).toBeTruthy();
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
  });

  it("error 分支：错误条可见（role=alert）、加载中消失，不停在加载态", async () => {
    mode.value = "error";
    render(<SampleList />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
    expect(screen.queryByText("LD-S-001")).toBeNull();
  });
});

describe("SampleManagerModal 加载态（REQ-2026-040 T5）", () => {
  const mode = { value: "ok" as FetchMode };
  // 字典挂起独立开关：hold 只挂 brands 码表，样品列表照常就绪（mode 会连样品一起挂）
  const dictMode = { value: "ok" as FetchMode };
  // 可放行的字典挂起（换类别 refetch 用：挂住重挂组件的同一次拉取再放行）
  const brandsGate: { hold: boolean; release: (() => void) | null } = {
    hold: false,
    release: null,
  };

  const receiptA = {
    id: "rc-ld-a",
    commissionCode: "WT-LD-001",
    categoryCode: "RN-102-2",
  } as never;
  const receiptB = {
    id: "rc-ld-b",
    commissionCode: "WT-LD-002",
    categoryCode: "RN-101", // 与 receiptA 不同类别——换类别驱动字典 refetch
  } as never;

  const dictRow = (code: string, name: string) => ({
    code,
    inspectionObjectCode: "OBJ-X",
    name,
    remark: "",
    sortOrder: 1,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  });

  beforeEach(() => {
    cleanup();
    mode.value = "ok";
    dictMode.value = "ok";
    brandsGate.hold = false;
    brandsGate.release = null;
    installShapeAdapters(server);
    server.use(
      http.get("*/api/samples", async ({ request }) => {
        if (mode.value === "hold") {
          await delay("infinite");
        }
        const receiptId = new URL(request.url).searchParams.get("receiptId");
        const items = receiptId === "rc-ld-a" ? [SAMPLE_ROW] : [];
        return HttpResponse.json({ items, page: 1, pageSize: 100, total: items.length });
      }),
      // 2026-12-12 四码表按报告过滤裁定：本测只测加载门控，links 恒回 OBJ-X 关联
      // （dictRow 全行 inspectionObjectCode=OBJ-X，过滤后选项不变）
      http.get("*/api/report-names/links/object", async ({ request }) => {
        const rn = new URL(request.url).searchParams.get("reportNameCode") ?? "";
        return HttpResponse.json({
          items: [{ inspectionObjectCode: "OBJ-X", reportNameCode: rn, remark: "" }],
          page: 1,
          pageSize: 1,
          total: 1,
        });
      }),
      http.get("*/api/catalog/brands", async () => {
        if (dictMode.value === "hold") {
          await delay("infinite");
        }
        if (brandsGate.hold) {
          // 可放行挂起：等测试放行再返回（refetch 同一次拉取的受控延迟）
          await new Promise<void>((resolve) => {
            brandsGate.release = resolve;
          });
        }
        return HttpResponse.json({
          items: [dictRow("BR-1", "32.5"), dictRow("BR-2", "42.5")],
          page: 1,
          pageSize: 2,
          total: 2,
        });
      }),
    );
  });

  afterEach(() => {
    brandsGate.release?.(); // 放行可能仍挂着的拉取，避免悬挂请求跨用例
    brandsGate.hold = false;
    cleanup();
    server.resetHandlers();
  });

  it("refetch（receipt 变化）期间表体按 loading 真值门控；加载中弹窗仍可关闭", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <SampleManagerModal receipt={receiptA} onClose={onClose} />,
    );
    await screen.findByText("LD-S-001"); // 首载样品行已渲染

    mode.value = "hold";
    rerender(<SampleManagerModal receipt={receiptB} onClose={onClose} />);
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeInTheDocument();
    });
    expect(screen.queryByText("LD-S-001")).toBeNull(); // 旧样品行不可见（现状红：旧行随 loading 并存）
    // 标题与关闭按钮保持可交互（加载中弹窗仍可关闭）；
    // 2026-11-27 统一对话框头：三钮齐全（刷新/最大化/关闭），加载中同样可点
    expect(screen.getByRole("button", { name: "刷新数据" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("字典（码表）来源加载期间下拉区行内加载中；字典到才出选项", async () => {
    dictMode.value = "hold"; // 挂 brands 码表（样品列表照常就绪）
    render(<SampleManagerModal receipt={receiptA} onClose={() => {}} />);
    await screen.findByRole("button", { name: "编辑" }); // 样品列表已就绪
    fireEvent.click(screen.getByRole("button", { name: "新建样品" }));
    // 码表 pending：四个字典下拉区显示加载中（现状红：渲染「——」空下拉、无加载指示）
    await waitFor(() => {
      expect(screen.getAllByText("加载中...").length).toBeGreaterThanOrEqual(4);
    });

    // 放行 + 重挂载：字典到才渲染下拉选项
    mode.value = "ok";
    cleanup();
    server.resetHandlers();
    installShapeAdapters(server);
    server.use(
      http.get("*/api/samples", ({ request }) => {
        const receiptId = new URL(request.url).searchParams.get("receiptId");
        const items = receiptId === "rc-ld-a" ? [SAMPLE_ROW] : [];
        return HttpResponse.json({ items, page: 1, pageSize: 100, total: items.length });
      }),
      http.get("*/api/catalog/brands", () =>
        HttpResponse.json({
          items: [dictRow("BR-1", "32.5"), dictRow("BR-2", "42.5")],
          page: 1,
          pageSize: 2,
          total: 2,
        }),
      ),
      // resetHandlers 后 links handler 也被清——同批补回（2026-12-12 过滤裁定）
      http.get("*/api/report-names/links/object", async ({ request }) => {
        const rn = new URL(request.url).searchParams.get("reportNameCode") ?? "";
        return HttpResponse.json({
          items: [{ inspectionObjectCode: "OBJ-X", reportNameCode: rn, remark: "" }],
          page: 1,
          pageSize: 1,
          total: 1,
        });
      }),
    );
    render(<SampleManagerModal receipt={receiptA} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "新建样品" }));
    const brandSel = (await screen.findByLabelText("牌号")) as HTMLSelectElement;
    const names = [...brandSel.options].map((o) => o.textContent);
    expect(names).toContain("32.5");
    expect(names).toContain("42.5");
  });

  it("换类别 refetch 期间字典下拉区行内加载中、旧类别选项不可见；新选项到才渲染（fix round 1）", async () => {
    dictMode.value = "ok";
    const { rerender } = render(
      <SampleManagerModal receipt={receiptA} onClose={() => {}} />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "新建样品" }));
    // 首载完成：牌号下拉已渲染选项
    const first = (await screen.findByLabelText("牌号")) as HTMLSelectElement;
    expect([...first.options].map((o) => o.textContent)).toContain("32.5");

    // 换类别（categoryCode 变化驱动字典 effect refetch），brands 受控挂起
    brandsGate.hold = true;
    rerender(<SampleManagerModal receipt={receiptB} onClose={() => {}} />);
    // refetch 期间：字典下拉区加载中、旧下拉本体不可见
    // （现状红：dictsLoading 不随 refetch 重置，上一类别旧选项继续渲染）
    await waitFor(() => {
      expect(screen.getAllByText("加载中...").length).toBeGreaterThanOrEqual(4);
    });
    expect(screen.queryByLabelText("牌号")).toBeNull();

    // 放行新类别字典：下拉本体才回来渲染选项
    brandsGate.hold = false;
    brandsGate.release?.();
    const brandSel = (await screen.findByLabelText("牌号")) as HTMLSelectElement;
    const names = [...brandSel.options].map((o) => o.textContent);
    expect(names).toContain("32.5");
    expect(names).toContain("42.5");
  });
});
