// REF tests/features/inspection-capability/TwoLevelObjectStandardTree.test.tsx 移植。
// 差异：
// - MemoryRouter 去除（组件不走路由，直接 render）；
// - server/setup 引用改本仓路径（../../setup.dom）；fnTest 路径同；
// - mock URL 改写：组件经 API_ROUTES 映射后实际请求 /api/* 路由--
//   /inspection-objects -> '*/api/inspection/objects'，/inspection-standards ->
//   '*/api/inspection/standards'，/inspection-calculation-methods -> '*/api/calculation-methods'，
//   /inspection-technical-requirements -> '*/api/technical-requirements'；
// - beforeEach 加范本模式（resetFixtures + installShapeAdapters）--测试内 server.use
//   覆盖发生在其后，LIFO 优先级保证 mock 生效。
import { describe, expect, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import {
  TwoLevelObjectStandardTree,
  type TreeListItem,
} from "@/features/inspection-capability/TwoLevelObjectStandardTree";
import { fnTest } from "../../fn";
import { calculationMethodsListCalculationMethods } from "@/api/endpoints/calculation-methods/calculation-methods";
import { technicalRequirementsListTechnicalRequirements } from "@/api/endpoints/technical-requirements/technical-requirements";

interface DemoItem extends TreeListItem {
  id: string;
  algorithmType: string;
  specimenCount: number;
}

// 组件 Props 已从 listEndpoint/listFilterParam 收敛为 listFn（TSOT Phase C2）：
// 测试侧 orval 生成函数直连 msw 拦截的 /api/* 路由，query 参数语义不变。
// calc 契约参数集无 testingStandardCode（spec gap），交叉类型透传同 src 用法。
const listCalc = (std: string | null) =>
  calculationMethodsListCalculationMethods({
    testingStandardCode: std ?? undefined,
  } as never).then((rows) => (rows ?? []) as unknown as DemoItem[]);

const listTechReqs = (std: string | null) =>
  technicalRequirementsListTechnicalRequirements({
    judgmentStandardCode: std ?? undefined,
  } as never).then((rows) => (rows ?? []) as unknown as DemoItem[]);

const OBJECTS = [
  { id: "o1", code: "steel", name: "钢材", sortOrder: 1 },
  { id: "o2", code: "concrete", name: "混凝土", sortOrder: 2 },
] as never[];

const STANDARDS_BY_OBJECT: Record<string, never[]> = {
  steel: [
    { id: "s1", code: "GB/T 228.1-2021", name: "GB/T 228.1-2021", sortOrder: 1 },
    { id: "s2", code: "GB/T 232-2010", name: "GB/T 232-2010", sortOrder: 2 },
  ] as never[],
  concrete: [
    { id: "s3", code: "GB/T 50081-2019", name: "GB/T 50081-2019", sortOrder: 1 } as never,
  ],
};

beforeEach(() => {
  resetFixtures();
  installShapeAdapters(server);
  server.use(
    http.get("*/api/inspection/objects", () =>
      HttpResponse.json({
        items: OBJECTS,
        total: OBJECTS.length,
        page: 1,
        pageSize: 500,
      }),
    ),
  );
});

describe("TwoLevelObjectStandardTree 2 级树 + 拖拽列表", () => {
  fnTest(["M06.F05.I01"], "左树渲染检测项目", async () => {
    server.use(
      http.get("*/api/inspection/standards", () => HttpResponse.json({ items: [] })),
    );
    server.use(
      http.get("*/api/calculation-methods", () => HttpResponse.json({ items: [] })),
    );
    render(
      <TwoLevelObjectStandardTree<DemoItem>
        title="计算方法"
        listFn={listCalc}
        getItemId={(it) => it.id}
        columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
        onCreate={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    await waitFor(() => expect(screen.getByTestId("object-steel")).toBeInTheDocument());
    expect(screen.getByTestId("object-concrete")).toBeInTheDocument();
  });

  fnTest(["M06.F05.I01"], "展开检测项目 -> 显示子级检测标准", async () => {
    server.use(
      http.get("*/api/inspection/standards", ({ request }) => {
        const url = new URL(request.url);
        const obj = url.searchParams.get("inspectionObjectCode");
        const items = (STANDARDS_BY_OBJECT[obj ?? ""] ?? []) as never[];
        return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 500 });
      }),
    );
    server.use(
      http.get("*/api/calculation-methods", () => HttpResponse.json({ items: [] })),
    );
    render(
      <TwoLevelObjectStandardTree<DemoItem>
        title="计算方法"
        listFn={listCalc}
        getItemId={(it) => it.id}
        columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
        onCreate={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    await screen.findByTestId("object-steel");
    fireEvent.click(screen.getByTestId("object-steel"));
    await waitFor(() =>
      expect(screen.getByTestId("standard-GB/T 228.1-2021")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("standard-GB/T 232-2010")).toBeInTheDocument();
  });

  fnTest(
    ["M06.F05.I01"],
    "选中检测标准 -> 右侧展示列表 + sortOrder + 拖拽把手",
    async () => {
      server.use(
        http.get("*/api/inspection/standards", () =>
          HttpResponse.json({ items: STANDARDS_BY_OBJECT.steel }),
        ),
      );
      server.use(
        http.get("*/api/calculation-methods", () =>
          HttpResponse.json({
            items: [
              {
                id: "r1",
                algorithmType: "simple_avg",
                specimenCount: 3,
                sortOrder: 10,
                createdAt: "",
                updatedAt: "",
              },
              {
                id: "r2",
                algorithmType: "manual",
                specimenCount: 1,
                sortOrder: 20,
                createdAt: "",
                updatedAt: "",
              },
            ],
          }),
        ),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="计算方法"
          listFn={listCalc}
          getItemId={(it) => it.id}
          columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-steel");
      fireEvent.click(screen.getByTestId("object-steel"));
      await screen.findByTestId("standard-GB/T 228.1-2021");
      fireEvent.click(screen.getByTestId("standard-GB/T 228.1-2021"));
      await screen.findByTestId("row-r1");
      expect(screen.getByTestId("sort-r1")).toHaveTextContent("10");
      expect(screen.getByTestId("sort-r2")).toHaveTextContent("20");
      expect(screen.getByTestId("drag-handle-r1")).toBeInTheDocument();
      expect(screen.getByTestId("drag-handle-r2")).toBeInTheDocument();
    },
  );

  fnTest(
    ["M06.F06.I01"],
    "技术要求也复用：filterParam=judgmentStandardCode",
    async () => {
      server.use(
        http.get("*/api/inspection/standards", () =>
          HttpResponse.json({ items: STANDARDS_BY_OBJECT.steel }),
        ),
      );
      let lastFilter: string | null = null;
      server.use(
        http.get("*/api/technical-requirements", ({ request }) => {
          const url = new URL(request.url);
          lastFilter = url.searchParams.get("judgmentStandardCode");
          return HttpResponse.json({ items: [] });
        }),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="技术要求"
          listFn={listTechReqs}
          getItemId={(it) => it.id}
          columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-steel");
      fireEvent.click(screen.getByTestId("object-steel"));
      await screen.findByTestId("standard-GB/T 228.1-2021");
      fireEvent.click(screen.getByTestId("standard-GB/T 228.1-2021"));
      await waitFor(() => expect(lastFilter).toBe("GB/T 228.1-2021"));
    },
  );

  fnTest(
    ["M06.F06.I01"],
    "传 sortBy 时 # 列显示展示行号 1..n（非后端 sortOrder——2026-11-15 用户裁定：字段排序后 sortOrder 乱跳看着像没排序）",
    async () => {
      server.use(
        http.get("*/api/inspection/standards", () =>
          HttpResponse.json({ items: STANDARDS_BY_OBJECT.steel }),
        ),
      );
      // 故意让 API 序 ≠ sortBy 序：sortOrder 大的行反而按排序键排前
      server.use(
        http.get("*/api/technical-requirements", () =>
          HttpResponse.json({
            items: [
              {
                id: "r1",
                algorithmType: "b_later",
                specimenCount: 1,
                sortOrder: 200,
                createdAt: "",
                updatedAt: "",
              },
              {
                id: "r2",
                algorithmType: "a_first",
                specimenCount: 1,
                sortOrder: 100,
                createdAt: "",
                updatedAt: "",
              },
            ],
          }),
        ),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="技术要求"
          listFn={listTechReqs}
          getItemId={(it) => it.id}
          sortBy={["algorithmType"]}
          columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-steel");
      fireEvent.click(screen.getByTestId("object-steel"));
      await screen.findByTestId("standard-GB/T 228.1-2021");
      fireEvent.click(screen.getByTestId("standard-GB/T 228.1-2021"));
      await screen.findByTestId("row-r2");
      // 展示序：r2（a_first）在前 → # 列=1；r1（b_later）在后 → # 列=2
      // （锚定正则全等——toHaveTextContent 裸串是子串匹配，"100" 会假绿含 "1"）
      expect(screen.getByTestId("sort-r2")).toHaveTextContent(/^1$/);
      expect(screen.getByTestId("sort-r1")).toHaveTextContent(/^2$/);
      // sortBy 非默认 → 拖拽禁用，无把手
      expect(screen.queryByTestId("drag-handle-r1")).not.toBeInTheDocument();
    },
  );

  fnTest(
    ["M06.F05.I01"],
    "计算方法：点击标准 -> 用 testingStandardCode 过滤 GET",
    async () => {
      server.use(
        http.get("*/api/inspection/standards", () =>
          HttpResponse.json({ items: STANDARDS_BY_OBJECT.steel }),
        ),
      );
      let lastFilter: string | null = null;
      let lastStandardInResponse: string | null = null;
      server.use(
        http.get("*/api/calculation-methods", ({ request }) => {
          const url = new URL(request.url);
          lastFilter = url.searchParams.get("testingStandardCode");
          // mock 返回：testingStandardCode 匹配的才返回（模拟真实后端过滤）
          const allItems = [
            {
              id: "r1",
              algorithmType: "simple_avg",
              specimenCount: 3,
              testingStandardCode: "GB/T 228.1-2021",
              sortOrder: 10,
              createdAt: "",
              updatedAt: "",
            },
            {
              id: "r2",
              algorithmType: "manual",
              specimenCount: 1,
              testingStandardCode: "GB/T 232-2010",
              sortOrder: 20,
              createdAt: "",
              updatedAt: "",
            },
          ];
          const items = lastFilter
            ? allItems.filter((r) => r.testingStandardCode === lastFilter)
            : [];
          lastStandardInResponse = items[0]?.testingStandardCode ?? null;
          return HttpResponse.json({ items });
        }),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem & { testingStandardCode?: string }>
          title="计算方法"
          listFn={listCalc}
          getItemId={(it) => it.id}
          columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-steel");
      fireEvent.click(screen.getByTestId("object-steel"));
      await screen.findByTestId("standard-GB/T 228.1-2021");

      // 1) 初次点击标准 -> GET ?testingStandardCode=GB/T 228.1-2021
      fireEvent.click(screen.getByTestId("standard-GB/T 228.1-2021"));
      await waitFor(() => expect(lastFilter).toBe("GB/T 228.1-2021"));
      await screen.findByTestId("row-r1");
      expect(lastStandardInResponse).toBe("GB/T 228.1-2021");

      // 2) 切换到另一个标准 -> GET 重新拉
      fireEvent.click(screen.getByTestId("standard-GB/T 232-2010"));
      await waitFor(() => expect(lastFilter).toBe("GB/T 232-2010"));
      await waitFor(() => expect(lastStandardInResponse).toBe("GB/T 232-2010"));
      await screen.findByTestId("row-r2");
      expect(screen.queryByTestId("row-r1")).not.toBeInTheDocument();
    },
  );

  fnTest(
    ["M06.F06.I01"],
    "标准树按检测项目关联过滤（objects.standardCodes 聚合列，非关联标准不显示）",
    async () => {
      // 后端 standards 反查是「链上挂链即保留」的 wrapDict 怪癖（查询值不参与过滤），
      // 返回的是全量有挂链标准——树侧必须按 objects.standardCodes 聚合列（junction 真源）
      // 再过滤，否则水泥下会混入钢筋标准（2026-11-11 用户实证）。
      const OBJECTS_WITH_REL = [
        {
          id: "o1",
          code: "steel",
          name: "钢材",
          sortOrder: 1,
          standardCodes: "GB/T 228.1-2021，GB/T 232-2010",
        },
        {
          id: "o2",
          code: "concrete",
          name: "混凝土",
          sortOrder: 2,
          standardCodes: "GB/T 50081-2019",
        },
      ] as never[];
      server.use(
        http.get("*/api/inspection/objects", () =>
          HttpResponse.json({
            items: OBJECTS_WITH_REL,
            total: 2,
            page: 1,
            pageSize: 500,
          }),
        ),
      );
      // 怪癖模拟：不管 inspectionObjectCode 是啥，一律返回全部有挂链标准
      const ALL_STDS = [
        ...(STANDARDS_BY_OBJECT.steel as never[]),
        ...(STANDARDS_BY_OBJECT.concrete as never[]),
      ];
      server.use(
        http.get("*/api/inspection/standards", () =>
          HttpResponse.json({
            items: ALL_STDS,
            total: ALL_STDS.length,
            page: 1,
            pageSize: 500,
          }),
        ),
      );
      server.use(
        http.get("*/api/calculation-methods", () => HttpResponse.json({ items: [] })),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="技术要求"
          listFn={listCalc}
          getItemId={(it) => it.id}
          columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-steel");
      fireEvent.click(screen.getByTestId("object-steel"));
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB/T 228.1-2021")).toBeInTheDocument(),
      );
      // 钢材下只显示关联的两条，混凝土的 GB/T 50081 不出现
      expect(screen.getByTestId("standard-GB/T 232-2010")).toBeInTheDocument();
      expect(screen.queryByTestId("standard-GB/T 50081-2019")).not.toBeInTheDocument();
      // 切开混凝土后折叠钢材：steel 区收起，只剩混凝土自己的 GB/T 50081
      fireEvent.click(screen.getByTestId("object-concrete"));
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB/T 50081-2019")).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByTestId("object-steel"));
      await waitFor(() =>
        expect(screen.queryByTestId("standard-GB/T 228.1-2021")).not.toBeInTheDocument(),
      );
      expect(screen.queryByTestId("standard-GB/T 232-2010")).not.toBeInTheDocument();
      expect(screen.getByTestId("standard-GB/T 50081-2019")).toBeInTheDocument();
    },
  );

  fnTest(["M06.F06.I01"], "标准节点渲染技术要求计数徽标（standardCounts）", async () => {
    server.use(
      http.get("*/api/inspection/standards", () =>
        HttpResponse.json({ items: STANDARDS_BY_OBJECT.steel }),
      ),
    );
    server.use(
      http.get("*/api/calculation-methods", () => HttpResponse.json({ items: [] })),
    );
    render(
      <TwoLevelObjectStandardTree<DemoItem>
        title="技术要求"
        listFn={listCalc}
        getItemId={(it) => it.id}
        columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
        standardCounts={{ "steel|GB/T 228.1-2021": 4 }}
        onCreate={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    await screen.findByTestId("object-steel");
    fireEvent.click(screen.getByTestId("object-steel"));
    const badge = await screen.findByTestId("std-count-GB/T 228.1-2021");
    expect(badge).toHaveTextContent("4");
    // 无计数的标准不渲染徽标
    expect(screen.queryByTestId("std-count-GB/T 232-2010")).not.toBeInTheDocument();
  });

  fnTest(
    ["M06.F06.I01"],
    "选中标准时 listFn 收到 objectCode（右侧按项目+标准双键过滤）",
    async () => {
      server.use(
        http.get("*/api/inspection/standards", () =>
          HttpResponse.json({ items: STANDARDS_BY_OBJECT.steel }),
        ),
      );
      let lastObjArg: string | undefined;
      server.use(
        http.get("*/api/calculation-methods", () => HttpResponse.json({ items: [] })),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="技术要求"
          listFn={(_std, obj) => {
            lastObjArg = obj;
            return Promise.resolve([]);
          }}
          getItemId={(it) => it.id}
          columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-steel");
      fireEvent.click(screen.getByTestId("object-steel"));
      await screen.findByTestId("standard-GB/T 228.1-2021");
      fireEvent.click(screen.getByTestId("standard-GB/T 228.1-2021"));
      await waitFor(() => expect(lastObjArg).toBe("steel"));
    },
  );

  fnTest(["M06.F05.I01"], "未选标准时右侧显示空态", async () => {
    server.use(
      http.get("*/api/inspection/standards", () => HttpResponse.json({ items: [] })),
    );
    server.use(
      http.get("*/api/calculation-methods", () => HttpResponse.json({ items: [] })),
    );
    render(
      <TwoLevelObjectStandardTree<DemoItem>
        title="计算方法"
        listFn={listCalc}
        getItemId={(it) => it.id}
        columns={[{ key: "algorithmType", label: "类型", width: "w-24" }]}
        onCreate={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    await screen.findByTestId("object-steel");
    await waitFor(() =>
      expect(screen.getByText("请先选择左侧检测项目下的检测标准")).toBeInTheDocument(),
    );
  });
});
