import { describe, expect, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { fnTest } from "../../fn";
import { server } from "../../setup.dom";
import { EntryModal } from "@/features/data-entry/DataEntryPage";

const MOCK_RECEIPT = {
  id: "r-test",
  tenantId: "TENANT-001",
  commissionCode: "C-2026-001",
  commissionDate: "2026-07-01",
  categoryCode: "steel",
  contractId: "c1",
  reportCode: "R-001",
  testCategory: "钢筋",
  receivedBy: "张三",
  result: "pass" as const,
  flowStatus: "data_entry" as const,
  sampleSource: "client",
  flowHistory: [],
  lastSubmittedBy: "",
  createdAt: "",
  updatedAt: "",
};

const MOCK_SAMPLE = {
  id: "s1",
  receiptId: "r-test",
  sampleCode: "S-001",
  sampleName: "钢筋样品",
  brand: "HRB400",
  model: "Φ22",
  spec: "Φ22",
  grade: "一级",
  testCategory: "钢筋",
  createdAt: "",
  updatedAt: "",
};

beforeEach(() => {
  cleanup();
  server.use(
    http.get("*/api/samples*", () =>
      HttpResponse.json({ items: [MOCK_SAMPLE], total: 1 }),
    ),
    http.get("*/api/test-records*", () => HttpResponse.json({ items: [], total: 0 })),
    http.get("*/api/param-interfaces/links*", () => HttpResponse.json({ items: [] })),
    // calculation-methods / technical-requirements list 契约是裸数组（orval
    // customFetch<T[]>），不能 stub 成 {items} 信封——DataEntryPage 按裸数组消费。
    http.get("*/api/calculation-methods*", () => HttpResponse.json([])),
    http.get("*/api/inspection/objects*", () =>
      HttpResponse.json({ items: [], total: 0 }),
    ),
    http.get("*/api/inspection/standards*", () => HttpResponse.json({ items: [] })),
    http.get("*/api/technical-requirements*", () => HttpResponse.json([])),
  );
});

describe("EntryModal 数据录入 3 锚点（M03.F03.I02/I04/I06）", () => {
  fnTest(["M03.F03.I02"], "footer「保存」按钮挂 M03.F03.I02 + 点击触发 PUT", async () => {
    let putCalled = false;
    server.use(
      http.put("*/api/receipts/r-test", async () => {
        putCalled = true;
        return HttpResponse.json(MOCK_RECEIPT);
      }),
    );
    const { container } = render(
      <EntryModal receipt={MOCK_RECEIPT} onClose={() => {}} />,
    );
    await waitFor(() => expect(screen.getAllByText("S-001").length).toBeGreaterThan(0));
    expect(container.querySelector('[data-fn="M03.F03.I02"]')).not.toBeNull();
    const saveBtn = container.querySelector(
      '[data-fn="M03.F03.I02"]',
    ) as HTMLButtonElement;
    fireEvent.click(saveBtn);
    await waitFor(() => expect(putCalled).toBe(true));
  });

  fnTest(
    ["M03.F03.I10"],
    "侧栏样品卡右上角「×」按钮挂删除锚点 + 点击弹 ConfirmModal",
    async () => {
      const { container } = render(
        <EntryModal receipt={MOCK_RECEIPT} onClose={() => {}} />,
      );
      await waitFor(() => expect(screen.getAllByText("S-001").length).toBeGreaterThan(0));
      expect(container.querySelector('[data-fn="M03.F03.I10"]')).not.toBeNull();
      const delBtn = container.querySelector(
        '[data-fn="M03.F03.I10"]',
      ) as HTMLButtonElement;
      fireEvent.click(delBtn);
      // ConfirmModal 弹出，含「删除」确认按钮
      await waitFor(() => expect(screen.getByText(/删除样品 —/)).toBeInTheDocument());
    },
  );

  // footer「接样单整体结论 改判/应用改判」UI 已人裁移除（2026-11-10，M03.F03.I11 锚随 UI 退役，
  // 功能树废弃走 /tree-change 流程）——不再有对应测试。

  fnTest(
    ["M03.F03.I03"],
    "技术要求候选按 标准/牌号/等级/规格/型号 过滤（行未设置牌号/等级/规格/型号=通配）",
    async () => {
      // 2026-11-11 用户裁定：屈服强度等卡的标准要求下拉不再全量平铺——
      // 标准按记录已选依据（无记录时回退该参数唯一挂链依据），牌号/等级/规格/型号
      // 与样品一致才保留；技术要求行四项任一未设置 = 通配不过滤。
      const SAMPLE_TYPED = {
        ...MOCK_SAMPLE,
        brand: "HRB400",
        grade: "一级",
        specification: "Φ25",
        model: "",
      };
      server.use(
        http.get("*/api/samples*", () =>
          HttpResponse.json({ items: [SAMPLE_TYPED], total: 1 }),
        ),
        // 只出一个参数卡（IP-0086 屈服强度），走无界面 schema 的通用采集卡回退
        http.get("*/api/param-interfaces*", () =>
          HttpResponse.json({ items: [], total: 0 }),
        ),
        http.get("*/api/param-interfaces/links*", () =>
          HttpResponse.json({ items: [], total: 0 }),
        ),
        http.get("*/api/inspection/parameters*", () =>
          HttpResponse.json({
            items: [{ code: "IP-0086", name: "屈服强度", canonicalName: "屈服强度" }],
            total: 1,
          }),
        ),
        http.get("*/api/inspection/links/standard-parameter*", () =>
          HttpResponse.json({
            items: [
              {
                inspectionParameterCode: "IP-0086",
                inspectionStandardCode: "GB 1499.2-2024",
              },
            ],
            total: 1,
          }),
        ),
        http.get("*/api/technical-requirements*", () =>
          HttpResponse.json([
            {
              id: "tr-a",
              inspectionObjectCode: "OBJ-SP02-P1",
              inspectionParameterCode: "IP-0086",
              judgmentStandardCode: "GB 1499.2-2024",
              brand: "HRB400",
              grade: "一级",
              spec: "Φ22",
              comparison: "≥",
              minValue: 400,
              verificationStatus: "verified",
            },
            {
              id: "tr-b",
              inspectionObjectCode: "OBJ-SP02-P1",
              inspectionParameterCode: "IP-0086",
              judgmentStandardCode: "GB 1499.2-2024",
              comparison: "≥",
              minValue: 400,
              verificationStatus: "verified",
            },
            {
              id: "tr-c",
              inspectionObjectCode: "OBJ-SP02-P1",
              inspectionParameterCode: "IP-0086",
              judgmentStandardCode: "GB 1499.2-2024",
              brand: "HRB600",
              comparison: "≥",
              minValue: 600,
              verificationStatus: "verified",
            },
            {
              id: "tr-d",
              inspectionObjectCode: "OBJ-SP02-P1",
              inspectionParameterCode: "IP-0086",
              judgmentStandardCode: "GB 1499.1-2024",
              comparison: "≥",
              minValue: 300,
              verificationStatus: "verified",
            },
          ]),
        ),
      );
      render(<EntryModal receipt={MOCK_RECEIPT} onClose={() => {}} />);
      await waitFor(() => expect(screen.getAllByText("S-001").length).toBeGreaterThan(0));
      const sel = (await screen.findByLabelText("技术要求")) as HTMLSelectElement;
      await waitFor(() => expect(sel.options.length).toBeGreaterThan(1));
      const texts = Array.from(sel.options).map((o) => o.textContent);
      // 只剩通配行 tr-b（标准=唯一挂链依据；Φ22 规格行 / HRB600 牌号行 / GB 1499.1 依据行全滤掉）
      expect(texts).toEqual(["—", "≥ 400"]);
    },
  );
});
