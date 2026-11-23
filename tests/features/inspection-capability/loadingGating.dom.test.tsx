// REQ-2026-040 T1 检测能力族加载态翻转——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §2/§3：
//  - 门控写 loading 真值，禁 `loading && list.length === 0`（B6 保旧行为全数翻转）；
//  - refetch（筛选/换源）期间数据区显示加载指示，旧行/空态替身不可见；
//  - error 分支在 loading 门控之前：错误条可见，「加载中」随之结束不永久卡。
// 工程设施测试：不挂 fn ID（fn.ts 纪律，loading/pageLoading.dom.test 同款）。
// 网络全 mock（msw node server + delay('infinite') 制造 pending），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import {
  render,
  screen,
  waitFor,
  cleanup,
  within,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { InspectionCapabilityPage } from "@/features/inspection-capability/InspectionCapabilityPage";
import { AssociationManager } from "@/features/inspection-capability/AssociationManager";
import { TechnicalRequirementList } from "@/features/inspection-capability/TechnicalRequirementList";
import { CalculationMethodList } from "@/features/inspection-capability/CalculationMethodList";
import { ParamInterfaceList } from "@/features/inspection-capability/ParamInterfaceList";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";
import { useAuthStore } from "@/state/authStore";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

type FetchMode = "ok" | "hold" | "error";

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

/** 三态端点：hold=无限悬挂（pending）；error=500；ok=放行 payload。 */
function modeHandler(url: string, mode: { value: FetchMode }, payload: () => unknown) {
  return http.get(url, async () => {
    if (mode.value === "hold") {
      await delay("infinite");
    }
    if (mode.value === "error") {
      return HttpResponse.json({ message: "boom" }, { status: 500 });
    }
    return HttpResponse.json(payload() as Parameters<typeof HttpResponse.json>[0]);
  });
}

const AM_PROPS = {
  ariaLabel: "OBJ-SP01-P1 关联检测参数",
  endpoint: "/inspection-object-parameters",
  parentParam: "inspectionObjectCode",
  parentCode: "OBJ-SP01-P1",
  targetLabel: "检测参数",
  targetEndpoint: "/inspection-parameters",
  targetParam: "inspectionParameterCode",
  targetValueKey: "code",
  targetTextKey: "name",
} as const;

describe("InspectionCapabilityPage refetch 加载态（REQ-2026-040）", () => {
  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  it("筛选 refetch 期间数据区显示 PageLoading 且旧行不可见；数据到才渲染", async () => {
    // 三态 handler（flag 控制）贯穿全用例：ok 首载 → hold 制造 refetch pending → ok 放行
    const mode = { value: "ok" as FetchMode };
    server.use(
      modeHandler("*/api/inspection/objects", mode, () => ({
        items: [
          {
            id: "x1",
            code: "OBJ-SP01-P1",
            name: "水泥",
            isOfficial: true,
            enabled: true,
          },
        ],
        total: 1,
        page: 1,
        pageSize: "50",
      })),
    );
    render(<InspectionCapabilityPage resource="objects" />);
    // 首载数据已渲染
    await screen.findByRole("button", { name: "编辑 OBJ-SP01-P1" });

    // 切 hold 后触发筛选 refetch：数据区必须翻到加载态，旧行不可见
    mode.value = "hold";
    const user = userEvent.setup();
    const select = screen.getByLabelText("检测专项筛选") as HTMLSelectElement;
    await waitFor(() => {
      expect([...select.querySelectorAll("option")].some((o) => o.value === "SP01")).toBe(
        true,
      );
    });
    await user.selectOptions(select, "SP01");
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "编辑 OBJ-SP01-P1" })).toBeNull();

    // 放行 + 重挂载：数据到才渲染数据区
    mode.value = "ok";
    cleanup();
    render(<InspectionCapabilityPage resource="objects" />);
    await screen.findByRole("button", { name: "编辑 OBJ-SP01-P1" });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("error 分支：加载失败显示错误条，不停在加载态", async () => {
    server.use(
      modeHandler("*/api/inspection/objects", { value: "error" }, () => ({
        items: [],
        total: 0,
      })),
    );
    render(<InspectionCapabilityPage resource="objects" />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });
});

