import { describe, expect, beforeEach } from "vitest";
import { server } from "../../setup.dom";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { fnTest } from "../../fn";
import {
  installShapeAdapters,
  resetFixtures,
  seedMasterDataIntoMockDb,
  seedParamInterfaces,
  tablesOf,
} from "../../helpers/seed";
const { sampleTable } = tablesOf(server);
import { EntryModal } from "@/features/data-entry/DataEntryPage";
import type { SampleReceipt } from "@/api/endpoints/model";

/** 构造一个 data_entry 阶段的接样单（testParameters 同时含 已绑定 schema 的 IP-0055 与 未绑定的 IP-0036）。
 * 探针参数选型（Phase 2 注）：IP-0001 已随 specimen_count 迁移 Phase 1 挂 cement-setting-time 卡，
 * IP-0005（保水率）已随批R24 挂全局 default 卡，IP-0016 断裂拉伸强度 unit=MPa 不合 `(%)`
 * 断言口径——通用采集卡回退探针改用 IP-0036（7d 膨胀率，批R24 后仍零 link 且 unit=%）。 */
function buildReceipt(): SampleReceipt {
  return {
    id: "rc-dispatch-test",
    tenantId: "TENANT-001",
    contractId: "c-seed",
    commissionCode: "RC-DISPATCH-01",
    commissionDate: "2024-07-01",
    categoryCode: "RN-101",
    receivedBy: "检测员",
    sampleSource: "施工送检",
    testCategory: "委托检验",
    flowStatus: "data_entry",
    flowHistory: [],
    lastSubmittedBy: undefined,
    testParameters: ["IP-0055", "IP-0036"],
    createdAt: "2024-07-01T00:00:00Z",
    updatedAt: "2024-07-01T00:00:00Z",
  };
}

describe("DataEntryPage 按参数界面 schema 派发渲染（ADR-0056）", () => {
  beforeEach(() => {
    cleanup();
    // REF setup.ts afterEach resetDb() 的本仓等价物：恢复 fixtures 快照（清掉上个测试的 insert）
    resetFixtures();
    // msw dictCrud/链接 GET 返回裸数组 → REF 组件期望 {items}；beforeEach 重装（afterEach resetHandlers 会清）
    installShapeAdapters(server);

    // seedData 不灌入 M06 主数据（参数/标准/技术要求/标准↔参数），需单独 seedMasterDataIntoMockDb；
    // seedParamInterfaces 提供 IP-0055↔concrete-compress schema 关联 + 通用采集卡界面。
    seedMasterDataIntoMockDb(server);
    seedParamInterfaces(server);
    // 为该接样单 seed 一个样品：EntryModal 打开后自动选中首样，参数卡才会渲染。
    sampleTable.insert({
      id: "s-dispatch-1",
      tenantId: "TENANT-001",
      receiptId: "rc-dispatch-test",
      sampleCode: "RC-DISPATCH-01-S1",
      sampleName: "水泥",
      ext: {},
    });
  });

  fnTest(["M03.F03.I03"], "按参数界面 schema 派发渲染", async () => {
    const { container } = render(
      <EntryModal receipt={buildReceipt()} onClose={() => {}} />,
    );

    // 等待参数卡渲染完成（IP-0016 通用采集卡的「技术要求 (%)：」label 出现即代表数据已加载；
    // 「单项评定」手选已全线退役 2026-11-11 用户裁定，不能再当就绪探针）
    await waitFor(() => {
      expect(screen.queryByText("技术要求 (%)：")).toBeInTheDocument();
    });

    // (1) IP-0055 → concrete-compress schema（compressive_strength 算法，2026-11-18 表格形）：
    //     3 行「破坏荷载 (kN)」输入（表格 aria 第 N 行）
    const loadInputs = container.querySelectorAll(
      'input[type="number"][aria-label$="破坏荷载 (kN)"]',
    );
    expect(loadInputs.length).toBe(3);

    // (2) 手选「单项评定」全线退役：schema 卡与通用采集卡都不再渲染，恰 0 个
    expect(screen.queryByText("单项评定")).toBeNull();

    // (3) IP-0036（未绑定 schema，批R24 探针顶替）→ DynamicFormRenderer 通用采集卡回退：三格
    //     （检测依据下拉已除，2026-11-11 用户裁定——检测依据留在接样单/详情面）
    expect(screen.queryByText("检测依据")).toBeNull();
    expect(screen.getByText("技术要求 (%)：")).toBeTruthy();
    // 检测结果与技术要求同单位口径（2026-11-20 收敛批人裁；IP-0036 unit=%）
    expect(screen.getByText("检测结果 (%)")).toBeTruthy();

    // (4) 数据录入不得删除/新增检测参数（只能改数据）——不出现「删除」按钮
    expect(screen.queryByText("删除")).not.toBeInTheDocument();
  });
});
