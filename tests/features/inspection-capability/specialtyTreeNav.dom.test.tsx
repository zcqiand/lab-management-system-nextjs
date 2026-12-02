// 检测项目/检测参数两页左树导航（2026-12-02 用户两段指令）：
//   /inspection-objects 左侧加检测专项导航+计数（专项=一级，计数=该专项关联
//   检测项目数；点击专项过滤右侧网格——服务端 inspectionSpecialtyCode 过滤，
//   再点已选中专项清除回全部）；
//   /inspection-parameters 左侧加检测专项→检测项目两级树+节点计数（叶计数=
//   该项目挂链参数数，父=子叶之和；无关联项目落「未分类」兜底组；点击专项/
//   项目经 rules 直连客户端 junction 反查过滤网格）。
// 树形/testid/fnTest 同构 CategoryDictList 左树两级化先例（2026-12-02）：
// 挂页面既有数据 fn 锚（M06.F02.I01 / M06.F03.I01），不新造树 ID。
// objects 页不设「未分类」：该页网格是 5201 服务端真切片（PAGE_SIZE=50），
// 未关联项目无服务端过滤参数，客户端过滤只能盖当前页=假导航——挂账另裁。
import { describe, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fnTest } from "../../fn";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { InspectionCapabilityPage } from "@/features/inspection-capability/InspectionCapabilityPage";
import { useAuthStore } from "@/state/authStore";

// 内存饥饿下 jsdom 启动可超 10s——同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

// ———— 可辨数据集 ————
// SP-A：OBJ-T1/OBJ-T2；SP-B：OBJ-T3；OBJ-T4 无任何专项归属
const SPECIALTIES = [
  { code: "SP-A", name: "专项甲", isOfficial: true, enabled: true },
  { code: "SP-B", name: "专项乙", isOfficial: true, enabled: true },
];
const OBJECTS = [
  { code: "OBJ-T1", name: "对象一", isOfficial: true, enabled: true },
  { code: "OBJ-T2", name: "对象二", isOfficial: true, enabled: true },
  { code: "OBJ-T3", name: "对象三", isOfficial: true, enabled: true },
  { code: "OBJ-T4", name: "对象四", isOfficial: true, enabled: true },
];
const PARAMETERS = [
  { code: "PA-1", name: "参数一", sourceType: "official", unit: "MPa" },
  { code: "PA-2", name: "参数二", sourceType: "official", unit: "MPa" },
  { code: "PA-3", name: "参数三", sourceType: "official", unit: "MPa" },
  { code: "PA-4", name: "参数四", sourceType: "official", unit: "MPa" },
];
const SPEC_OBJ_LINKS = [
  { inspectionSpecialtyCode: "SP-A", inspectionObjectCode: "OBJ-T1" },
  { inspectionSpecialtyCode: "SP-A", inspectionObjectCode: "OBJ-T2" },
  { inspectionSpecialtyCode: "SP-B", inspectionObjectCode: "OBJ-T3" },
];
const OBJ_PARAM_LINKS = [
  { inspectionObjectCode: "OBJ-T1", inspectionParameterCode: "PA-1" },
  { inspectionObjectCode: "OBJ-T1", inspectionParameterCode: "PA-2" },
  { inspectionObjectCode: "OBJ-T3", inspectionParameterCode: "PA-3" },
  { inspectionObjectCode: "OBJ-T4", inspectionParameterCode: "PA-4" },
];
const OBJ_STD_LINKS: Array<{
  inspectionObjectCode: string;
  inspectionStandardCode: string;
}> = [];
const STD_PARAM_LINKS: Array<{
  inspectionStandardCode: string;
  inspectionParameterCode: string;
}> = [];

type DictRow = Record<string, unknown>;
const withId = (r: DictRow): DictRow => ({ ...r, id: String(r.code) });

/** rules 语义列表 handler：page/pageSize 回显不切片、junction 过滤参数忽略。 */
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

const linksHandler = (rows: unknown[]) => () =>
  HttpResponse.json({ items: rows, total: rows.length, page: 1, pageSize: rows.length });

/** 留驻面 objects handler：inspectionSpecialtyCode 服务端过滤语义保留。 */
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