describe("AssociationManager 关联列表加载态（REQ-2026-040）", () => {
  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  it("junction list 未决时行内「加载中...」可见、「暂无关联」不可见；数据到才渲染", async () => {
    // 三态 handler（flag 控制）贯穿全用例：hold 未决 → ok 放行种子关联行
    const mode = { value: "hold" as FetchMode };
    server.use(
      modeHandler("*/api/inspection/links/object-parameter", mode, () => ({
        items: [
          {
            inspectionObjectCode: "OBJ-SP01-P1",
            inspectionParameterCode: "IP-0001",
            qualificationLevel: "QUALIFIED",
          },
        ],
        total: 1,
      })),
    );
    render(<AssociationManager {...AM_PROPS} />);
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeTruthy();
    });
    expect(screen.queryByText("暂无关联")).toBeNull();

    // 放行 + 重挂载：关联行可见
    mode.value = "ok";
    cleanup();
    render(<AssociationManager {...AM_PROPS} />);
    expect(await screen.findByRole("button", { name: "移除 IP-0001" })).toBeTruthy();
    expect(screen.queryByText("加载中...")).toBeNull();
  });

  it("error 分支：加载失败错误条可见，加载中消失", async () => {
    server.use(
      modeHandler("*/api/inspection/links/object-parameter", { value: "error" }, () => ({
        items: [],
        total: 0,
      })),
    );
    render(<AssociationManager {...AM_PROPS} />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByText("加载中...")).toBeNull();
  });
});

// ---- TechnicalRequirementList：列表数据区（树右列）加载态 ----
// 自含 mock 世界：OBJ-T1 → STD-A/STD-B 双标准，各挂 1 行技术要求。

const C_OBJECTS = [
  {
    id: "o1",
    code: "OBJ-T1",
    name: "对象一",
    sortOrder: 1,
    standardCodes: "STD-A，STD-B",
  },
];
const C_STANDARDS = [
  { id: "s1", code: "STD-A", name: "标准甲", sortOrder: 1 },
  { id: "s2", code: "STD-B", name: "标准乙", sortOrder: 2 },
];
const C_LINKS = [
  {
    inspectionObjectCode: "OBJ-T1",
    inspectionStandardCode: "STD-A",
    role: "JUDGMENT",
  },
  {
    inspectionObjectCode: "OBJ-T1",
    inspectionStandardCode: "STD-B",
    role: "JUDGMENT",
  },
];
const cRow = (id: string, std: string) => ({
  id,
  inspectionObjectCode: "OBJ-T1",
  inspectionParameterCode: "IP-X1",
  judgmentStandardCode: std,
  comparison: "≥",
  minValue: 1,
  maxValue: 2,
  sortOrder: 1,
});

