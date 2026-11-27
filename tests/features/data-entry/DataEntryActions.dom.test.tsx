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

  fnTest(
    ["M03.F03.I02"],
    "样品卡上方显示 判定依据/检测参数，不显示检测依据与复验方式（2026-11-11 用户裁定，复验方式同日追加裁掉）",
    async () => {
      // 2026-11-11 用户裁定：数据录入弹窗当前样品行之前补接样单依据信息；
      // 检测依据不出现在录入面（留在接样单详情页）；复验方式同样不显示
      // （追加裁定——详情页已可查）。
      server.use(
        http.get("*/api/inspection/parameters*", () =>
          HttpResponse.json({
            items: [
              { code: "IP-0086", name: "屈服强度", canonicalName: "屈服强度" },
              { code: "IP-0087", name: "抗拉强度", canonicalName: "抗拉强度" },
            ],
            total: 2,
          }),
        ),
        http.get("*/api/inspection/standards*", () =>
          HttpResponse.json({
            items: [
              { code: "GB 1499.2-2024", name: "钢筋混凝土用钢 第2部分" },
              { code: "GB/T 228.1-2021", name: "金属材料 拉伸试验 第1部分" },
              { code: "GB/T 232-2010", name: "金属材料 弯曲试验方法" },
            ],
          }),
        ),
      );
      const RECEIPT_FULL = {
        ...MOCK_RECEIPT,
        judgmentBasis: ["GB 1499.2-2024"],
        testingBasis: ["GB/T 228.1-2021", "GB/T 232-2010"],
        testParameters: ["IP-0086", "IP-0087"],
        retestMode: "double" as const,
      };
      const { container } = render(
        <EntryModal receipt={RECEIPT_FULL} onClose={() => {}} />,
      );
      await waitFor(() => expect(screen.getAllByText("S-001").length).toBeGreaterThan(0));
      const text = container.textContent ?? "";
      expect(text).toContain("判定依据：GB 1499.2-2024 钢筋混凝土用钢 第2部分");
      expect(text).not.toContain("检测依据：");
      expect(text).toContain("检测参数：屈服强度、抗拉强度");
      expect(text).not.toContain("复验方式：");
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

  fnTest(
    ["M03.F03.I06"],
    "header 刷新按钮（图标）挂 M03.F03.I06 + 点击重拉工作区数据",
    async () => {
      // 刷新按钮 = 重跑 load() 九端点周期（2026-11-24 用户需求 WS-2026-F0003）；
      // 以 samples 拉取次数为探针断言「点了真的重拉」。
      let sampleFetches = 0;
      server.use(
        http.get("*/api/samples*", () => {
          sampleFetches += 1;
          return HttpResponse.json({ items: [MOCK_SAMPLE], total: 1 });
        }),
      );
      const { container } = render(
        <EntryModal receipt={MOCK_RECEIPT} onClose={() => {}} />,
      );
      await waitFor(() => expect(sampleFetches).toBe(1));
      const refreshBtn = container.querySelector(
        '[data-fn="M03.F03.I06"]',
      ) as HTMLButtonElement | null;
      expect(refreshBtn, "header 须有 data-fn=I06 的刷新触发元素").not.toBeNull();
      expect(refreshBtn!.getAttribute("aria-label")).toBe("刷新数据");
      fireEvent.click(refreshBtn!);
      await waitFor(() => expect(sampleFetches).toBeGreaterThanOrEqual(2));
    },
  );

  fnTest(
    ["M03.F03.I06"],
    "标题栏可拖拽（点住移动，2026-11-27 用户需求：录入检测结果弹窗补拖动）",
    async () => {
      const { container } = render(
        <EntryModal receipt={MOCK_RECEIPT} onClose={() => {}} />,
      );
      await waitFor(() => expect(screen.getAllByText("S-001").length).toBeGreaterThan(0));
      const header = screen.getByRole("heading", {
        name: /录入检测结果/,
      }).parentElement as HTMLElement;
      const panel = header.parentElement as HTMLElement;
      // 初始无拖拽位移
      expect(panel.style.transform).toBe("");
      fireEvent.pointerDown(header, { clientX: 100, clientY: 100, button: 0 });
      fireEvent.pointerMove(window, { clientX: 140, clientY: 130 });
      fireEvent.pointerUp(window, { clientX: 140, clientY: 130 });
      expect(panel.style.transform).toContain("translate(40px");
      expect(panel.style.transform).toContain("30px");
      expect(container).toBeTruthy();
    },
  );
});
