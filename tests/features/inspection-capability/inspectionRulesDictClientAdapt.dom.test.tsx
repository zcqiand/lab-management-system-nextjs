// rules 域直连第四消费端客户端适配（终审修复波修2，spec
// .superpowers/sdd/2026-11-23-rules-domain-direct-connection final-review Critical 2）。
// InspectionCapabilityPage 的 standards/parameters 两页直连 rules 后：rules 实现
// 无 junction 反查过滤 / 无聚合列 / 不切片（page/pageSize 仅回显）——本文件钉
// 客户端适配行为：筛选经留驻 links 端点客户端过滤 / 聚合列从 links 集合拼装 /
// 翻页客户端切片（跨页集合不相交=重复行回归锚）。工程适配测试：不挂 fn ID
// （client-pagination 三件同款纪律）。mock 按 rules 语义：忽略 page/pageSize 切片
// 与 junction 过滤参数恒回全量、无聚合列；links mock 返回可辨集合。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { InspectionCapabilityPage } from "@/features/inspection-capability/InspectionCapabilityPage";
import { useAuthStore } from "@/state/authStore";

// 内存饥饿下 jsdom 启动可超 10s——client-pagination 三件同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

const PAGE_SIZE = 50;

// ———— 可辨数据集（links 集合逐条可追溯）————
const SPECIALTIES = [
  { code: "SP01", name: "结构专项", isOfficial: true, enabled: true },
  { code: "SP02", name: "空链专项", isOfficial: true, enabled: true },
];
const OBJECTS = [
  { code: "OBJ-A", name: "项目甲", isOfficial: true, enabled: true },
  { code: "OBJ-B", name: "项目乙", isOfficial: true, enabled: true },
];
const STANDARDS = [
  { code: "STD-1", name: "标准一", status: "active", sortOrder: 1 },
  { code: "STD-2", name: "标准二", status: "active", sortOrder: 2 },
  { code: "STD-3", name: "标准三", status: "active", sortOrder: 3 },
];
// unit 占位值：参数行「单位」列兜底也是 '-'，占位避免与聚合列 '-' 撞查询
const PARAMETERS = [
  { code: "PA-1", name: "参数甲", sourceType: "official", unit: "MPa" },
  { code: "PA-2", name: "参数乙", sourceType: "official", unit: "MPa" },
  { code: "PA-3", name: "参数丙", sourceType: "official", unit: "MPa" },
];
// junction：SP01→OBJ-A→STD-1 / PA-1；STD-2 独立挂 PA-2 与主表缺名的 PA-GHOST
const SPEC_OBJ_LINKS = [
  { inspectionSpecialtyCode: "SP01", inspectionObjectCode: "OBJ-A" },
];
const OBJ_STD_LINKS = [
  { inspectionObjectCode: "OBJ-A", inspectionStandardCode: "STD-1" },
];
const OBJ_PARAM_LINKS = [
  { inspectionObjectCode: "OBJ-A", inspectionParameterCode: "PA-1" },
];
// STD-1→PA-1 双条 = 同行去重锚；PA-GHOST 不在参数主表 = 聚合列名缺失回落 code 锚
const STD_PARAM_LINKS = [
  { inspectionStandardCode: "STD-1", inspectionParameterCode: "PA-1" },
  { inspectionStandardCode: "STD-1", inspectionParameterCode: "PA-1" },
  { inspectionStandardCode: "STD-2", inspectionParameterCode: "PA-2" },
  { inspectionStandardCode: "STD-2", inspectionParameterCode: "PA-GHOST" },
];

type DictRow = Record<string, unknown>;

const withId = (r: DictRow): DictRow => ({ ...r, id: String(r.code) });

/** rules 语义列表 handler：keyword 生效（code/name 子串），page/pageSize 回显不切片，
 * junction 过滤参数（inspection*Code 族）静默忽略——这正是本批要客户端补的面。 */
function rulesDictHandler(rows: DictRow[]) {
  return ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const kw = url.searchParams.get("keyword") ?? "";
    const items = kw
      ? rows.filter(
          (r) => String(r.code ?? "").includes(kw) || String(r.name ?? "").includes(kw),
        )
      : rows;
    return HttpResponse.json({
      items: items.map(withId),
      page: 1,
      pageSize: items.length,
      total: items.length,
    });
  };
}

const linksHandler = (rows: DictRow[]) => () =>
  HttpResponse.json({ items: rows, total: rows.length, page: 1, pageSize: rows.length });