function installHandlers() {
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
    http.get("*/api/inspection/parameters", rulesDictHandler(PARAMETERS)),
    http.get("*/api/inspection/standards", rulesDictHandler([])),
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

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  loginAsAdmin();
  installHandlers();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

describe("检测项目页左树（检测专项导航+计数）", () => {
  fnTest(
    ["M06.F02.I01"],
    "专项导航树：节点=专项，计数=关联项目数，点击过滤网格，再点清除",
    async () => {
      const user = userEvent.setup();
      render(<InspectionCapabilityPage resource="objects" />);
      await screen.findByRole("button", { name: "编辑 OBJ-T1" });

      // 专项节点出现（现实现无左树 → 红）
      const spA = screen.getByTestId("tree-node-SP-A");
      expect(spA.textContent).toContain("专项甲");
      expect(screen.getByTestId("tree-node-SP-B").textContent).toContain("专项乙");
      // 计数=该专项关联项目数：SP-A=2、SP-B=1
      expect(screen.getByTestId("tree-count-SP-A").textContent).toBe("2");
      expect(screen.getByTestId("tree-count-SP-B").textContent).toBe("1");

      // 点击专项 → 网格过滤到该专项项目（服务端 inspectionSpecialtyCode 语义）
      await user.click(spA);
      await screen.findByRole("button", { name: "编辑 OBJ-T1" });
      expect(screen.getByRole("button", { name: "编辑 OBJ-T2" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "编辑 OBJ-T3" })).toBeNull();
      expect(screen.queryByRole("button", { name: "编辑 OBJ-T4" })).toBeNull();

      // 再点已选中专项 → 清除回全部
      await user.click(screen.getByTestId("tree-node-SP-A"));
      await screen.findByRole("button", { name: "编辑 OBJ-T3" });
      expect(screen.getByRole("button", { name: "编辑 OBJ-T4" })).toBeTruthy();
    },
  );
});

describe("检测参数页左树（专项→项目两级+节点计数）", () => {
  fnTest(
    ["M06.F03.I01"],
    "两级树：叶计数=挂链参数数、父=子叶之和、未分类兜底；点击过滤网格",
    async () => {
      const user = userEvent.setup();
      render(<InspectionCapabilityPage resource="parameters" />);
      await screen.findByRole("button", { name: "编辑 PA-1" });

      // 父节点（现实现无左树 → 红）
      const spA = screen.getByTestId("tree-node-SP-A");
      expect(spA.textContent).toContain("专项甲");
      expect(screen.getByTestId("tree-node-SP-B").textContent).toContain("专项乙");
      // 叶计数=该项目挂链参数数：OBJ-T1=2、OBJ-T2=0、OBJ-T3=1、OBJ-T4=1
      expect(screen.getByTestId("tree-count-OBJ-T1").textContent).toBe("2");
      expect(screen.getByTestId("tree-count-OBJ-T2").textContent).toBe("0");
      expect(screen.getByTestId("tree-count-OBJ-T3").textContent).toBe("1");
      expect(screen.getByTestId("tree-count-OBJ-T4").textContent).toBe("1");
      // 父计数=子叶之和：SP-A=2+0=2、SP-B=1；未分类组=1
      expect(screen.getByTestId("tree-count-SP-A").textContent).toBe("2");
      expect(screen.getByTestId("tree-count-SP-B").textContent).toBe("1");
      expect(screen.getByTestId("tree-node-__unlinked").textContent).toContain("未分类");
      expect(screen.getByTestId("tree-count-__unlinked").textContent).toBe("1");
      expect(screen.getByTestId("tree-node-OBJ-T4").textContent).toContain("对象四");

      // 点击项目叶 → 网格过滤到该项目挂链参数
      await user.click(screen.getByTestId("tree-node-OBJ-T1"));
      await screen.findByRole("button", { name: "编辑 PA-1" });
      expect(screen.getByRole("button", { name: "编辑 PA-2" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "编辑 PA-3" })).toBeNull();
      expect(screen.queryByRole("button", { name: "编辑 PA-4" })).toBeNull();

      // 点击专项父 → 网格过滤到该专项连通参数（两跳反查）
      await user.click(screen.getByTestId("tree-node-SP-B"));
      await screen.findByRole("button", { name: "编辑 PA-3" });
      expect(screen.queryByRole("button", { name: "编辑 PA-1" })).toBeNull();
      expect(screen.queryByRole("button", { name: "编辑 PA-4" })).toBeNull();

      // 再点已选中专项 → 清除回全部
      await user.click(screen.getByTestId("tree-node-SP-B"));
      await screen.findByRole("button", { name: "编辑 PA-1" });
      expect(screen.getByRole("button", { name: "编辑 PA-4" })).toBeTruthy();

      // 未分类叶可点：只看无专项归属项目的参数
      await user.click(screen.getByTestId("tree-node-OBJ-T4"));
      await screen.findByRole("button", { name: "编辑 PA-4" });
      expect(screen.queryByRole("button", { name: "编辑 PA-1" })).toBeNull();
      expect(screen.queryByRole("button", { name: "编辑 PA-3" })).toBeNull();
    },
  );
});
