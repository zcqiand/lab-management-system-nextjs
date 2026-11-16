// REF tests/features/inspection-capability/TwoLevelObjectStandardTree.dom.test.tsx 同构。
// REQ-2026-039：技术要求页判定挂链过滤——树组件新增可选 standardRoleFilter prop。
// 关键事实：T1 洗链后 DB 面 TESTING 链仍在（GB/T 1346-2024 等方法标准仍有 TESTING
// 挂链）——所以必须真过滤，不能靠数据缺失；role 过滤是 objects.standardCodes 聚合列
// 过滤的交集收窄；links role 端点 GET /api/inspection/links/object-standard?role= 已在契约内。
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
import { technicalRequirementsListTechnicalRequirements } from "@/api/endpoints/technical-requirements/technical-requirements";

interface DemoItem extends TreeListItem {
  id: string;
}

const listTechReqs = (std: string | null) =>
  technicalRequirementsListTechnicalRequirements({
    judgmentStandardCode: std ?? undefined,
  } as never).then((rows) => (rows ?? []) as unknown as DemoItem[]);

// 检测项目：聚合列同时含 JUDGMENT 标准（GB 175-2023，水泥）与 TESTING-only
// 方法标准（GB/T 1346-2024，T1 洗链后仍有 TESTING 挂链的 17 条之一）。
const OBJECTS_WITH_REL = [
  {
    id: "o1",
    code: "cement",
    name: "水泥",
    sortOrder: 1,
    standardCodes: "GB 175-2023，GB/T 1346-2024",
  },
] as never[];

const STANDARDS = [
  { id: "s1", code: "GB 175-2023", name: "通用硅酸盐水泥", sortOrder: 1 },
  { id: "s2", code: "GB/T 1346-2024", name: "水泥标准稠度用水量试验方法", sortOrder: 2 },
] as never[];

// 挂链面（模拟 DB junction 真源）：GB 175-2023 有 JUDGMENT 链；GB/T 1346-2024
// 只有 TESTING 链（洗链后假 JUDGMENT 链已删）。
const LINKS = [
  {
    inspectionObjectCode: "cement",
    inspectionStandardCode: "GB 175-2023",
    role: "JUDGMENT",
  },
  {
    inspectionObjectCode: "cement",
    inspectionStandardCode: "GB/T 1346-2024",
    role: "TESTING",
  },
];

beforeEach(() => {
  resetFixtures();
  installShapeAdapters(server);
  server.use(
    http.get("*/api/inspection/objects", () =>
      HttpResponse.json({
        items: OBJECTS_WITH_REL,
        total: 1,
        page: 1,
        pageSize: 500,
      }),
    ),
  );
  server.use(
    http.get("*/api/inspection/standards", () =>
      HttpResponse.json({ items: STANDARDS, total: 2, page: 1, pageSize: 500 }),
    ),
  );
  server.use(
    http.get("*/api/technical-requirements", () => HttpResponse.json({ items: [] })),
  );
});

