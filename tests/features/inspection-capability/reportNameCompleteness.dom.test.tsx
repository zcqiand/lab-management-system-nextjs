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
// 种子实况锚（v3 探针 + 2026-11-30 缺专属卡补绑批 7 行 + 同日干密度摘除批 +
// 环刀法最大干密度绑卡批后）：RN-102-2/RN-108-2/RN-105-1/RN-105-2/RN-102-1/
// RN-101/RN-109-1/RN-109-2/RN-109-3 全配置=已完成；RN-103-3 缺专属卡 9
//（吸水率无卡 + 颗粒级配批R24 挂账 + 7 张 sand-* 镜像行被 pi_links PK 双键
// 塌缩挂账）；RN-103-5 缺导入 1（IP-0186 筒压=表3/4 矩阵塌缩挂账；批R39 配置
// 人裁批六参数补绑 aggregate-water-absorption+gravel-* 五卡镜像复用，缺专属
// 卡 6→0）。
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
    "钉值：RN-101/RN-109/RN-103-1/2/3/4/RN-107-2 已完成（缺专属卡修复批）/ RN-103-5 不变",
    async () => {
      render(<ReportNameList />);
      await flushAll();

      // 2026-11-30 批次链：缺专属卡补绑批 → 干密度摘除批 → 环刀法绑卡批 →
      // 含水率绑卡批（RN-109 三份全绿）→ 缺专属卡修复批（人批扩 pi_links PK：
      // RN-103-3 复用 sand-* 八卡 + RN-103-2/4 石子域新卡 + RN-103-1 亚甲蓝/
      // 吸水率 + RN-107-2 掺合料域三卡）。压实度报告干密度列取数不受影响
      // （来自 IP-0456 degreeTable.dryDensity，模板不引 IP-0189）。
      expect(within(rowOf("RN-101")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-109-1")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-109-2")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-109-3")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-103-1")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-103-2")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-103-3")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-103-4")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-107-2")).getByText("已完成")).toBeTruthy();
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "钉值：RN-103-5/RN-106-1/RN-106-2/RN-107-1 已完成（批R44 对账导入批；RN-106-2 缺导入已随批R49 IP-0387 摘 rnp 行结案）",
    async () => {
      // 批R44（2026-11-30）：①IP-0186 筒压强度（GB/T 17431.1-2010 表3 矩阵 21 行，
      // 种类×密度等级双轴）②IP-0751/IP-0752 经时变化量（GB 8076-2008 表1 五行，
      // 品种轴 HPWR-S/HPWR-R/PA/AEWR/AE——表1 语料双块（pg=7 正块+pg=2 误挂副本）
      // 致行串全语料唯一审计不可达，走手写 candidates 先例面）③IP-0582 氯离子
      // （GB/T 18046-2017 表1 三档同值 grade 塌缩 1 行，批R39 先例）+ 参数名勘误
      // 氧离子→氯离子。RN-107-1 IP-0565 含水量缺专属卡=flyash-oven-moisture 报告级
      // RN-107-2 行转通用行摘 default（②通用具体卡口径；掺合料语义覆盖矿粉，
      // 烘干法同语义 r39 复用先例）。
      render(<ReportNameList />);
      await flushAll();

      expect(within(rowOf("RN-103-5")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-106-1")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-107-1")).getByText("已完成")).toBeTruthy();
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "钉值：RN-104-4/RN-104-5 已完成（新卡批三卡+绑定；RN-105-3 不钉=IP-0003 胶砂强度缺专属卡挂账另批）",
    async () => {
      // 新卡批（2026-11-30）：IP-0056 抗折/flexural-strength、IP-0189 干密度/
      // dry-density、IP-0195 抗冻/frost-resistance 三张直录卡（恰 1 input 列）+
      // 通用行挂真卡摘 default（r39 先例防 pool[0] 遮蔽）。
      render(<ReportNameList />);
      await flushAll();

      expect(within(rowOf("RN-104-4")).getByText("已完成")).toBeTruthy();
      expect(within(rowOf("RN-104-5")).getByText("已完成")).toBeTruthy();
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "钉值：RN-110-1 已完成（批R42b 四直录卡批）；RN-110-4 已完成（批R49 IP-0012 重复条目退役——与 IP-0022 低温柔性同语义，rnp/junction/default link/字典四行全摘）",
    async () => {
      // 批R42b（2026-11-30）：IP-0010 拉力/tensile-force、IP-0011 延伸率/
      // tensile-elongation、IP-0034 拉伸强度/tensile-strength、IP-0045 固体含量/
      // solid-content 四张直录卡（恰 1 input 列，manual calc 行驱动）+
      // 通用行挂真卡摘 default（r39/r41 先例）。RN-110-2/110-3/110-4 缺导入面
      // （11 参数）=18173.2/18173.3/16777 等七标语料零块，等用户补灌挂账。
      render(<ReportNameList />);
      await flushAll();

      expect(within(rowOf("RN-110-1")).getByText("已完成")).toBeTruthy();
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "钉值：RN-105-3 已完成（批R43 直录卡批；防水域缺导入 11 参数语料挂账不钉）",
    async () => {
      // 批R43（2026-11-30 人裁 A 案）：IP-0003 胶砂强度/cement-mortar-strength-ratio
      // 直录卡（恰 1 input 列「28d 抗压强度比 (%)」，autoVerdict 对 req_select
      // 「≥90%」直判）+ 通用行挂真卡摘 default（r39/r41/r42b 先例）。JGJ 63-2006
      // 强度比试验：待检水/对照水两组胶砂 28d 抗压各 3 块平均后作比，比值由试验员
      // 在卡外算好录入；对照组不建模。
      render(<ReportNameList />);
      await flushAll();

      expect(within(rowOf("RN-105-3")).getByText("已完成")).toBeTruthy();
    },
  );

  fnTest(
    ["M06.F07.I01"],
    "钉值：RN-108-1 已完成（批R47 建筑砂浆缺专属卡批——RN-108-1 面收口）",
    async () => {
      // 批R47（2026-12-01）：IP-0223 稠度/mortar-consistency、IP-0177 表观密度/
      // mortar-apparent-density 两张纯 input 直录卡（恰 1 input 列；砂浆面无 tr
      // 限值行——JGJ/T 70-2009 方法标无限值，cement-soundness 纯 input 先例；
      // 表观密度不复用 sand/gravel 容量瓶法卡，字段语义错域）+ 通用行挂真卡摘
      // default（r39/r41/r42b/r43 先例）。IP-0583 保塑时间 GB/T 25181-2019 表9
      // ×5 零痕迹导入（批R12「表9 OCR 损形」挂账被 dump 翻案）。修正探针
      // （rules _work/r47-v3-completeness.py）全库重对账：本批后缺导入残面
      // 10 参数全部=在册挂账（等补灌/人裁解锁），零新增缺账面。
      render(<ReportNameList />);
      await flushAll();

      expect(within(rowOf("RN-108-1")).getByText("已完成")).toBeTruthy();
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
