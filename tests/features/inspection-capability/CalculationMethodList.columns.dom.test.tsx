// 计算方法列表列修复（2026-11-17 用户三点）+ Phase 3 摘列更新（2026-11-17）：
// ① 检测参数列显示名称（行内 parameterName 缺省时查字典映射，再回退 code——
//    TechnicalRequirementList 2026-11-11 先例同款）
// ② 列表「上限/下限」两列是技术要求页拷贝残留错位——正名后「备注」保留；
//    「试件数量」列已随 specimen_count 迁移 Phase 3 摘除（行数/组数归属
//    interface schema rows 面，calc 行不再承载）——现断言三列头均无残留
// ③ （已失效）原「试件数量字段保留」裁定随 Phase 2/3 录入端与 calc 面摘除一并退役
import { describe, expect, beforeEach, it } from "vitest";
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
    // 2026-11-18 备注 md 公式面：展示面经 MarkdownRemark 渲染（行内公式实锚）
    remark: "凝结时间人工读数；$R_m = \\frac{4000 F}{\\pi d^2}$，修约至 1 MPa",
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
    "列表无「备注」列——也无「上限」「下限」「试件数量」残留（2026-11-18 用户裁：备注只在编辑弹窗看，列表不占列宽）",
    async () => {
      render(<CalculationMethodList />);
      await screen.findByTestId("object-cement");
      fireEvent.click(screen.getByTestId("object-cement"));
      await waitFor(() =>
        expect(screen.getByTestId("standard-GB/T 1346-2024")).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByTestId("standard-GB/T 1346-2024"));
      await waitFor(() => expect(screen.getByText("凝结时间")).toBeInTheDocument());
      expect(screen.queryByText("备注")).not.toBeInTheDocument();
      expect(screen.queryByText("上限")).not.toBeInTheDocument();
      expect(screen.queryByText("下限")).not.toBeInTheDocument();
      expect(screen.queryByText("试件数量")).not.toBeInTheDocument();
      // 列表不渲染备注=不渲染 KaTeX（公式面只剩编辑弹窗预览）
      expect(document.querySelector(".katex-html")).toBeNull();
    },
  );

  it("编辑弹窗备注实时预览：textarea 下方渲染 md 公式，弹窗双宽（2026-11-18 用户反馈）", async () => {
    render(<CalculationMethodList />);
    await screen.findByTestId("object-cement");
    fireEvent.click(screen.getByTestId("object-cement"));
    await waitFor(() =>
      expect(screen.getByTestId("standard-GB/T 1346-2024")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByTestId("standard-GB/T 1346-2024"));
    await waitFor(() => expect(screen.getByText("凝结时间")).toBeInTheDocument());
    // 开编辑弹窗（行内编辑按钮）——备注 label 在弹窗内（列表已不挂备注列）
    fireEvent.click(screen.getByRole("button", { name: "编辑" }));
    const remarkBox = await screen.findByLabelText("备注");
    fireEvent.change(remarkBox, {
      target: { value: "人工读数；$R_m = \\frac{4000 F}{\\pi d^2}$" },
    });
    // 弹窗内出现「预览」区，KaTeX 可见渲染面在场
    expect(await screen.findByText("预览")).toBeInTheDocument();
    expect(document.querySelector(".katex-html")).not.toBeNull();
    // 弹窗宽度加倍（w-96→w-[768px]，2026-11-18 用户裁「编辑表单宽度增大一倍」）；
    // 2026-12-01 对齐批：ConfirmModal 退役改统一对话框件族，w-[768px] 语义由
    // max-w-3xl（=48rem=768px）承接，宽度面不变
    const panel = document.querySelector(".fixed.inset-0 > div");
    expect(panel?.className).toContain("max-w-3xl");
  });
});