describe("TechnicalRequirementList 列表数据区加载态（REQ-2026-040）", () => {
  const listMode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
    listMode.value = "ok";
    server.use(
      http.get("*/api/inspection/objects", () =>
        HttpResponse.json({ items: C_OBJECTS, total: 1, page: 1, pageSize: 500 }),
      ),
      http.get("*/api/inspection/standards", ({ request }) => {
        const obj = new URL(request.url).searchParams.get("inspectionObjectCode");
        return HttpResponse.json({
          items: obj === "OBJ-T1" ? C_STANDARDS : [],
          total: obj === "OBJ-T1" ? C_STANDARDS.length : 0,
          page: 1,
          pageSize: 500,
        });
      }),
      http.get("*/api/inspection/links/object-standard", ({ request }) => {
        const q = new URL(request.url).searchParams;
        const items = C_LINKS.filter(
          (l) =>
            (q.get("role") === null || l.role === q.get("role")) &&
            (q.get("inspectionObjectCode") === null ||
              l.inspectionObjectCode === q.get("inspectionObjectCode")),
        );
        return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 500 });
      }),
      http.get("*/api/inspection/dictionary/objects", () =>
        HttpResponse.json({ items: C_OBJECTS, total: 1, page: 1, pageSize: 1000 }),
      ),
      http.get("*/api/inspection/dictionary/parameters", () =>
        HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 1000 }),
      ),
      http.get("*/api/technical-requirements", async ({ request }) => {
        if (listMode.value === "hold") {
          await delay("infinite");
        }
        if (listMode.value === "error") {
          return HttpResponse.json({ message: "boom" }, { status: 500 });
        }
        const std = new URL(request.url).searchParams.get("judgmentStandardCode");
        const items =
          std === "STD-A"
            ? [cRow("tr-a", "STD-A")]
            : std === "STD-B"
              ? [cRow("tr-b", "STD-B")]
              : [];
        return HttpResponse.json(items);
      }),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  /** 展开项目并选中标准（2 级树导航，maintenance.dom.test 同款） */
  async function selectStandard(objectCode: string, stdCode: string) {
    fireEvent.click(await screen.findByTestId(`object-${objectCode}`));
    fireEvent.click(await screen.findByTestId(`standard-${stdCode}`));
  }

  it("切换标准 refetch 期间数据区显示加载中且旧行不可见；数据到才渲染", async () => {
    render(<TechnicalRequirementList />);
    await selectStandard("OBJ-T1", "STD-A");
    await screen.findByTestId("row-tr-a"); // 首选标准数据已渲染

    // 挂 pending 后切换标准：数据区必须翻到加载态，旧行不可见
    listMode.value = "hold";
    fireEvent.click(screen.getByTestId("standard-STD-B"));
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeTruthy();
    });
    expect(screen.queryByTestId("row-tr-a")).toBeNull();

    // 放行 + 重挂载：数据到才渲染
    listMode.value = "ok";
    cleanup();
    render(<TechnicalRequirementList />);
    await selectStandard("OBJ-T1", "STD-B");
    await screen.findByTestId("row-tr-b");
    expect(screen.queryByText("加载中...")).toBeNull();
  });

  it("error 分支：列表加载失败显示错误条，不停在加载态", async () => {
    render(<TechnicalRequirementList />);
    await selectStandard("OBJ-T1", "STD-A");
    await screen.findByTestId("row-tr-a");
    listMode.value = "error";
    fireEvent.click(screen.getByTestId("standard-STD-B"));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByText("加载中...")).toBeNull();
  });
});

// ---- CalculationMethodList：表单下拉源加载态 ----
// 树走种子（OBJ-SP01-P5 → GB/T 50081-2019，maintenance 同链路）；
// 表单下拉源（/api/inspection/dictionary/*）用三态 handler 控制。

