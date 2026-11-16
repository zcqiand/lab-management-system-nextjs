// 技术要求界面四码表下拉化（2026-11-14 用户四条要求 + 2026-11-15 人裁②）：
//  1. 新建/编辑表单 牌号/型号/等级/规格 四字段 input → select 下拉，选项按所选
//     检测项目过滤码表（item.inspectionObjectCode），渲染层空占位「——」首项
//  2. 列表排版按 规格→型号→等级→牌号（列头序 + sortBy 序）
// RED 基线：现行表单四字段是自由 input；列头序 规格→型号→牌号→等级（牌号/等级倒置）。
import { describe, expect, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { TechnicalRequirementList } from "@/features/inspection-capability/TechnicalRequirementList";
import { fnTest } from "../../fn";

const dictRow = (code: string, obj: string, name: string) => ({
  id: code,
  code,
  inspectionObjectCode: obj,
  name,
  remark: "",
  sortOrder: 1,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

const OBJECTS = [
  { id: "o1", code: "steel", name: "钢材", sortOrder: 1 },
  { id: "o2", code: "concrete", name: "混凝土", sortOrder: 2 },
] as never[];

/** 码表测试数据：steel 牌号两行 / concrete 牌号两行——验「按检测项目过滤」不串混淆 */
const BRANDS = [
  dictRow("BR-S1", "steel", "HRB400E"),
  dictRow("BR-S2", "steel", "HRB500E"),
  dictRow("BR-C1", "concrete", "32.5"),
  dictRow("BR-C2", "concrete", "42.5"),
];
const MODELS = [
  dictRow("MO-S1", "steel", "机械连接"),
  dictRow("MO-C1", "concrete", "普通混凝土"),
];
const SPECS = [dictRow("SP-S1", "steel", "Φ16"), dictRow("SP-C1", "concrete", "P6")];
const GRADES = [
  dictRow("GR-S1", "steel", "I 级接头"),
  dictRow("GR-C1", "concrete", "C30"),
];

function dictHandler(table: string, rows: unknown[]) {
  return http.get(`*/api/catalog/${table}`, ({ request }) => {
    const url = new URL(request.url);
    const obj = url.searchParams.get("inspectionObjectCode");
    const items = obj
      ? rows.filter(
          (r) => (r as { inspectionObjectCode: string }).inspectionObjectCode === obj,
        )
      : rows;
    return HttpResponse.json({
      items,
      page: 1,
      pageSize: items.length,
      total: items.length,
    });
  });
}

beforeEach(() => {
  cleanup();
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
    // REQ-2026-039：技术要求页树新增 standardRoleFilter="JUDGMENT"——steel/concrete
    // 是本文件虚构对象，seed 挂链面没有它们的 JUDGMENT 行，必须给本文件专属 mock，
    // 否则树按 role 过滤后 228.1 被滤没（本文件测的是四码表下拉，非过滤语义）。
    http.get("*/api/inspection/links/object-standard", ({ request }) => {
      const q = new URL(request.url).searchParams;
      const items =
        q.get("role") === "JUDGMENT" && q.get("inspectionObjectCode") === "steel"
          ? [
              {
                inspectionObjectCode: "steel",
                inspectionStandardCode: "GB/T 228.1-2021",
                role: "JUDGMENT",
              },
            ]
          : [];
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 500 });
    }),
    http.get("*/api/inspection/standards", ({ request }) => {
      const url = new URL(request.url);
      const obj = url.searchParams.get("inspectionObjectCode");
      const items =
        obj === "steel"
          ? [{ id: "s1", code: "GB/T 228.1-2021", name: "GB/T 228.1-2021", sortOrder: 1 }]
          : [];
      return HttpResponse.json({
        items,
        total: items.length,
        page: 1,
        pageSize: items.length,
      });
    }),
    dictHandler("brands", BRANDS),
    dictHandler("models", MODELS),
    dictHandler("specs", SPECS),
    dictHandler("grades", GRADES),
    http.get("*/api/technical-requirements", ({ request }) => {
      const url = new URL(request.url);
      const std = url.searchParams.get("judgmentStandardCode");
      const items =
        std === "GB/T 228.1-2021"
          ? [
              {
                id: "tr-1",
                inspectionObjectCode: "steel",
                inspectionParameterCode: "IP-T1",
                judgmentStandardCode: std,
                spec: "Φ16",
                model: "机械连接",
                grade: "I 级接头",
                brand: "HRB400E",
                comparison: "≥",
                minValue: 1,
                maxValue: 10,
                sortOrder: 1,
              },
            ]
          : [];
      return HttpResponse.json({
        items,
        total: items.length,
        page: 1,
        pageSize: items.length,
      });
    }),
    http.get("*/api/inspection/dictionary/objects", () =>
      HttpResponse.json({
        items: OBJECTS,
        page: 1,
        pageSize: 500,
        total: OBJECTS.length,
      }),
    ),
    http.get("*/api/inspection/dictionary/parameters", () =>
      HttpResponse.json({ items: [], page: 1, pageSize: 0, total: 0 }),
    ),
  );
});