describe("TwoLevelObjectStandardTree standardRoleFilter（REQ-2026-039）", () => {
  fnTest(
    ["M06.F06.I01"],
    "standardRoleFilter=JUDGMENT：TESTING-only 标准（GB/T 1346-2024）不进树，JUDGMENT 标准进树且计数徽标不错位",
    async () => {
      // 对象包装：直接 let + 闭包赋值会被 TS 控制流收窄成 null/never
      const captured: { q: URLSearchParams | null } = { q: null };
      server.use(
        http.get("*/api/inspection/links/object-standard", ({ request }) => {
          captured.q = new URL(request.url).searchParams;
          const role = captured.q.get("role");
          const obj = captured.q.get("inspectionObjectCode");
          const items = LINKS.filter(
            (l) =>
              (role === null || l.role === role) &&
              (obj === null || l.inspectionObjectCode === obj),
          );
          return HttpResponse.json({
            items,
            total: items.length,
            page: 1,
            pageSize: 500,
          });
        }),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="技术要求"
          listFn={listTechReqs}
          getItemId={(it) => it.id}
          columns={[{ key: "spec", label: "规格", width: "w-24" }]}
          standardRoleFilter="JUDGMENT"
          standardCounts={{
            "cement|GB 175-2023": 7,
            "cement|GB/T 1346-2024": 2,
          }}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      // JUDGMENT 标准正常进树
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB 175-2023")).toBeInTheDocument(),
      );
      // TESTING-only 方法标准被过滤出树（数据面 TESTING 链仍在——必须真过滤）
      expect(screen.queryByTestId("standard-GB/T 1346-2024")).not.toBeInTheDocument();
      // 计数徽标不错位：JUDGMENT 标准带自己的计数；被过滤标准无徽标
      const badge = screen.getByTestId("std-count-GB 175-2023");
      expect(badge).toHaveTextContent(/^7$/);
      expect(screen.queryByTestId("std-count-GB/T 1346-2024")).not.toBeInTheDocument();
      // 过滤确实走 links role 端点（不是靠数据缺失）
      await waitFor(() => expect(captured.q?.get("inspectionObjectCode")).toBe("cement"));
      expect(captured.q?.get("role")).toBe("JUDGMENT");
    },
  );

  fnTest(
    ["M06.F05.I01"],
    "不传 standardRoleFilter：行为与现状逐字节等（1346 仍渲染=计算方法页回归锚；links role 端点零调用）",
    async () => {
      let linksCalls = 0;
      server.use(
        http.get("*/api/inspection/links/object-standard", () => {
          linksCalls += 1;
          return HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 500 });
        }),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="计算方法"
          listFn={listTechReqs}
          getItemId={(it) => it.id}
          columns={[{ key: "spec", label: "规格", width: "w-24" }]}
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      // 两条标准都进树（含 TESTING-only 的 1346——计算方法页回归锚）
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB 175-2023")).toBeInTheDocument(),
      );
      expect(screen.getByTestId("standard-GB/T 1346-2024")).toBeInTheDocument();
      // 不传 prop 不发 links 请求
      expect(linksCalls).toBe(0);
    },
  );

  fnTest(
    ["M06.F06.I01"],
    "links role 端点失败：回退仅聚合列过滤 + 既有 error 条展示，不整树空",
    async () => {
      server.use(
        http.get("*/api/inspection/links/object-standard", () =>
          HttpResponse.json({ message: "boom" }, { status: 500 }),
        ),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="技术要求"
          listFn={listTechReqs}
          getItemId={(it) => it.id}
          columns={[{ key: "spec", label: "规格", width: "w-24" }]}
          standardRoleFilter="JUDGMENT"
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      // 错误条出现（既有 role=alert 形状）
      await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
      // 回退=仅聚合列过滤：聚合列内的标准仍在树（不整树空）
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB 175-2023")).toBeInTheDocument(),
      );
    },
  );

  fnTest(
    ["M06.F06.I01"],
    "role 过滤是聚合列过滤的交集收窄：TESTING 视角下 TESTING-only 标准（1346）可见、JUDGMENT 标准隐藏",
    async () => {
      server.use(
        http.get("*/api/inspection/links/object-standard", ({ request }) => {
          const q = new URL(request.url).searchParams;
          const role = q.get("role");
          const items = LINKS.filter((l) => role === null || l.role === role);
          return HttpResponse.json({
            items,
            total: items.length,
            page: 1,
            pageSize: 500,
          });
        }),
      );
      render(
        <TwoLevelObjectStandardTree<DemoItem>
          title="计算方法"
          listFn={listTechReqs}
          getItemId={(it) => it.id}
          columns={[{ key: "spec", label: "规格", width: "w-24" }]}
          standardRoleFilter="TESTING"
          onCreate={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />,
      );
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      // TESTING 视角：方法标准 1346 在树（交集=聚合列 ∩ TESTING 挂链）
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB/T 1346-2024")).toBeInTheDocument(),
      );
      expect(screen.queryByTestId("standard-GB 175-2023")).not.toBeInTheDocument();
    },
  );
});