describe("CalculationMethodList 表单下拉源加载态（REQ-2026-040）", () => {
  const dictMode = { value: "hold" as FetchMode };

  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
    dictMode.value = "hold";
    // 表单下拉源双请求真源：objects 走 /api/inspection/objects（与树同端点，
    // pageSize 1000≠树 500），parameters 走 /api/inspection/parameters（树不用）
    // ——hold parameters 一支即可让 sources Promise.all 保持未决，不误伤树加载。
    server.use(
      modeHandler("*/api/inspection/parameters", dictMode, () => ({
        items: [{ code: "IP-Y1", name: "参数甲" }],
        total: 1,
        page: 1,
        pageSize: 1000,
      })),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  /** 展开种子项目并选中检测标准，新建按钮可用后打开弹窗 */
  async function openCreateModal() {
    render(<CalculationMethodList />);
    fireEvent.click(await screen.findByTestId("object-OBJ-SP01-P5"));
    fireEvent.click(await screen.findByTestId("standard-GB/T 50081-2019"));
    const createBtn = await waitFor(() => {
      const b = screen.getByRole("button", { name: "新建" });
      expect(b).not.toBeDisabled();
      return b;
    });
    fireEvent.click(createBtn);
    return screen.findByRole("heading", { name: "新建计算方法" });
  }

  it("下拉源加载期间下拉区显示加载中，空下拉替身不渲染；源到齐才渲染下拉", async () => {
    const heading = await openCreateModal();
    // 弹窗体（bg-white 容器）内加载中可见，两个来源下拉不渲染空态替身
    const modalBody = heading.parentElement!.parentElement!;
    await waitFor(() => {
      // 两支来源下拉各一支「加载中...」（检测项目/检测参数）
      expect(within(modalBody).getAllByText("加载中...").length).toBe(2);
    });
    expect(screen.queryByLabelText("检测项目")).toBeNull();
    expect(screen.queryByLabelText("检测参数")).toBeNull();

    // 放行 + 重挂载：源到齐，下拉区渲染 select
    dictMode.value = "ok";
    cleanup();
    render(<CalculationMethodList />);
    fireEvent.click(await screen.findByTestId("object-OBJ-SP01-P5"));
    fireEvent.click(await screen.findByTestId("standard-GB/T 50081-2019"));
    const createBtn = await waitFor(() => {
      const b = screen.getByRole("button", { name: "新建" });
      expect(b).not.toBeDisabled();
      return b;
    });
    fireEvent.click(createBtn);
    expect(await screen.findByLabelText("检测项目")).toBeTruthy();
    expect(await screen.findByLabelText("检测参数")).toBeTruthy();
    expect(screen.queryByText("加载中...")).toBeNull();
  });

  it("error 分支：错误条可见（role=alert）、加载中消失、下拉区回到表单", async () => {
    dictMode.value = "error";
    const heading = await openCreateModal();
    const modalBody = heading.parentElement!.parentElement!;
    // REQ-2026-040 §2 裁定 3：错误时显示既有错误条，不得停在永久加载
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(within(modalBody).queryByText("加载中...")).toBeNull();
    expect(screen.queryByLabelText("检测项目")).toBeTruthy();
    expect(screen.queryByLabelText("检测参数")).toBeTruthy();
  });
});

// ---- ParamInterfaceList / ReportNameList：B6 列表门控翻转（REQ-2026-040 T2）----
// §3 规约 2：门控写 loading 真值——翻页/保存后 refetch 期间数据区一律 PageLoading，
// 旧行不可见（禁 `loading && list.length === 0` 保旧）；规约 5：loadError 错误条
// 先于加载门控渲染，错误不算数据、加载态随之结束。

const piRow = (code: string, name: string) => ({
  id: code,
  code,
  name,
  config: null,
  description: "",
  version: 1,
});

const rnRow = (code: string, name: string) => ({
  id: code,
  code,
  name,
  fullName: "",
  description: "",
  sortOrder: 1,
});

/** 列表族三态 handler：hold=无限悬挂；error=500；ok=按 page 参数给行。
 * 注：Task 5（rules 直连分页适配）后组件取数恒 page:1+BIG_PAGE 拉全量、
 * 翻页改客户端切片不再发请求——refetch 触发面只剩保存/删除，见下方用例。 */
function pagedModeHandler(
  url: string,
  mode: { value: FetchMode },
  rowOf: (page: number) => { id: string; code: string; name: string }[],
) {
  return http.get(url, async ({ request }) => {
    if (mode.value === "hold") {
      await delay("infinite");
    }
    if (mode.value === "error") {
      return HttpResponse.json({ message: "boom" }, { status: 500 });
    }
    const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
    return HttpResponse.json({
      items: rowOf(page),
      total: 51,
      page,
      pageSize: 50,
    });
  });
}

describe("ParamInterfaceList 列表加载态（REQ-2026-040 T2）", () => {
  const mode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
    mode.value = "ok";
    server.use(
      pagedModeHandler("*/api/param-interfaces", mode, (page) =>
        page === 1 ? [piRow("PI-A", "界面甲")] : [piRow("PI-B", "界面乙")],
      ),
      http.delete("*/api/param-interfaces/:code", () => HttpResponse.json({})),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  it("删除 refetch 期间数据区显示 PageLoading 且旧行不可见；数据到才渲染", async () => {
    render(<ParamInterfaceList />);
    await screen.findByRole("button", { name: "编辑 PI-A" });

    // 挂 pending 后删除行触发 refetch（翻页已改客户端切片不发请求）：数据区必须翻到
    // 加载态，旧行不可见（B6 保旧行为已翻转；触发面改动见 Task 5 分页适配）
    mode.value = "hold";
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "删除 PI-A" }));
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "编辑 PI-A" })).toBeNull();

    // 放行 + 重挂载：数据到才渲染（行可见、加载态消失）
    mode.value = "ok";
    cleanup();
    render(<ParamInterfaceList />);
    await screen.findByRole("button", { name: "编辑 PI-A" });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("error 分支：列表加载失败错误条可见（role=alert），不停在加载态", async () => {
    mode.value = "error";
    render(<ParamInterfaceList />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
    expect(screen.queryByText("加载中...")).toBeNull();
  });
});

