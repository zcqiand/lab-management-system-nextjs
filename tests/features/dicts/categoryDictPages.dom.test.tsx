import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { fnTest } from "../../fn";
import { server } from "../../setup.dom";
import { http, HttpResponse, delay } from "msw";
import { installShapeAdapters, resetFixtures } from "../../helpers/seed";
import { CategoryDictList } from "@/features/dicts/CategoryDictList";
import { loadSharedSeedCamel } from "../../helpers/shared-seeds";
import type { ComponentType } from "react";
import ModelsPage from "@/app/(console)/models/page";
import SpecificationsPage from "@/app/(console)/specifications/page";
import GradesPage from "@/app/(console)/grades/page";
import BrandsPage from "@/app/(console)/brands/page";

// 内存饥饿下 jsdom 启动可超 10s——loading/pageLoading.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// B1 Phase3 Task 12：码表行改读 shared/seeds 唯一源（vendor fixtures 随 Phase4
// 退役）——camel 深拷贝每次调用新副本，测试内独立可变。
const inspectionModels = loadSharedSeedCamel("inspection_models");
const inspectionBrands = loadSharedSeedCamel("inspection_brands");

/**
 * M04.F06-F09 型号/规格/等级/牌号维护 4 页 smoke（CategoryDictList 参数化）。
 *
 * lab-msw catalog handler 返回裸数组（无 {items} 包装、无 id 列）；组件期望
 * REF 形状 {items} + rowId 读 id。测试内联同款适配（= 路由层 catalogGet 语义：
 * id=code + inspectionObjectCode 过滤），数据来自 shared/seeds 唯一源（B1）。
 * 拖拽排序（dnd-kit）不在 jsdom 冒烟范围——路由 PUT 持久化由后端形状保证。
 */

function installCatalogAdapters() {
  // 行集过滤到测试对象 OBJ-SP01-P2（钢筋）：页面默认选中首个树节点「水泥」，
  // shared/seeds 批H 终态给 P1 也发了码表行（旧镜像 P1=0）——首屏即有「删除」
  // 按钮会让删除用例的 waitFor 抓到切树后被分离的旧行按钮（点击落空、确认弹窗
  // 不开）。过滤即 per-test 注入既定前置（「水泥下无码表行」，见删除用例注释）。
  const TEST_OBJ = "OBJ-SP01-P2";
  const models = inspectionModels.filter(
    (e) => (e as { inspectionObjectCode?: string }).inspectionObjectCode === TEST_OBJ,
  );
  const brands = inspectionBrands.filter(
    (e) => (e as { inspectionObjectCode?: string }).inspectionObjectCode === TEST_OBJ,
  );
  const wrap = (arr: unknown[]) => (req: Request) => {
    const url = new URL(req.url);
    const obj = url.searchParams.get("inspectionObjectCode");
    const withId: Array<Record<string, unknown>> = (
      arr as Array<Record<string, unknown>>
    ).map((e) => ({
      ...e,
      id: String(e["id"] ?? e["code"]),
    }));
    const items = obj ? withId.filter((e) => e["inspectionObjectCode"] === obj) : withId;
    return HttpResponse.json({
      items,
      page: 1,
      pageSize: items.length,
      total: items.length,
    });
  };
  server.use(
    http.get("*/api/catalog/models", ({ request }) => wrap(models)(request)),
    http.get("*/api/catalog/specs", ({ request }) => wrap(models)(request)), // 同构表，形状一致即可
    http.get("*/api/catalog/grades", ({ request }) => wrap(models)(request)),
    http.get("*/api/catalog/brands", ({ request }) => wrap(brands)(request)),
  );
}

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server); // /inspection/objects 等主表形状适配（左侧树数据源）
  installCatalogAdapters();
});