/** 留驻面（objects 仍在 nextjs 5201）：junctionDirect 值过滤语义保留。 */
function objectsHandler({ request }: { request: Request }) {
  const url = new URL(request.url);
  const sp = url.searchParams.get("inspectionSpecialtyCode");
  const items = sp
    ? OBJECTS.filter((o) =>
        SPEC_OBJ_LINKS.some(
          (l) => l.inspectionSpecialtyCode === sp && l.inspectionObjectCode === o.code,
        ),
      )
    : OBJECTS;
  return HttpResponse.json({
    items: items.map(withId),
    page: 1,
    pageSize: items.length,
    total: items.length,
  });
}

function installRulesSemanticsHandlers(standards: DictRow[] = STANDARDS) {
  server.use(
    http.get("*/api/inspection/specialties", () =>
      HttpResponse.json({
        items: SPECIALTIES.map(withId),
        page: 1,
        pageSize: SPECIALTIES.length,
        total: SPECIALTIES.length,
      }),
    ),
    http.get("*/api/inspection/objects", objectsHandler),
    http.get("*/api/inspection/standards", rulesDictHandler(standards)),
    http.get("*/api/inspection/parameters", rulesDictHandler(PARAMETERS)),
    http.get("*/api/inspection/links/specialty-object", linksHandler(SPEC_OBJ_LINKS)),
    http.get("*/api/inspection/links/object-standard", linksHandler(OBJ_STD_LINKS)),
    http.get("*/api/inspection/links/object-parameter", linksHandler(OBJ_PARAM_LINKS)),
    http.get("*/api/inspection/links/standard-parameter", linksHandler(STD_PARAM_LINKS)),
  );
}

function loginAsAdmin() {
  useAuthStore.setState({
    user: {
      id: "u-admin",
      username: "labadmin",
      displayName: "实验室管理员",
      permissions: ["user:read", "report:read", "report:write", "report:issue"],
    },
    token: "test-token",
  });
}

/** 当前渲染的数据行编码（每行第一个 td=编码列，跳过表头）。 */
function codesOnScreen(): string[] {
  return screen
    .getAllByRole("row")
    .map((r) => r.querySelector("td")?.textContent ?? "")
    .filter(Boolean);
}

function rowOf(code: string): HTMLElement {
  const btn = screen.getByRole("button", { name: `编辑 ${code}` });
  return btn.closest("tr") as HTMLElement;
}

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  loginAsAdmin();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

describe("检测标准页客户端适配（rules 直连语义）", () => {
  it("专项/项目筛选经留驻 links 端点客户端过滤生效", async () => {
    installRulesSemanticsHandlers();
    const user = userEvent.setup();
    render(<InspectionCapabilityPage resource="standards" />);
    await screen.findByRole("button", { name: "编辑 STD-1" });
    expect(screen.getByText("共 3 条")).toBeTruthy();

    // 专项筛选：SP01 → OBJ-A → STD-1（两跳 junction 反查）
    await user.selectOptions(screen.getByLabelText("检测专项筛选"), "SP01");
    await waitFor(() => expect(screen.getByText("共 1 条")).toBeTruthy());
    expect(screen.getByRole("button", { name: "编辑 STD-1" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "编辑 STD-2" })).toBeNull();
    expect(screen.queryByRole("button", { name: "编辑 STD-3" })).toBeNull();

    // 项目筛选（专项选中态下项目下拉只剩 OBJ-A）：一跳反查仍 STD-1
    await user.selectOptions(screen.getByLabelText("检测项目筛选"), "OBJ-A");
    await waitFor(() => expect(screen.getByText("共 1 条")).toBeTruthy());
    expect(screen.getByRole("button", { name: "编辑 STD-1" })).toBeTruthy();

    // 空链专项：无任何 junction 连通 → 空态
    await user.selectOptions(screen.getByLabelText("检测专项筛选"), "SP02");
    await waitFor(() => expect(screen.getByText("共 0 条")).toBeTruthy());
    expect(screen.getByText("暂无数据")).toBeTruthy();
  });

  it("聚合列从 links 集合客户端拼装（含去重与缺名回落编码）", async () => {
    installRulesSemanticsHandlers();
    render(<InspectionCapabilityPage resource="standards" />);
    await screen.findByRole("button", { name: "编辑 STD-1" });

    // STD-1：同名 link 双条去重 → 只有「参数甲」一次
    const std1 = within(rowOf("STD-1"));
    expect(std1.getByText("参数甲")).toBeTruthy();
    expect(std1.getAllByText("参数甲")).toHaveLength(1);
    // STD-2：PA-2 映射名 + PA-GHOST 主表缺名回落 code，全角逗号 join
    const std2 = within(rowOf("STD-2"));
    expect(std2.getByText("参数乙，PA-GHOST")).toBeTruthy();
    // STD-3：无挂链 → 聚合列 '-'
    const std3 = within(rowOf("STD-3"));
    expect(std3.getByText("-")).toBeTruthy();
  });

  it("翻页客户端切片：rules 全量回不产生重复行（回归锚）", async () => {
    const rows = Array.from({ length: 2 * PAGE_SIZE + 3 }, (_, i) => ({
      code: `ST-${String(i + 1).padStart(3, "0")}`,
      name: `分页标准 ${i + 1}`,
      status: "active",
      sortOrder: i + 1,
    }));
    installRulesSemanticsHandlers(rows);
    const user = userEvent.setup();
    render(<InspectionCapabilityPage resource="standards" />);
    await screen.findByRole("button", { name: "编辑 ST-001" });

    expect(screen.getByText(`共 ${rows.length} 条`)).toBeTruthy();
    const page1 = codesOnScreen();
    expect(page1).toHaveLength(PAGE_SIZE);
    expect(page1[0]).toBe("ST-001");
    expect(page1[49]).toBe("ST-050");
    expect(screen.queryByRole("button", { name: "编辑 ST-051" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "下一页" }));
    await screen.findByRole("button", { name: "编辑 ST-051" });
    const page2 = codesOnScreen();
    expect(page2).toHaveLength(PAGE_SIZE);
    expect(page2[0]).toBe("ST-051");
    expect(page2[49]).toBe("ST-100");

    // 跨页集合不相交：服务端翻页形状+全量回的重复行症状回归锚
    expect(page1.filter((c) => page2.includes(c))).toEqual([]);
  });
});