describe("ReportNameList 列表加载态（REQ-2026-040 T2）", () => {
  const mode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
    mode.value = "ok";
    server.use(
      pagedModeHandler("*/api/report-names", mode, (page) =>
        page === 1 ? [rnRow("RN-A", "报告甲")] : [rnRow("RN-B", "报告乙")],
      ),
      http.delete("*/api/report-names/:code", () => HttpResponse.json({})),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  it("删除 refetch 期间数据区显示 PageLoading 且旧行不可见；数据到才渲染", async () => {
    render(<ReportNameList />);
    await screen.findByRole("button", { name: "编辑 RN-A" });

    // 挂 pending 后删除行触发 refetch（翻页已改客户端切片不发请求）：数据区必须翻到
    // 加载态，旧行不可见（B6 保旧行为已翻转；触发面改动见 Task 5 分页适配）
    mode.value = "hold";
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "删除 RN-A" }));
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "编辑 RN-A" })).toBeNull();

    // 放行 + 重挂载：数据到才渲染（行可见、加载态消失）
    mode.value = "ok";
    cleanup();
    render(<ReportNameList />);
    await screen.findByRole("button", { name: "编辑 RN-A" });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("error 分支：列表加载失败错误条可见（role=alert），不停在加载态", async () => {
    mode.value = "error";
    render(<ReportNameList />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
    expect(screen.queryByText("加载中...")).toBeNull();
  });
});

// ---- TwoLevelObjectStandardTree 懒加载子区（树展开节点的「加载中...」行）----
// 树整页门控（objectsReady，:348）与右列数据区门控已由 T1 翻转/核对；T2 只钉子区锚
// （§3 规约 4）：展开未就绪节点期间该节点子区显示「加载中...」，已就绪兄弟节点
// 子区不受外层翻转误伤；数据到才渲染子区标准行。

const D_OBJECTS = [
  {
    id: "o1",
    code: "OBJ-T1",
    name: "对象一",
    sortOrder: 1,
    standardCodes: "STD-A，STD-B",
  },
  {
    id: "o2",
    code: "OBJ-T2",
    name: "对象二",
    sortOrder: 2,
    standardCodes: "STD-C",
  },
];
const D_STANDARDS = [
  { id: "s1", code: "STD-A", name: "标准甲", sortOrder: 1 },
  { id: "s2", code: "STD-B", name: "标准乙", sortOrder: 2 },
  { id: "s3", code: "STD-C", name: "标准丙", sortOrder: 3 },
];
const D_LINKS = [
  { inspectionObjectCode: "OBJ-T1", inspectionStandardCode: "STD-A", role: "JUDGMENT" },
  { inspectionObjectCode: "OBJ-T1", inspectionStandardCode: "STD-B", role: "JUDGMENT" },
  { inspectionObjectCode: "OBJ-T2", inspectionStandardCode: "STD-C", role: "JUDGMENT" },
];

