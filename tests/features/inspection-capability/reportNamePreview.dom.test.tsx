// 报告名称界面预览（2026-11-17 用户需求：预览界面包括样品界面，参数界面）。
// 形状照 reportNameListAggregation.dom.test.tsx（resetFixtures + installShapeAdapters
// + seedMasterDataIntoMockDb，msw seeds 即 shared 种子关联数据）。
// 数据链（全 SDK 现有端点，零后端改动）：
// - 样品界面链：reportNameInterfacesListReportNameInterfaceLinks({reportNameCode})
//   → reportNameInterfacesGetReportNameInterface(code)（config jsonb）
// - 参数界面链：reportNamesListReportNameParameterLinks → paramInterfacesListParamInterfaceLinks
//   （按参数码归并，reportNameCode 专属优先、null 通用兜底）→ paramInterfacesGetParamInterface
// 渲染面：ParamInterfacePreviewModal 同款 DynamicFormRenderer 只读视图。
// data-fn 裁定：复用 M06.F09.I02（样品界面链数据源行——SpecimenInterfaceList 预览
// 同款先例，不新增 shared 树行）。
import { describe, expect, beforeEach } from "vitest";
import { server } from "../../setup.dom";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fnTest } from "../../fn";
import {
  resetFixtures,
  installShapeAdapters,
  seedMasterDataIntoMockDb,
} from "../../helpers/seed";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  seedMasterDataIntoMockDb(server);
});

async function flush() {
  await waitFor(() => {
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
  });
}

async function openPreviewOf(rowCode: string) {
  const codeCell = await screen.findByText(rowCode);
  const row = codeCell.closest("tr")!;
  const user = userEvent.setup();
  await user.click(within(row).getByRole("button", { name: "预览" }));
}

describe("ReportNameList 界面预览", () => {
  fnTest(
    ["M06.F09.I02"],
    "操作列「编辑」旁出现「预览」按钮（data-fn=M06.F09.I02，列序 编辑→预览→删除）",
    async () => {
      render(<ReportNameList />);
      await flush();
      const codeCell = await screen.findByText("RN-101");
      const row = codeCell.closest("tr")!;
      const btn = within(row).getByRole("button", { name: "预览" });
      expect(btn.getAttribute("data-fn")).toBe("M06.F09.I02");
      // 列序：编辑 → 预览 → 删除（textContent 而非 accessible name——
      // 编辑/删除带 aria-label「编辑 RN-101」会吞精确匹配）
      const ops = Array.from(row.querySelectorAll("button")).map((b) => b.textContent);
      expect(ops.indexOf("编辑")).toBeLessThan(ops.indexOf("预览"));
      expect(ops.indexOf("预览")).toBeLessThan(ops.indexOf("删除"));
    },
  );

  fnTest(
    ["M06.F09.I02"],
    "RN-102-1 点预览开弹窗：样品界面段（sri-rebar-mech）+ 参数界面段（9 张卡）两段堆叠",
    async () => {
      render(<ReportNameList />);
      await flush();
      await openPreviewOf("RN-102-1");
      const dialog = await screen.findByRole("dialog", {
        name: /界面预览/,
      });
      // 两段堆叠：样品界面段 + 参数界面段（弹窗先渲染加载态，段标题等链路完成）
      await within(dialog).findByText("样品界面");
      await within(dialog).findByText("参数界面");
      // 样品界面卡：sri-rebar-mech（种子 5 行 report-name-interface-links 唯一挂
      // RN-102-1）。2026-11-18 用户裁定：外层壳（code · vN 头 + 外框）摘除，只留
      // 内层界面卡——断言改为内层卡标题（界面名）+ 外层壳代码串不再渲染
      await waitFor(() => {
        expect(within(dialog).getByText("钢筋原材样品扩展属性")).toBeInTheDocument();
      });
      expect(within(dialog).queryByText(/sri-rebar-mech/)).not.toBeInTheDocument();
      // 参数界面卡：RN-102-1 9 参数全有界面（种子 param-interface-links 全覆盖）
      await waitFor(() => {
        expect(within(dialog).getByText(/钢筋力学性能屈服强度/)).toBeInTheDocument();
      });
      // 2026-11-18 用户裁定②：标题名称与码分离（「钢筋力学性能RN-102-1」连排不合规）
      expect(
        within(dialog).getByText("预览 — 钢筋力学性能（RN-102-1）"),
      ).toBeInTheDocument();
      // 2026-11-18 用户裁定③：参数界面段按检测参数排序（参数 sort_order 升序，
      // 码次序兜底）。期望序列=种子 join 实况（9 参数全有界面）：
      // 2026-11-18 用户裁定②补：名剔「+」陈尾（Agt/超强比半已拆分出卡，
      // 标题与内容一致）；强屈比改名后与卡内列头「强屈比」同串双命中 →
      // getAllByText[0] 取文档序首个（=卡头，卡头在表格前）
      const titles = [
        "钢筋力学性能屈服强度",
        "钢筋力学性能抗拉强度",
        "最大力总伸长率界面",
        "断后伸长率",
        "反向弯曲",
        "重量偏差(%)",
        "弯曲性能",
        "强屈比",
        "超强比界面",
      ];
      const els = titles.map((t) => within(dialog).getAllByText(t)[0]);
      for (let i = 1; i < els.length; i++) {
        const prev = els[i - 1];
        const next = els[i];
        if (!prev || !next) throw new Error("参数卡标题元素缺失");
        expect(
          prev.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
    },
  );

  fnTest(
    ["M06.F09.I02"],
    "RN-101 点预览：样品界面段空态占位 + 参数界面段部分覆盖（9/16 有卡，缺卡提示）",
    async () => {
      render(<ReportNameList />);
      await flush();
      await openPreviewOf("RN-101");
      const dialog = await screen.findByRole("dialog", { name: /界面预览/ });
      // RN-101 无 report-name-interface link → 样品界面段空态占位
      await within(dialog).findByText(/未绑定样品界面/);
      // 参数界面段：16 关联参数 9 有卡 → 汇总缺卡提示一行（种子实况 9/16）
      expect(within(dialog).getByText(/7 个参数未配置参数界面/)).toBeInTheDocument();
    },
  );
});