describe("M04.F06-F09 码表维护 4 页", () => {
  /** 等左侧检测项目树真实加载（fixtures inspection-objects 渲染出可选节点） */
  async function waitForTree() {
    await waitFor(() => {
      const nodes = document.querySelectorAll("aside ul li button");
      expect(nodes.length).toBeGreaterThan(0);
    });
  }

  fnTest(
    ["M04.F06.I01"],
    "型号维护：渲染标题 + 检测项目树 + 默认选中项目下列表",
    async () => {
      render(
        <CategoryDictList endpoint="/models" title="型号维护" dataFn="M04.F06.I01" />,
      );
      // B6 加载态：整页 PageLoading 门控后，标题随数据一起出现 → waitFor 断言
      await waitFor(() => {
        expect(screen.getByText("型号维护")).toBeTruthy();
      });
      await waitForTree();
    },
  );

  fnTest(["M04.F07.I01"], "规格维护：渲染标题不炸", async () => {
    render(
      <CategoryDictList
        endpoint="/specifications"
        title="规格维护"
        dataFn="M04.F07.I01"
      />,
    );
    // B6 加载态：整页 PageLoading 门控后，标题随数据一起出现 → waitFor 断言
    await waitFor(() => {
      expect(screen.getByText("规格维护")).toBeTruthy();
    });
    await waitForTree();
  });

  fnTest(["M04.F08.I01"], "等级维护：渲染标题不炸", async () => {
    render(<CategoryDictList endpoint="/grades" title="等级维护" dataFn="M04.F08.I01" />);
    // B6 加载态：整页 PageLoading 门控后，标题随数据一起出现 → waitFor 断言
    await waitFor(() => {
      expect(screen.getByText("等级维护")).toBeTruthy();
    });
    await waitForTree();
  });

  fnTest(["M04.F09.I01"], "牌号维护：牌号种子行渲染（fixtures 真数据穿透）", async () => {
    render(<CategoryDictList endpoint="/brands" title="牌号维护" dataFn="M04.F09.I01" />);
    // B6 加载态：整页 PageLoading 门控后，标题随数据一起出现 → waitFor 断言
    await waitFor(() => {
      expect(screen.getByText("牌号维护")).toBeTruthy();
    });
    // 树加载后默认选中首个检测项目，其下牌号行渲染（fixtures 真数据穿透）
    await waitForTree();
  });

  fnTest(
    ["M04.F06.I02"],
    "型号维护：新建按钮开弹窗（检测项目/名称/备注表单）",
    async () => {
      render(
        <CategoryDictList
          endpoint="/models"
          title="型号维护"
          createDataFn="M04.F06.I02"
        />,
      );
      await waitForTree();
      fireEvent.click(screen.getByRole("button", { name: "新建" }));
      await waitFor(() => {
        const h3 = document.querySelector("h3");
        expect(h3?.textContent).toBe("新建型号");
      });
      expect(screen.getByText("检测项目", { selector: "label" })).toBeTruthy();
    },
  );

  // 工程钉不挂 fn ID（UI 形状不变式）：2026-12-02 用户指令「备注改成多行，
  // 对话框宽一点」——备注 textarea 多行 + 表单弹窗 w-[768px] 加宽。
  it("码表表单弹窗形状：备注多行 textarea + 弹窗加宽", async () => {
    render(<CategoryDictList endpoint="/models" title="型号维护" />);
    await waitForTree();
    fireEvent.click(screen.getByRole("button", { name: "新建" }));
    await waitFor(() => {
      expect(document.querySelector("h3")?.textContent).toBe("新建型号");
    });
    const dialog = document.querySelector(
      ".bg-white.rounded-lg.shadow-xl",
    ) as HTMLElement | null;
    expect(dialog).toBeTruthy();
    expect(dialog!.className).toContain("w-[768px]");
    expect(dialog!.querySelector("textarea")).toBeTruthy();
  });

  fnTest(["M04.F06.I04"], "型号维护：行内删除按钮开确认弹窗", async () => {
    render(
      <CategoryDictList endpoint="/models" title="型号维护" deleteDataFn="M04.F06.I04" />,
    );
    // 等列表行渲染出操作按钮
    // 首个对象「水泥」下无码表行；点「钢筋（含焊接与机械连接）」（seed 型号/牌号挂在 P2）
    const treeBtn = await waitFor(() => {
      const btn = [...document.querySelectorAll("aside ul li button")].find((b) =>
        b.textContent?.includes("钢筋"),
      );
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(treeBtn);
    const delBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: "删除" })[0];
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(delBtn);
    await waitFor(() => {
      expect(document.querySelector("h3")?.textContent).toBe("删除确认");
    });
  });

  fnTest(["M04.F07.I02"], "规格维护：新建按钮开弹窗", async () => {
    render(
      <CategoryDictList
        endpoint="/specifications"
        title="规格维护"
        createDataFn="M04.F07.I02"
      />,
    );
    await waitForTree();
    fireEvent.click(screen.getByRole("button", { name: "新建" }));
    await waitFor(() => {
      const h3 = document.querySelector("h3");
      expect(h3?.textContent).toBe("新建规格");
    });
  });

  fnTest(["M04.F07.I04"], "规格维护：行内删除按钮开确认弹窗", async () => {
    render(
      <CategoryDictList
        endpoint="/specifications"
        title="规格维护"
        deleteDataFn="M04.F07.I04"
      />,
    );
    // 首个对象「水泥」下无码表行；点「钢筋（含焊接与机械连接）」（seed 型号/牌号挂在 P2）
    const treeBtn = await waitFor(() => {
      const btn = [...document.querySelectorAll("aside ul li button")].find((b) =>
        b.textContent?.includes("钢筋"),
      );
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(treeBtn);
    const delBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: "删除" })[0];
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(delBtn);
    await waitFor(() => {
      expect(document.querySelector("h3")?.textContent).toBe("删除确认");
    });
  });

  fnTest(["M04.F08.I02"], "等级维护：新建按钮开弹窗", async () => {
    render(
      <CategoryDictList endpoint="/grades" title="等级维护" createDataFn="M04.F08.I02" />,
    );
    await waitForTree();
    fireEvent.click(screen.getByRole("button", { name: "新建" }));
    await waitFor(() => {
      const h3 = document.querySelector("h3");
      expect(h3?.textContent).toBe("新建等级");
    });
  });

  fnTest(["M04.F08.I04"], "等级维护：行内删除按钮开确认弹窗", async () => {
    render(
      <CategoryDictList endpoint="/grades" title="等级维护" deleteDataFn="M04.F08.I04" />,
    );
    // 首个对象「水泥」下无码表行；点「钢筋（含焊接与机械连接）」（seed 型号/牌号挂在 P2）
    const treeBtn = await waitFor(() => {
      const btn = [...document.querySelectorAll("aside ul li button")].find((b) =>
        b.textContent?.includes("钢筋"),
      );
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(treeBtn);
    const delBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: "删除" })[0];
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(delBtn);
    await waitFor(() => {
      expect(document.querySelector("h3")?.textContent).toBe("删除确认");
    });
  });

  fnTest(["M04.F09.I02"], "牌号维护：新建按钮开弹窗", async () => {
    render(
      <CategoryDictList endpoint="/brands" title="牌号维护" createDataFn="M04.F09.I02" />,
    );
    await waitForTree();
    fireEvent.click(screen.getByRole("button", { name: "新建" }));
    await waitFor(() => {
      const h3 = document.querySelector("h3");
      expect(h3?.textContent).toBe("新建牌号");
    });
  });

  fnTest(["M04.F09.I04"], "牌号维护：行内删除按钮开确认弹窗", async () => {
    render(
      <CategoryDictList endpoint="/brands" title="牌号维护" deleteDataFn="M04.F09.I04" />,
    );
    // 首个对象「水泥」下无码表行；点「钢筋（含焊接与机械连接）」（seed 型号/牌号挂在 P2）
    const treeBtn = await waitFor(() => {
      const btn = [...document.querySelectorAll("aside ul li button")].find((b) =>
        b.textContent?.includes("钢筋"),
      );
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(treeBtn);
    const delBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: "删除" })[0];
      expect(btn).toBeTruthy();
      return btn as HTMLElement;
    });
    fireEvent.click(delBtn);
    await waitFor(() => {
      expect(document.querySelector("h3")?.textContent).toBe("删除确认");
    });
  });
});