describe("TwoLevelObjectStandardTree 懒加载子区加载态（REQ-2026-040 T2）", () => {
  const stdMode = { value: "ok" as FetchMode };

  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
    stdMode.value = "ok";
    server.use(
      http.get("*/api/inspection/objects", () =>
        HttpResponse.json({ items: D_OBJECTS, total: 2, page: 1, pageSize: 500 }),
      ),
      http.get("*/api/inspection/standards", async ({ request }) => {
        if (stdMode.value === "hold") {
          await delay("infinite");
        }
        if (stdMode.value === "error") {
          return HttpResponse.json({ message: "boom" }, { status: 500 });
        }
        const obj = new URL(request.url).searchParams.get("inspectionObjectCode");
        const items =
          obj === "OBJ-T1"
            ? D_STANDARDS.filter((s) => s.code !== "STD-C")
            : obj === "OBJ-T2"
              ? D_STANDARDS.filter((s) => s.code === "STD-C")
              : D_STANDARDS;
        return HttpResponse.json({
          items,
          total: items.length,
          page: 1,
          pageSize: 500,
        });
      }),
      http.get("*/api/inspection/links/object-standard", ({ request }) => {
        const q = new URL(request.url).searchParams;
        const items = D_LINKS.filter(
          (l) =>
            (q.get("role") === null || l.role === q.get("role")) &&
            (q.get("inspectionObjectCode") === null ||
              l.inspectionObjectCode === q.get("inspectionObjectCode")),
        );
        return HttpResponse.json({
          items,
          total: items.length,
          page: 1,
          pageSize: 500,
        });
      }),
      http.get("*/api/technical-requirements", ({ request }) => {
        const std = new URL(request.url).searchParams.get("judgmentStandardCode");
        const items =
          std === "STD-A"
            ? [cRow("tr-a", "STD-A")]
            : std === "STD-C"
              ? [cRow("tr-c", "STD-C")]
              : [];
        return HttpResponse.json(items);
      }),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  it("展开未就绪节点期间其子区显示「加载中...」，已就绪兄弟节点不受影响；数据到才渲染子区", async () => {
    render(<TechnicalRequirementList />);
    // 先展开 OBJ-T1（standards 放行）→ 子区就绪并选中标准
    fireEvent.click(await screen.findByTestId("object-OBJ-T1"));
    fireEvent.click(await screen.findByTestId("standard-STD-A"));
    await screen.findByTestId("row-tr-a");

    // 再展开 OBJ-T2（standards 挂 pending）：OBJ-T2 子区显示「加载中...」，
    // 已就绪的 OBJ-T1 子区（STD-A/STD-B）不受影响
    stdMode.value = "hold";
    fireEvent.click(screen.getByTestId("object-OBJ-T2"));
    await waitFor(() => {
      expect(screen.getByText("加载中...")).toBeTruthy();
    });
    expect(screen.getByTestId("standard-STD-A")).toBeTruthy();
    expect(screen.queryByTestId("standard-STD-C")).toBeNull();

    // 放行 + 重挂载：OBJ-T2 子区数据到才渲染
    stdMode.value = "ok";
    cleanup();
    render(<TechnicalRequirementList />);
    fireEvent.click(await screen.findByTestId("object-OBJ-T2"));
    await screen.findByTestId("standard-STD-C");
    expect(screen.queryByText("加载中...")).toBeNull();
  });
});