describe("检测参数页客户端适配（rules 直连语义）", () => {
  it("标准筛选经 links 反查过滤 + 聚合列（项目名/标准码）拼装", async () => {
    installRulesSemanticsHandlers();
    const user = userEvent.setup();
    render(<InspectionCapabilityPage resource="parameters" />);
    await screen.findByRole("button", { name: "编辑 PA-1" });
    expect(screen.getByText("共 3 条")).toBeTruthy();

    // 标准筛选 STD-1 → 只有 PA-1 挂链
    await user.selectOptions(screen.getByLabelText("检测标准筛选"), "STD-1");
    await waitFor(() => expect(screen.getByText("共 1 条")).toBeTruthy());
    expect(screen.getByRole("button", { name: "编辑 PA-1" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "编辑 PA-2" })).toBeNull();

    // PA-1 行：项目名聚合（OBJ-A→项目甲）+ 标准码聚合（STD-1）
    const pa1 = within(rowOf("PA-1"));
    expect(pa1.getByText("项目甲")).toBeTruthy();
    expect(pa1.getByText("STD-1")).toBeTruthy();
    // PA-2 行（清筛选后可见）：无项目挂链 → 项目列 '-'
    await user.selectOptions(screen.getByLabelText("检测标准筛选"), "");
    await screen.findByRole("button", { name: "编辑 PA-2" });
    const pa2 = within(rowOf("PA-2"));
    expect(pa2.getByText("-")).toBeTruthy();
    expect(pa2.getByText("STD-2")).toBeTruthy();
  });

  it("标准下拉按选中项目过滤（经 object-standard links 反查）", async () => {
    installRulesSemanticsHandlers();
    const user = userEvent.setup();
    render(<InspectionCapabilityPage resource="parameters" />);
    await screen.findByRole("button", { name: "编辑 PA-1" });

    // 无项目筛选：标准下拉=全部 3 条标准
    const allSelect = screen.getByLabelText("检测标准筛选") as HTMLSelectElement;
    expect(
      within(allSelect)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["全部标准", "STD-1", "STD-2", "STD-3"]);

    // 选中 OBJ-A（唯一挂链标准 STD-1）：下拉收窄；OBJ-B 无挂链：仅剩占位
    await user.selectOptions(screen.getByLabelText("检测项目筛选"), "OBJ-A");
    await waitFor(() => {
      const sel = screen.getByLabelText("检测标准筛选") as HTMLSelectElement;
      expect(
        within(sel)
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["全部标准", "STD-1"]);
    });
    await user.selectOptions(screen.getByLabelText("检测项目筛选"), "OBJ-B");
    await waitFor(() => {
      const sel = screen.getByLabelText("检测标准筛选") as HTMLSelectElement;
      expect(
        within(sel)
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["全部标准"]);
    });
  });
});
