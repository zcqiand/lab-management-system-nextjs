// 样品界面四码表下拉化（2026-11-14 用户四条要求 + 2026-11-15 人裁②）：
//  1. 型号/规格/等级/牌号四内建列 → select 下拉（选项=码表，渲染层空占位「——」，
//     「——」不入字典/种子——gate defaultValue∈options 口径不动）
//  2. 排版按 规格→型号→等级→牌号（表单字段序 + 列表列头/行序）
//  3. 既有样品值不在码表时：select 追加「当前值」项显示（不静默清值）
// RED 基线：现行 ComboInput 是 input+datalist（非 select）、字段序 型号→规格→等级→牌号。
import { describe, expect, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { SampleManagerModal } from "@/features/samples/SampleManagerModal";
import { fnTest } from "../../fn";

const receipt = {
  id: "rc-1",
  commissionCode: "WT-2026-001",
  categoryCode: "RN-102-2",
} as never;

const dictRow = (code: string, obj: string, name: string) => ({
  code,
  inspectionObjectCode: obj,
  name,
  remark: "",
  sortOrder: 1,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

/** 码表测试数据：钢筋 P2 牌号两行 + 水泥 P1 牌号两行（验全量拉取不去混淆） */
const BRANDS = [
  dictRow("BR-P2-1", "OBJ-SP01-P2", "热轧带肋 HRB400"),
  dictRow("BR-P2-2", "OBJ-SP01-P2", "热轧带肋 HRB400E"),
  dictRow("BR-P1-1", "OBJ-SP01-P1", "32.5"),
  dictRow("BR-P1-2", "OBJ-SP01-P1", "42.5"),
];

function dictHandler(table: string, rows: unknown[]) {
  return http.get(`*/api/catalog/${table}`, () =>
    HttpResponse.json({
      items: rows,
      page: 1,
      pageSize: rows.length,
      total: rows.length,
    }),
  );
}

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  server.use(
    dictHandler("brands", BRANDS),
    dictHandler("models", [dictRow("MO-P2-1", "OBJ-SP01-P2", "机械连接")]),
    dictHandler("specs", [dictRow("SP-P2-1", "OBJ-SP01-P2", "Φ16")]),
    dictHandler("grades", [dictRow("GR-P2-1", "OBJ-SP01-P2", "I 级接头")]),
    http.get("*/api/samples", ({ request }) => {
      const url = new URL(request.url);
      const items =
        url.searchParams.get("receiptId") === "rc-1"
          ? [
              {
                id: "s-old",
                receiptId: "rc-1",
                sampleCode: "WT-2026-001-S1",
                sampleName: "钢筋接头",
                brand: "HRB400E-9",
                model: "",
                specification: "",
                grade: "",
                ext: {},
                createdAt: "2026-01-01T00:00:00Z",
                updatedAt: "2026-01-01T00:00:00Z",
              },
            ]
          : [];
      return HttpResponse.json({ items, page: 1, pageSize: 100, total: items.length });
    }),
  );
});

/** 四字段 selects 按 DOM 顺序返回（类型断言=必须是 select） */
function getDictSelects(): HTMLSelectElement[] {
  return (["规格", "型号", "等级", "牌号"] as const).map((label) => {
    const el = screen.getByLabelText(label);
    expect(el.tagName).toBe("SELECT");
    return el as HTMLSelectElement;
  });
}

describe("样品界面四码表下拉（渲染层空占位「——」）", () => {
  fnTest(
    ["M03.F03.I02"],
    "新建样品表单：四字段是 select，首项「——」，选项来自码表",
    async () => {
      render(<SampleManagerModal receipt={receipt} onClose={() => {}} />);
      await waitFor(() => {
        expect(screen.getByText("新建样品")).toBeInTheDocument();
      });
      await user_openCreate();

      for (const sel of getDictSelects()) {
        const first = sel.options[0]!;
        expect(first.textContent).toBe("——");
        expect(first.value).toBe("");
        expect(sel.value).toBe("");
      }
      // 牌号选项来自码表（全量拉取，与现行线上语义一致）
      const brandSel = screen.getByLabelText("牌号") as HTMLSelectElement;
      const names = [...brandSel.options].map((o) => o.textContent);
      expect(names).toContain("热轧带肋 HRB400");
      expect(names).toContain("32.5");
    },
  );

  fnTest(["M03.F03.I02"], "排版按 规格→型号→等级→牌号（表单字段序）", async () => {
    render(<SampleManagerModal receipt={receipt} onClose={() => {}} />);
    await waitFor(() => {
      expect(screen.getByText("新建样品")).toBeInTheDocument();
    });
    await user_openCreate();
    const [spec, model, grade, brand] = getDictSelects() as [
      HTMLSelectElement,
      HTMLSelectElement,
      HTMLSelectElement,
      HTMLSelectElement,
    ];
    expect(
      spec.compareDocumentPosition(model) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      model.compareDocumentPosition(grade) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      grade.compareDocumentPosition(brand) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  fnTest(
    ["M03.F03.I02"],
    "既有样品值不在码表：select 追加当前值项显示（不静默清值）",
    async () => {
      render(<SampleManagerModal receipt={receipt} onClose={() => {}} />);
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "编辑" })).toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole("button", { name: "编辑" }));
      await waitFor(() => {
        expect(screen.getByText("编辑样品")).toBeInTheDocument();
      });
      const brandSel = screen.getByLabelText("牌号") as HTMLSelectElement;
      const names = [...brandSel.options].map((o) => o.textContent);
      expect(brandSel.value).toBe("HRB400E-9");
      expect(names).toContain("HRB400E-9");
    },
  );
});

async function user_openCreate() {
  fireEvent.click(screen.getByRole("button", { name: "新建样品" }));
  await waitFor(() => {
    expect(screen.getByLabelText("规格")).toBeInTheDocument();
  });
}