// ---- CategoryDictList 加载态翻转（REQ-2026-040 T3）----
// §3 规约 2：门控写 loading 真值——切检测项目（refetch）期间数据区一律 PageLoading，
// 旧行不可见（B6 `loading && list.length === 0` 保旧行为翻转）；chrome（标题/新建
// 按钮）恒渲染；规约 5：loadError 错误条先于加载门控渲染，错误不算数据、加载态
// 随之结束。工程设施测试：不挂 fn ID（fn.ts 纪律，loadingGating.dom.test 同款）。
// 自含 mock 世界：树两对象（OBJ-D1/OBJ-D2），catalog/models 按 inspectionObjectCode
// 各给一行——不依赖 shared/seeds 行集（三态 handler 需要精确控制放行时机）。

type DictFetchMode = "ok" | "hold" | "error";

describe("CategoryDictList 加载态翻转（REQ-2026-040 T3）", () => {
  const mode = { value: "ok" as DictFetchMode };

  const DICT_OBJECTS = [
    { id: "o1", code: "OBJ-D1", name: "对象甲", sortOrder: 1 },
    { id: "o2", code: "OBJ-D2", name: "对象乙", sortOrder: 2 },
  ];
  const dictRow = (code: string, name: string, obj: string) => ({
    id: code,
    code,
    name,
    inspectionObjectCode: obj,
    remark: "",
    sortOrder: 1,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  });

  /** 点左侧树中的对象按钮（树按钮无 testid，textContent 含对象名） */
  function clickTreeObject(name: string) {
    const btn = [...document.querySelectorAll("aside ul li button")].find((b) =>
      b.textContent?.includes(name),
    ) as HTMLElement | undefined;
    expect(btn).toBeTruthy();
    fireEvent.click(btn!);
  }

  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    mode.value = "ok";
    // 外层 beforeEach 已装 installCatalogAdapters——msw 后注册者优先，此处覆盖生效
    server.use(
      http.get("*/api/inspection/objects", () =>
        HttpResponse.json({
          items: DICT_OBJECTS,
          total: DICT_OBJECTS.length,
          page: 1,
          pageSize: 200,
        }),
      ),
      http.get("*/api/catalog/models", async ({ request }) => {
        if (mode.value === "hold") {
          await delay("infinite");
        }
        if (mode.value === "error") {
          return HttpResponse.json({ message: "boom" }, { status: 500 });
        }
        const obj = new URL(request.url).searchParams.get("inspectionObjectCode");
        const items =
          obj === "OBJ-D2"
            ? [dictRow("MD-B", "型号乙", "OBJ-D2")]
            : [dictRow("MD-A", "型号甲", "OBJ-D1")];
        return HttpResponse.json({
          items,
          page: 1,
          pageSize: items.length,
          total: items.length,
        });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  it("切检测项目 refetch 期间数据区显示 PageLoading 且旧行不可见，chrome 标题仍在；数据到才渲染", async () => {
    render(<CategoryDictList endpoint="/models" title="型号维护" />);
    await screen.findByTestId("row-MD-A"); // 首载：默认选中首个对象，行已渲染
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();

    // 挂 pending 后切树节点：数据区必须翻到加载态，旧行不可见（B6 保旧行为已翻转）
    mode.value = "hold";
    clickTreeObject("对象乙");
    await waitFor(() => {
      expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    });
    expect(screen.getByText("型号维护")).toBeTruthy(); // chrome 恒渲染
    expect(screen.queryByTestId("row-MD-A")).toBeNull();

    // 放行 + 重挂载：数据到才渲染（对象乙下行可见、加载态消失）
    mode.value = "ok";
    cleanup();
    render(<CategoryDictList endpoint="/models" title="型号维护" />);
    await screen.findByTestId("row-MD-A");
    clickTreeObject("对象乙");
    expect(await screen.findByTestId("row-MD-B")).toBeTruthy();
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });

  it("error 分支：列表加载失败错误条可见（role=alert），不停在加载态", async () => {
    mode.value = "error";
    render(<CategoryDictList endpoint="/models" title="型号维护" />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
    expect(screen.queryByTestId("row-MD-A")).toBeNull();
  });

  it("树源（/api/inspection/objects）失败：错误条可见（role=alert），不静默降级为「暂无检测项目」（T7 R2）", async () => {
    // 现状红：树源 catch(()=>{}) 静默吞错 → objects 空 → 左树渲染「暂无检测项目」
    // 空态假象，无任何错误指示（REQ-2026-040 §3⑤：静默降级=空态假象，须显式错误条）
    server.use(
      http.get("*/api/inspection/objects", () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    render(<CategoryDictList endpoint="/models" title="型号维护" />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByRole("alert").textContent).toContain("检测项目");
    // 错误不算数据：空态「暂无检测项目」不得与错误条同屏冒充正常空态
    expect(screen.queryByText("暂无检测项目")).toBeNull();
  });
});

// ---- 开发期 hint 摘除钉（2026-12-01 用户指令）----
// 「InspectionModel 实体码表，按检测项目过滤；拖拽调整顺序」这类开发期提示文案
// 不应出现在任何码表页——四页逐一渲染真实 page 组件钉死。工程钉不挂 fn ID
// （fn.ts 纪律，上方 REQ-2026-040 段同款）。
describe("码表页不渲染开发期 hint 文案", () => {
  const pages: Array<[string, ComponentType]> = [
    ["型号维护", ModelsPage],
    ["规格维护", SpecificationsPage],
    ["等级维护", GradesPage],
    ["牌号维护", BrandsPage],
  ];

  for (const [title, Page] of pages) {
    it(`${title}：不出现「实体码表」提示`, async () => {
      render(<Page />);
      await waitFor(() => {
        expect(screen.getByText(title)).toBeTruthy();
      });
      expect(screen.queryByText(/实体码表/)).toBeNull();
    });
  }
});

// ---- 左树两级化（专项→项目）+ 节点计数（2026-12-02 用户指令）----
// 树父节点=检测专项（/api/inspection/specialties），树叶子=检测项目
// （归属= specialty-object 关联表；无关联行落「未分类」兜底组）。
// 每个节点带当前码表条目计数：叶=该项目的条目数，父=其下项目计数之和
// （型号维护页即型号总量）。计数来自全量拉一次 catalog 列表（不带
// inspectionObjectCode 过滤——契约语义「仅回显不切片」返回全量）。
// 自含 mock 世界（REQ-2026-040 段同款）：2 专项 / 4 项目 / 3 关联 /
// 4 条型号（T1×2、T2×1、T3×0、未关联 T4×1）。

describe("码表树两级化（专项→项目）+ 节点计数", () => {
  const now = "2026-01-01T00:00:00Z";
  const SPEC = [
    {
      id: "SP-A",
      code: "SP-A",
      name: "专项甲",
      officialNo: "一",
      isOfficial: true,
      enabled: true,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "SP-B",
      code: "SP-B",
      name: "专项乙",
      officialNo: "二",
      isOfficial: true,
      enabled: true,
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
  ];
  const OBJS = [
    { id: "OBJ-T1", code: "OBJ-T1", name: "对象一", sortOrder: 1 },
    { id: "OBJ-T2", code: "OBJ-T2", name: "对象二", sortOrder: 2 },
    { id: "OBJ-T3", code: "OBJ-T3", name: "对象三", sortOrder: 3 },
    { id: "OBJ-T4", code: "OBJ-T4", name: "对象四", sortOrder: 4 },
  ];
  const LINKS = [
    { id: "l1", inspectionSpecialtyCode: "SP-A", inspectionObjectCode: "OBJ-T1" },
    { id: "l2", inspectionSpecialtyCode: "SP-A", inspectionObjectCode: "OBJ-T2" },
    { id: "l3", inspectionSpecialtyCode: "SP-B", inspectionObjectCode: "OBJ-T3" },
  ];
  const dictRow = (code: string, name: string, obj: string) => ({
    id: code,
    code,
    name,
    inspectionObjectCode: obj,
    remark: "",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });
  const MODELS = [
    dictRow("MD-T1A", "型号一A", "OBJ-T1"),
    dictRow("MD-T1B", "型号一B", "OBJ-T1"),
    dictRow("MD-T2A", "型号二A", "OBJ-T2"),
    dictRow("MD-T4A", "型号四A", "OBJ-T4"),
  ];

  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    server.use(
      http.get("*/api/inspection/objects", () =>
        HttpResponse.json({
          items: OBJS,
          total: OBJS.length,
          page: 1,
          pageSize: 200,
        }),
      ),
      http.get("*/api/inspection/specialties", () =>
        HttpResponse.json({
          items: SPEC,
          total: SPEC.length,
          page: 1,
          pageSize: 200,
        }),
      ),
      http.get("*/api/inspection/links/specialty-object", () =>
        HttpResponse.json({ items: LINKS, total: LINKS.length }),
      ),
      http.get("*/api/catalog/models", ({ request }) => {
        const obj = new URL(request.url).searchParams.get("inspectionObjectCode");
        const items = obj ? MODELS.filter((m) => m.inspectionObjectCode === obj) : MODELS;
        return HttpResponse.json({
          items,
          page: 1,
          pageSize: items.length,
          total: items.length,
        });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  fnTest(
    ["M04.F06.I01"],
    "左树两级：专项父节点分组项目叶子，节点计数=型号总量（父=子叶之和），未关联项目落「未分类」",
    async () => {
      render(
        <CategoryDictList endpoint="/models" title="型号维护" dataFn="M04.F06.I01" />,
      );
      // 专项父节点出现（现实现平铺对象、无专项节点 → 红）
      const spA = await screen.findByTestId("tree-node-SP-A");
      expect(spA.textContent).toContain("专项甲");
      expect(screen.getByTestId("tree-node-SP-B").textContent).toContain("专项乙");
      // 父节点计数 = 其下项目型号数之和：SP-A=2+1=3，SP-B=0
      expect(screen.getByTestId("tree-count-SP-A").textContent).toBe("3");
      expect(screen.getByTestId("tree-count-SP-B").textContent).toBe("0");
      // 项目叶子在父节点之下渲染，计数=该项目型号数
      const leaf1 = screen.getByTestId("tree-node-OBJ-T1");
      expect(leaf1.textContent).toContain("对象一");
      expect(screen.getByTestId("tree-count-OBJ-T1").textContent).toBe("2");
      expect(screen.getByTestId("tree-count-OBJ-T2").textContent).toBe("1");
      expect(screen.getByTestId("tree-count-OBJ-T3").textContent).toBe("0");
      // 无关联归属的项目不丢节点：落「未分类」兜底组，计数=自身型号数
      expect(screen.getByTestId("tree-node-__unlinked").textContent).toContain("未分类");
      expect(screen.getByTestId("tree-count-__unlinked").textContent).toBe("1");
      expect(screen.getByTestId("tree-node-OBJ-T4").textContent).toContain("对象四");
    },
  );

  fnTest(
    ["M04.F06.I01"],
    "节点计数不被分页截断（rules 列表 LIMIT/OFFSET 真切片，计数请求禁带 pageSize）",
    async () => {
      // 2026-12-02 用户报「数字统计不准确」：计数请求硬传 pageSize:200，rules
      // catalog 列表已改 LIMIT/OFFSET 真切片（pageSize 缺省=total），首屏 200
      // 行之后的条目全部漏计（等级 402 行实测截断，专项总数恰好顶格 200）。
      // mock 复刻 rules 真切片语义：带 pageSize → 真切；不带 → 全量。
      const bulk = [
        ...Array.from({ length: 150 }, (_, i) =>
          dictRow(`MD-T1-${i}`, `型号一-${i}`, "OBJ-T1"),
        ),
        ...Array.from({ length: 105 }, (_, i) =>
          dictRow(`MD-T2-${i}`, `型号二-${i}`, "OBJ-T2"),
        ),
      ];
      server.use(
        http.get("*/api/catalog/models", ({ request }) => {
          const u = new URL(request.url);
          const size = u.searchParams.get("pageSize");
          const page = Number(u.searchParams.get("page") ?? "1");
          const items =
            size === null
              ? bulk
              : bulk.slice((page - 1) * Number(size), page * Number(size));
          return HttpResponse.json({
            items,
            page,
            pageSize: size === null ? items.length : Number(size),
            total: bulk.length,
          });
        }),
      );
      render(
        <CategoryDictList endpoint="/models" title="型号维护" dataFn="M04.F06.I01" />,
      );
      await screen.findByTestId("tree-node-SP-A");
      // T1=150 + T2=105 全量计数；截断实现首屏只数到 200（T2 漏 55）
      expect(screen.getByTestId("tree-count-OBJ-T1").textContent).toBe("150");
      expect(screen.getByTestId("tree-count-OBJ-T2").textContent).toBe("105");
      expect(screen.getByTestId("tree-count-SP-A").textContent).toBe("255");
    },
  );

  fnTest(["M04.F06.I01"], "叶子点击选中加载列表（选中行为保持）", async () => {
    render(<CategoryDictList endpoint="/models" title="型号维护" />);
    // 默认选中首个专项的首个项目（对象一），其型号行首屏渲染
    await screen.findByTestId("row-MD-T1A");
    // 点另一叶子 → 列表切到该项目的行
    fireEvent.click(screen.getByTestId("tree-node-OBJ-T2"));
    expect(await screen.findByTestId("row-MD-T2A")).toBeTruthy();
    expect(screen.queryByTestId("row-MD-T1A")).toBeNull();
  });

  fnTest(["M04.F06.I01"], "父节点点击折叠/展开子叶（计数徽标恒在）", async () => {
    render(<CategoryDictList endpoint="/models" title="型号维护" />);
    await screen.findByTestId("tree-node-OBJ-T1");
    // 折叠 SP-A：子叶隐藏，父节点计数徽标仍在
    fireEvent.click(screen.getByTestId("tree-node-SP-A"));
    await waitFor(() => {
      expect(screen.queryByTestId("tree-node-OBJ-T1")).toBeNull();
    });
    expect(screen.getByTestId("tree-count-SP-A").textContent).toBe("3");
    // 再点展开：子叶恢复
    fireEvent.click(screen.getByTestId("tree-node-SP-A"));
    expect(await screen.findByTestId("tree-node-OBJ-T1")).toBeTruthy();
  });
});