async function openCreateForm() {
  render(<TechnicalRequirementList />);
  await waitFor(() => {
    expect(screen.getByTestId("object-steel")).toBeInTheDocument();
  });
  // TSOT 新建按钮 disabled={!selectedStandard}——先展开项目并选中标准节点
  fireEvent.click(screen.getByTestId("object-steel"));
  await waitFor(() => {
    expect(screen.getByTestId("standard-GB/T 228.1-2021")).toBeInTheDocument();
  });
  fireEvent.click(screen.getByTestId("standard-GB/T 228.1-2021"));
  const createBtn = await waitFor(() => {
    const b = screen.getByRole("button", { name: "新建" });
    expect(b).not.toBeDisabled();
    return b;
  });
  fireEvent.click(createBtn);
  await waitFor(() => {
    expect(screen.getByLabelText("规格")).toBeInTheDocument();
  });
}

describe("技术要求表单四码表下拉（按检测项目过滤 + 渲染层空占位）", () => {
  fnTest(
    ["M06.F06.I03"],
    "新建表单：四字段是 select，首项「——」，未选项目时仅占位",
    async () => {
      await openCreateForm();
      for (const label of ["规格", "型号", "等级", "牌号"]) {
        const sel = screen.getByLabelText(label) as HTMLSelectElement;
        expect(sel.tagName).toBe("SELECT");
        expect(sel.value).toBe("");
        expect(sel.options[0]!.textContent).toBe("——");
        // 未选检测项目 → 选项只有占位（码表按项目过滤，项目空=无可选项）
        expect(sel.options.length).toBe(1);
      }
    },
  );

  fnTest(
    ["M06.F06.I03"],
    "选检测项目=钢材 → 牌号下拉只出钢材码表行（不串混凝土）",
    async () => {
      await openCreateForm();
      fireEvent.change(screen.getByLabelText("检测项目"), { target: { value: "steel" } });
      await waitFor(() => {
        const brandSel = screen.getByLabelText("牌号") as HTMLSelectElement;
        expect(brandSel.options.length).toBeGreaterThan(1);
      });
      const brandSel = screen.getByLabelText("牌号") as HTMLSelectElement;
      const names = [...brandSel.options].map((o) => o.textContent);
      expect(names).toContain("HRB400E");
      expect(names).not.toContain("32.5");
      // 等级下拉同样按项目过滤
      const gradeSel = screen.getByLabelText("等级") as HTMLSelectElement;
      expect([...gradeSel.options].map((o) => o.textContent)).toContain("I 级接头");
      expect([...gradeSel.options].map((o) => o.textContent)).not.toContain("C30");
    },
  );

  fnTest(["M06.F06.I01"], "列表排版按 规格→型号→等级→牌号（列头序）", async () => {
    render(<TechnicalRequirementList />);
    await waitFor(() => {
      expect(screen.getByTestId("object-steel")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("object-steel"));
    await waitFor(() => {
      expect(screen.getByTestId("standard-GB/T 228.1-2021")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("standard-GB/T 228.1-2021"));
    // 选中标准后列表拉到 1 行 → 表头渲染；TSOT 表头是 div+span 非表格
    await waitFor(() => {
      expect(screen.getByTestId("technical-requirements-list")).toBeInTheDocument();
    });
    const header = document.querySelector("div.sticky")!;
    const labels = [...header.querySelectorAll("span")].map((s) => s.textContent);
    const idx = (t: string) => {
      const i = labels.indexOf(t);
      expect(i, `列头缺 ${t}：${labels.join(" / ")}`).toBeGreaterThanOrEqual(0);
      return i;
    };
    expect(idx("规格")).toBeLessThan(idx("型号"));
    expect(idx("型号")).toBeLessThan(idx("等级"));
    expect(idx("等级")).toBeLessThan(idx("牌号"));
  });
});
