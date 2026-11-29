// 报告名称列表「完成度」列（2026-11-29 人批 + 2026-11-30 口径二修/三修）。
// 口径 v3（2026-11-30 用户裁定，起因=RN-105-1 误报「缺专属卡 1」）：参数挂链 >0
// 且模板路径非空，且逐参数满足——
// ①专属卡（report 级 param_interface_link）→ 齐；
// ②通用行指向具体卡（reportNameCode 空 + paramInterfaceCode≠default）→ 齐
//   （配置过的通用卡绑定，如 IP-0055→concrete-compress）；
// ③无①②但有计算方法 → 运行时落 default 兜底卡，「缺专属卡」；
// ④无卡无计算方法但标准导入过（standard_parameters ∪ tech_requirements 有行）
//   → 判定真不需要计算方法，齐；
// ⑤无任何导入痕迹 → 「缺导入」。
// 种子实况锚（v3 探针 + 2026-11-30 缺专属卡补绑批 7 行 + 同日干密度摘除批后）：
// RN-102-2/RN-108-2/RN-105-1/RN-105-2/RN-102-1/RN-101/RN-109-1/RN-109-2 全配置
// =已完成；RN-103-3 缺专属卡 9（吸水率无卡 + 颗粒级配批R24 挂账 + 7 张 sand-*
// 镜像行被 pi_links PK 双键塌缩挂账）；RN-109-3 缺专属卡 1（IP-0226 最大干密度
// soil-compaction 卡被 RN-109-1 作用域行占 PK——扩 PK=schema 人批挂账；
// 干密度 IP-0189 已随用户裁定摘除出 RN-109-1/2/3 参数面）；
// RN-103-5 缺导入 4（IP-0186/0187/0578/0579）+缺专属卡 6（轻集料域无现役卡，
// 挂账新卡批）。
import { describe, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { render, screen, cleanup, within } from "@testing-library/react";
import { fnTest } from "../../fn";
import {
  resetFixtures,
  installShapeAdapters,
  seedMasterDataIntoMockDb,
} from "../../helpers/seed";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";

describe("ReportNameList 配置完成度列（口径 v3：专属卡/通用具体卡/缺导入）", () => {
  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    seedMasterDataIntoMockDb(server);
  });

  afterEach(() => {
    cleanup();
    server.resetHandlers();
  });

  /** 拉种子 report-names 全量 payload（供 override 改形） */
  async function fetchReportNamesPayload(): Promise<{
    items: Record<string, unknown>[];
    total: number;
  }> {
    const res = await fetch("/api/report-names?page=1&pageSize=10000");
    return (await res.json()) as { items: Record<string, unknown>[]; total: number };
  }

  function rowOf(code: string): HTMLElement {
    return screen.getByText(code).closest("tr")!;
  }

  /** 等关联数据载入完：每行都会落一个 verdict 徽标（已完成/缺*） */
  function flushAll() {
    return screen.findAllByText(/已完成|缺/);
  }

  fnTest(["M06.F07.I01"], "全配置报告显示「已完成」（RN-102-2，绿）", async () => {
    render(<ReportNameList />);
    await flushAll();

    const cell = within(rowOf("RN-102-2")).getByText("已完成");
    expect(cell.className).toContain("green");
    expect(cell.className).not.toContain("amber");
  });

  fnTest(
    ["M06.F07.I01"],
    "通用行指向具体卡算配置完成（口径 v3，2026-11-30 人裁：RN-105-1 绿）",
    async () => {
      // IP-0055 仅有一条通用行（reportNameCode 空 → concrete-compress≠default），
      // v2 一刀切报「缺专属卡 1」是误报——具体卡绑定是配置过的，不是 default 兜底。
      render(<ReportNameList />);
      await flushAll();

      const cell = within(rowOf("RN-105-1")).getByText("已完成");
      expect(cell.className).toContain("green");
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "有卡（通用具体卡）有计算但缺模板 → 「缺模板」（RN-102-1 模板置空 override）",
    async () => {
      const payload = await fetchReportNamesPayload();
      const items = payload.items.map((r) =>
        r.code === "RN-102-1" ? { ...r, templatePath: "" } : r,
      );
      server.use(
        http.get("*/api/report-names", () => HttpResponse.json({ ...payload, items })),
      );
      render(<ReportNameList />);
      await flushAll();

      const cell = within(rowOf("RN-102-1")).getByText(/缺模板/);
      expect(cell.textContent).toBe("缺模板");
      expect(cell.className).toContain("amber");
    },
  );

  fnTest(["M06.F07.I01"], "参数挂链清空 → 「缺参数」（amber）", async () => {
    server.use(
      http.get("*/api/report-names/links/parameter", () =>
        HttpResponse.json({ items: [], total: 0 }),
      ),
    );
    render(<ReportNameList />);
    await flushAll();

    const cell = within(rowOf("RN-102-1")).getByText("缺参数");
    expect(cell.className).toContain("amber");
  });

  fnTest(
    ["M06.F07.I01"],
    "钉值：RN-101/RN-109-1/RN-109-2 已完成 / RN-103-3 缺专属卡 9 / RN-109-3 缺专属卡 1 / RN-103-5 不变",
    async () => {
      render(<ReportNameList />);
      await flushAll();

      // 2026-11-30 缺专属卡补绑批（RN-101 水泥 5 行 + RN-109-1 土工 IP-0227→
      // soil-compaction）+ 同日干密度摘除批（用户裁定「这些报告不要关联干密度，
      // 只保留最大干密度」：RN-109-1/2/3 × IP-0189 参数挂链 + orphan 卡绑定
      // 摘除）——RN-109-2 缺专属卡的正是干密度，摘后翻绿；RN-109-3 剩 IP-0226
      // 最大干密度缺卡（soil-compaction 卡被 RN-109-1 作用域行占 PK=双键塌缩
      // 挂账，扩 PK=shared schema 人批面）。压实度报告的干密度列取数不受影响
      // （来自 IP-0456 degreeTable.dryDensity，模板不引 IP-0189）。
      expect(within(rowOf("RN-101")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-109-1")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-109-2")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-103-3")).getByText(/缺专属卡/).textContent).toBe(
        "缺专属卡 9",
      );
      expect(within(rowOf("RN-109-3")).getByText(/缺专属卡/).textContent).toBe(
        "缺专属卡 1",
      );
      expect(within(rowOf("RN-103-5")).getByText(/缺导入/).textContent).toBe(
        "缺导入 4、缺专属卡 6",
      );
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "「参数界面 X/Y」徽标退役（2026-11-30 用户裁定：专属卡面已覆盖其语义）",
    async () => {
      render(<ReportNameList />);
      await flushAll();

      expect(screen.queryAllByText(/^参数界面 \d+\/\d+$/)).toEqual([]);
    },
  );
});
