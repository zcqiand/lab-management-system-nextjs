// refdata-i18n en 残留收口①：能力页左树与 join 聚合列 i18n 接线 dom 测试。
// 五语 tour 截图实付（2026-12-30）：specialties/objects 有 en 孪生的行在树上
// 仍渲染中文基列（SpecialtyObjectTree 的 groups 由调用页派生，派生处裸 s.name/
// o.name）；parameters 页 Inspection Object 聚合列走 nameByCode 映射（裸 .name，
// locale 盲）。本测试钉住：树分组/叶名与聚合 join 列均经 pickI18n 按 locale 取
// 孪生值；缺键行回退基列不跨语言。工程设施测试，不挂业务 fn ID。
import { describe, expect, beforeEach, vi, afterEach, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { DEFAULT_LOCALE, setLocale } from "@/i18n";
import { InspectionCapabilityPage } from "@/features/inspection-capability/InspectionCapabilityPage";
import { apiClient, API_ROUTES } from "@/api/legacy-client";
import { useAuthStore } from "@/state/authStore";

const mockSpecialties = [
  {
    code: "SP01",
    name: "建筑材料及构配件",
    nameI18n: { en: "Construction materials and components" },
  },
];
const mockObjects = [
  { code: "OB01", name: "水泥", nameI18n: { en: "Cement" } },
  { code: "OB02", name: "未灌译文对象" },
];
const mockStandards = [
  {
    code: "GB0001",
    name: "通用硅酸盐水泥",
    nameI18n: { en: "Common Portland cement" },
  },
];
const mockParameters = [
  {
    code: "IP01",
    name: "颗粒级配",
    nameI18n: { en: "particle grading" },
    unit: "%",
    unitI18n: { en: "%" },
  },
];
const mockSpecObjLinks = [
  { inspectionSpecialtyCode: "SP01", inspectionObjectCode: "OB01" },
];
const mockObjParamLinks = [
  { inspectionObjectCode: "OB01", inspectionParameterCode: "IP01" },
];
const mockObjStdLinks = [
  { inspectionObjectCode: "OB01", inspectionStandardCode: "GB0001" },
];

// 覆写能力域全部路由，其余放行原实现
function mockCapRoutes() {
  const originalGet = apiClient.get.bind(apiClient);
  return vi.spyOn(apiClient, "get").mockImplementation(((path: string, cfg?: unknown) => {
    const table: Record<string, { items: unknown[] }> = {
      [API_ROUTES["/inspection-specialties"]]: { items: mockSpecialties },
      [API_ROUTES["/inspection-objects"]]: { items: mockObjects },
      [API_ROUTES["/inspection-standards"]]: { items: mockStandards },
      [API_ROUTES["/inspection-parameters"]]: { items: mockParameters },
      [API_ROUTES["/inspection-specialty-objects"]]: { items: mockSpecObjLinks },
      [API_ROUTES["/inspection-object-parameters"]]: { items: mockObjParamLinks },
      [API_ROUTES["/inspection-object-standards"]]: { items: mockObjStdLinks },
      [API_ROUTES["/inspection-standard-parameters"]]: { items: [] },
    };
    if (table[path]) return Promise.resolve({ data: table[path] });
    return originalGet(path as never, cfg as never);
  }) as unknown as typeof apiClient.get);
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

describe("能力页左树与 join 聚合列 i18n 接线（refdata-i18n en 残留收口①）", () => {
  beforeEach(() => {
    cleanup();
    resetFixtures();
    installShapeAdapters(server);
    loginAsAdmin();
    setLocale(DEFAULT_LOCALE);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setLocale(DEFAULT_LOCALE);
  });

  it("objects 页 locale=en：树分组与叶名渲染英文孪生，缺键叶回退基列", async () => {
    setLocale("en");
    mockCapRoutes();

    render(<InspectionCapabilityPage resource="objects" />);

    // 专项名同时出现在左树分组与筛选下拉（均接 pickI18n）→ 多元素，用 findAll
    expect(
      (await screen.findAllByText("Construction materials and components")).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Cement")).toBeTruthy();
    // 缺 en 键叶：回退基列，不跨语言
    expect(screen.getByText("未灌译文对象")).toBeTruthy();
    expect(screen.queryByText("建筑材料及构配件")).toBeNull();
    expect(screen.queryByText("水泥")).toBeNull();
  });

  it("parameters 页 locale=en：Inspection Object 聚合列渲染英文孪生", async () => {
    setLocale("en");
    mockCapRoutes();

    render(<InspectionCapabilityPage resource="parameters" />);

    // 主表 IP01 行的 Inspection Object 列（nameByCode 经 pickI18n）
    const nameCell = await screen.findByText("particle grading");
    const row = nameCell.closest("tr");
    expect(row?.textContent).toContain("Cement");
    expect(row?.textContent).not.toContain("水泥");
  });

  it("parameters 页 zh-CN：树与聚合列基列直出（孪生无 zh-CN 键天然回落）", async () => {
    mockCapRoutes();

    render(<InspectionCapabilityPage resource="parameters" />);

    const nameCell = await screen.findByText("颗粒级配");
    const row = nameCell.closest("tr");
    expect(row?.textContent).toContain("水泥");
    expect(screen.getAllByText("建筑材料及构配件").length).toBeGreaterThan(0);
  });
});
