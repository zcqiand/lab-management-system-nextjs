// 计算方法列表列修复（2026-11-17 用户三点）：
// ① 检测参数列显示名称（行内 parameterName 缺省时查字典映射，再回退 code——
//    TechnicalRequirementList 2026-11-11 先例同款）
// ② 列表「上限/下限」两列是技术要求页拷贝残留错位（上限列实际渲染 ×试件数量、
//    下限列渲染备注）——正名为「试件数量」「备注」
// ③ 试件数量字段保留（DynamicFormRenderer/DataEntryPage 以其驱动录入试件组数，
//    非 dead field——用户问「没用就删」，实查有用，只修列表展示）
import { describe, expect, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { CalculationMethodList } from "@/features/inspection-capability/CalculationMethodList";
import { fnTest } from "../../fn";

const OBJECTS = [
  {
    id: "o1",
    code: "cement",
    name: "水泥",
    sortOrder: 1,
    standardCodes: "GB/T 1346-2024",
  },
] as never[];

const STANDARDS = [
  { id: "s1", code: "GB/T 1346-2024", name: "水泥标准稠度用水量试验方法", sortOrder: 1 },
] as never[];

const LINKS = [
  {
    inspectionObjectCode: "cement",
    inspectionStandardCode: "GB/T 1346-2024",
    role: "TESTING",
  },
];

const CALC_ROWS = [
  {
    inspectionObjectCode: "cement",
    inspectionParameterCode: "IP-0001",
    testingStandardCode: "GB/T 1346-2024",
    algorithmType: "manual",
    specimenCount: 1,
    remark: "凝结时间人工读数",
    id: "c1",
    sortOrder: 1,
  },
];

beforeEach(() => {
  resetFixtures();
  installShapeAdapters(server);
  server.use(
    http.get("*/api/inspection/objects", () =>
      HttpResponse.json({
        items: OBJECTS,
        total: 1,
        page: 1,
        pageSize: 500,
      }),
    ),
  );
  server.use(
    http.get("*/api/inspection/standards", () =>
      HttpResponse.json({ items: STANDARDS, total: 1, page: 1, pageSize: 500 }),
    ),
  );
  server.use(
    http.get("*/api/inspection/parameters", () =>
      HttpResponse.json({
        items: [{ id: "p1", code: "IP-0001", name: "凝结时间", sortOrder: 1 }],
        total: 1,
        page: 1,
        pageSize: 500,
      }),
    ),
  );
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
  server.use(http.get("*/api/calculation-methods", () => HttpResponse.json(CALC_ROWS)));
});

describe("CalculationMethodList 列修复（参数名称 / 试件数量·备注列正名）", () => {
  fnTest(
    ["M06.F05.I01"],
    "检测参数列显示参数名称「凝结时间」而非 IP-0001（字典映射先于行内名）",
    async () => {
      render(<CalculationMethodList />);
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB/T 1346-2024")).toBeInTheDocument(),
      );
      // 树内标准选中后右侧列表加载
      fireEvent.click(screen.getByTestId("standard-GB/T 1346-2024"));
      await waitFor(() => expect(screen.getByText("凝结时间")).toBeInTheDocument());
      expect(screen.queryByText("IP-0001")).not.toBeInTheDocument();
    },
  );

  fnTest(
    ["M06.F05.I01"],
    "列头为「试件数量」与「备注」——无「上限」「下限」残留；试件数量显示 ×1",
    async () => {
      render(<CalculationMethodList />);
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB/T 1346-2024")).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByTestId("standard-GB/T 1346-2024"));
      await waitFor(() => expect(screen.getByText("试件数量")).toBeInTheDocument());
      expect(screen.getByText("备注")).toBeInTheDocument();
      expect(screen.queryByText("上限")).not.toBeInTheDocument();
      expect(screen.queryByText("下限")).not.toBeInTheDocument();
      expect(screen.getByText("×1")).toBeInTheDocument();
    },
  );
});
