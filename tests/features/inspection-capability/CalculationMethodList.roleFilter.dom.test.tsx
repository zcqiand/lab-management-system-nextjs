// REF tests/features/inspection-capability/TwoLevelObjectStandardTree.roleFilter.dom.test.tsx
// 同构（T2 树过滤测试 mock 惯例）。REQ-2026-039 Task 2.5：计算方法页检测依据
// （TESTING）树过滤——装配处传 standardRoleFilter="TESTING"，与技术要求页
// （JUDGMENT）对称（用户四裁）。
// 关键事实：洗链后 JUDGMENT 104 对 / TESTING 114 对，多数标准双链都有；负例
// fixture 选 GB 1499.1-2024（shared 种子里 JUDGMENT-only、无任何 TESTING 链的
// 36 标准之一）——TESTING 过滤后必须不进计算方法页树；GB/T 1346-2024 有
// TESTING 链，过滤后仍在树（合法检测依据，不拿它当负例）。
import { describe, expect, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { CalculationMethodList } from "@/features/inspection-capability/CalculationMethodList";
import { fnTest } from "../../fn";

// 检测项目：聚合列同时含 JUDGMENT-only 判定标准（GB 1499.1-2024，钢筋）与
// TESTING 方法标准（GB/T 1346-2024，水泥——洗链后仍有 TESTING 挂链）。
const OBJECTS_WITH_REL = [
  {
    id: "o1",
    code: "cement",
    name: "水泥",
    sortOrder: 1,
    standardCodes: "GB 1499.1-2024，GB/T 1346-2024",
  },
] as never[];

const STANDARDS = [
  { id: "s1", code: "GB 1499.1-2024", name: "钢筋混凝土用钢（判定依据）", sortOrder: 1 },
  { id: "s2", code: "GB/T 1346-2024", name: "水泥标准稠度用水量试验方法", sortOrder: 2 },
] as never[];

// 挂链面（模拟 DB junction 真源）：GB 1499.1-2024 只有 JUDGMENT 链；
// GB/T 1346-2024 只有 TESTING 链。
const LINKS = [
  {
    inspectionObjectCode: "cement",
    inspectionStandardCode: "GB 1499.1-2024",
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
    http.get("*/api/inspection/parameters", () =>
      HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 500 }),
    ),
  );
});

describe("CalculationMethodList standardRoleFilter（REQ-2026-039 计算方法页 TESTING 过滤）", () => {
  fnTest(
    ["M06.F05.I01"],
    "装配传 TESTING：JUDGMENT-only 标准（GB 1499.1-2024）不进树、TESTING 标准（GB/T 1346-2024）进树，links 请求带 role=TESTING",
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
      render(<CalculationMethodList />);
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      // TESTING 标准正常进树（1346 是合法检测依据，不是负例）
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB/T 1346-2024")).toBeInTheDocument(),
      );
      // JUDGMENT-only 判定标准被过滤出树（数据面它有 JUDGMENT 链——必须真过滤）
      expect(screen.queryByTestId("standard-GB 1499.1-2024")).not.toBeInTheDocument();
      // 过滤确实走 links role 端点且带 role=TESTING（不是靠数据缺失）
      await waitFor(() => expect(captured.q?.get("inspectionObjectCode")).toBe("cement"));
      expect(captured.q?.get("role")).toBe("TESTING");
    },
  );

  fnTest(
    ["M06.F05.I01"],
    "标准旁统计数量徽标：list 全量行按 obj|testingStandardCode 聚合，GB/T 1346-2024 旁显示 2",
    async () => {
      server.use(
        http.get("*/api/calculation-methods", () =>
          HttpResponse.json([
            {
              inspectionObjectCode: "cement",
              inspectionParameterCode: "IP-0062",
              testingStandardCode: "GB/T 1346-2024",
              id: "c1",
              sortOrder: 1,
            },
            {
              inspectionObjectCode: "cement",
              inspectionParameterCode: "IP-0063",
              testingStandardCode: "GB/T 1346-2024",
              id: "c2",
              sortOrder: 2,
            },
          ]),
        ),
      );
      // 树内标准来自 links（TESTING 过滤）——本用例也要装，否则树空无处挂徽标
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
      render(<CalculationMethodList />);
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      await waitFor(() =>
        expect(screen.getByTestId("std-count-GB/T 1346-2024")).toHaveTextContent("2"),
      );
    },
  );
});
