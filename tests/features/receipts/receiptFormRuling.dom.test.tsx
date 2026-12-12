// 2026-12-12 用户裁定回归锚（接样单表单，不挂功能 ID，纯视觉/交互裁定）：
//   1. 依据标签去括注：「判定依据（role=JUDGMENT 关联标准）」→「判定依据」、
//      「检测依据（role=TESTING 关联标准）」→「检测依据」
//   2. 取样地点与复验方式同一行（同一栅格父节点）
//   3. 选所属合同 → 见证人/见证人电话/送检人/送检人电话按合同内容预填
//   4. 选报告名称 → 判定/检测依据候选标准出现（role 链路打通）
// 工程设施测试：msw 全 mock（覆盖三源字典 + links/standard），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { server } from "../../setup.dom";

// 内存饥饿下 jsdom 启动可超 10s——contractsLoadingGating.dom.test 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

const CONTRACT = {
  id: "CT-1",
  tenantId: "t-test",
  contractCode: "HT-2026-001",
  projectName: "测试工程",
  clientUnit: "委托单位甲",
  constructionUnit: "施工单位甲",
  witnessUnit: "见证单位甲",
  status: "active" as const,
  witness: "王见证",
  witnessPhone: "13800000001",
  inspectionPerson: "李送检",
  inspectionPhone: "13800000002",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const STANDARDS = [
  { code: "GB 175-2023", name: "通用硅酸盐水泥", status: "active" },
  { code: "GB/T 17671-2021", name: "水泥胶砂强度检验方法", status: "active" },
];
const REPORT_NAMES = [{ code: "RN-101", name: "水泥" }];
const PARAMETERS = [{ code: "IP-001", name: "凝结时间", unit: "min" }];

beforeEach(() => {
  cleanup();
  server.use(
    http.get("*/api/report-names", () =>
      HttpResponse.json({ items: REPORT_NAMES, page: 1, pageSize: 200, total: 1 }),
    ),
    http.get("*/api/inspection/standards", () =>
      HttpResponse.json({
        items: STANDARDS,
        page: 1,
        pageSize: 200,
        total: STANDARDS.length,
      }),
    ),
    http.get("*/api/inspection/parameters", () =>
      HttpResponse.json({
        items: PARAMETERS,
        page: 1,
        pageSize: 1000,
        total: PARAMETERS.length,
      }),
    ),
    http.get("*/api/report-names/links/standard", ({ request }) => {
      const role = new URL(request.url).searchParams.get("role");
      const items =
        role === "JUDGMENT"
          ? [
              {
                reportNameCode: "RN-101",
                inspectionStandardCode: "GB 175-2023",
                role: "JUDGMENT",
              },
            ]
          : [
              {
                reportNameCode: "RN-101",
                inspectionStandardCode: "GB/T 17671-2021",
                role: "TESTING",
              },
            ];
      return HttpResponse.json({ items, page: 1, pageSize: 50, total: items.length });
    }),
    http.get("*/api/report-names/links/parameter", () =>
      HttpResponse.json({ items: [], page: 1, pageSize: 50, total: 0 }),
    ),
  );
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

async function openForm() {
  const { ReceiptFormModal } = await import("@/features/receipts/ReceiptFormModal");
  render(
    <ReceiptFormModal
      open
      mode="create"
      contracts={[CONTRACT as never]}
      onSubmit={() => {}}
      onCancel={() => {}}
    />,
  );
  // 三源字典到齐（报告名称下拉出现「水泥」）后表单体才渲染（REQ-2026-040 T5）
  await waitFor(() => {
    expect(screen.getByText("水泥")).toBeInTheDocument();
  });
}

describe("2026-12-12 用户裁定 — ReceiptFormModal 依据标签/同 row/预填", () => {
  it("依据标签去括注；选报告名称后判定/检测依据候选出现", async () => {
    await openForm();
    // 标签无旧括注
    expect(screen.queryByText(/role=JUDGMENT/)).toBeNull();
    expect(screen.queryByText(/role=TESTING/)).toBeNull();
    // 未选报告名称：两个依据区都是占位
    expect(screen.getAllByText("（该报告名称未关联标准）").length).toBe(2);
    // 选报告名称 → role 链路候选出来
    fireEvent.change(screen.getByLabelText("报告名称 *"), {
      target: { value: "RN-101" },
    });
    await waitFor(() => {
      expect(screen.queryByText("（该报告名称未关联标准）")).toBeNull();
    });
    expect(screen.getByText(/GB 175-2023/)).toBeInTheDocument(); // 判定候选
    expect(screen.getByText(/GB\/T 17671-2021/)).toBeInTheDocument(); // 检测候选
  });

  it("取样地点与复验方式同一栅格行", async () => {
    await openForm();
    const retest = screen.getByLabelText("复验方式");
    const sampling = screen.getByLabelText("取样地点");
    const gridOf = (el: Element) => el.closest("div.grid");
    expect(gridOf(retest)).toBeTruthy();
    expect(gridOf(retest)).toBe(gridOf(sampling));
  });

  it("选所属合同 → 见证人/见证人电话/送检人/送检人电话按合同内容预填", async () => {
    await openForm();
    fireEvent.change(screen.getByLabelText("所属合同 *"), { target: { value: "CT-1" } });
    expect((screen.getByLabelText("见证人") as HTMLInputElement).value).toBe("王见证");
    expect((screen.getByLabelText("见证人电话") as HTMLInputElement).value).toBe(
      "13800000001",
    );
    expect((screen.getByLabelText("送检人") as HTMLInputElement).value).toBe("李送检");
    expect((screen.getByLabelText("送检人电话") as HTMLInputElement).value).toBe(
      "13800000002",
    );
  });
});
