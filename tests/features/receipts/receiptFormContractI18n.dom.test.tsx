// refdata-i18n en 残留收口②：接样表单合同下拉与选中预览行孪生接线 dom 测试。
// 五语 tour 截图实付（2026-12-30）：ReceiptFormModal 合同下拉 option 与选中后
// 预览区六字段裸基列渲染（locale 盲）。本测试钉住：en 孪生命中、zh-CN 回基列；
// 表单提交值（数据面）仍为基列不接 i18n。工程设施测试，不挂业务 fn ID。
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, beforeEach, afterEach, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { ReceiptFormModal } from "@/features/receipts/ReceiptFormModal";
import { server } from "../../setup.dom";
import { DEFAULT_LOCALE, setLocale } from "@/i18n";

const CONTRACTS = [
  {
    id: "c-1",
    contractCode: "CT-001",
    projectName: "滨河大厦工程",
    projectNameI18n: { en: "Binhe Tower project" },
    clientUnit: "委托单位A",
    clientUnitI18n: { en: "Client Unit A" },
    buildingUnit: "建设单位B",
    buildingUnitI18n: { en: "Owner Unit B" },
    status: "active",
    createdAt: "",
    updatedAt: "",
  },
] as never;

async function findContractSelect() {
  // 来源（报告名称/标准/参数）加载门控解除前表单未渲染——先等 combobox 出现
  const selects = (await screen.findAllByRole("combobox")) as HTMLSelectElement[];
  return selects.find((s) =>
    [...s.options].some((o) => o.textContent?.includes("CT-001")),
  )!;
}

async function selectContract() {
  fireEvent.change(await findContractSelect(), { target: { value: "c-1" } }); // 所属合同
  await waitFor(() => {
    // 项目名同时命中下拉 option 与预览 div → 多元素，用 getAll
    expect(screen.getAllByText(/Binhe Tower project/).length).toBeGreaterThan(0);
  });
}

describe("接样表单合同下拉与预览行 i18n 接线（refdata-i18n en 残留收口②）", () => {
  beforeEach(() => {
    cleanup();
    resetReportNames();
    setLocale(DEFAULT_LOCALE);
  });

  afterEach(() => {
    cleanup();
    setLocale(DEFAULT_LOCALE);
  });

  function resetReportNames() {
    server.use(
      http.get("*/api/report-names", () =>
        HttpResponse.json({
          items: [{ id: "RN-101", code: "RN-101", name: "水泥" }],
          total: 1,
          page: 1,
          pageSize: 200,
        }),
      ),
    );
  }

  it("locale=en：合同下拉 option 渲染英文孪生，不出现基列", async () => {
    setLocale("en");
    render(
      <ReceiptFormModal
        open
        mode="create"
        contracts={CONTRACTS}
        onSubmit={vi.fn()}
        onCancel={() => {}}
      />,
    );
    const contractSel = await findContractSelect();
    expect(
      [...contractSel.options].some((o) =>
        o.textContent?.includes("Binhe Tower project"),
      ),
    ).toBe(true);
    expect(
      [...contractSel.options].some((o) => o.textContent?.includes("滨河大厦工程")),
    ).toBe(false);
  });

  it("locale=en：选中合同后预览区六字段渲染英文孪生", async () => {
    setLocale("en");
    render(
      <ReceiptFormModal
        open
        mode="create"
        contracts={CONTRACTS}
        onSubmit={vi.fn()}
        onCancel={() => {}}
      />,
    );
    await selectContract();
    expect(screen.getByText(/Client Unit A/)).toBeTruthy();
    expect(screen.getByText(/Owner Unit B/)).toBeTruthy();
    expect(screen.queryByText(/委托单位A/)).toBeNull();
    expect(screen.queryByText(/建设单位B/)).toBeNull();
  });

  it("locale=en：提交值（数据面）仍为基列 projectName/clientUnit", async () => {
    setLocale("en");
    const onSubmit = vi.fn();
    render(
      <ReceiptFormModal
        open
        mode="create"
        contracts={CONTRACTS}
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );
    await selectContract();
    // 报告名称（必填）选上后提交
    const selects = document.querySelectorAll("select");
    await waitFor(() => {
      expect((selects[1] as HTMLSelectElement).options.length).toBeGreaterThan(1);
    });
    fireEvent.change(selects[1]!, { target: { value: "RN-101" } });
    fireEvent.change(screen.getByPlaceholderText(/WT-2024/), {
      target: { value: "WT-2026-001" },
    });
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0].projectName).toBe("滨河大厦工程");
    expect(onSubmit.mock.calls[0]![0].clientUnit).toBe("委托单位A");
  });

  it("locale=zh-CN：下拉与预览区基列直出（孪生无 zh-CN 键天然回落）", async () => {
    render(
      <ReceiptFormModal
        open
        mode="create"
        contracts={CONTRACTS}
        onSubmit={vi.fn()}
        onCancel={() => {}}
      />,
    );
    const contractSel = await findContractSelect();
    expect(
      [...contractSel.options].some((o) => o.textContent?.includes("滨河大厦工程")),
    ).toBe(true);
    fireEvent.change(contractSel, { target: { value: "c-1" } });
    await waitFor(() => {
      expect(screen.getByText(/委托单位A/)).toBeTruthy();
    });
    expect(screen.queryByText(/Client Unit A/)).toBeNull();
  });
});
