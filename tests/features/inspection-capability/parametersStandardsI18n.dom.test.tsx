// refdata-i18n Task 14 Step 3 漏网收口：parameters/standards 专属列组 i18n 接线 dom 测试。
// 首航 live tour 实付（2026-12-30）：buildColumns 只在通用 name 键（specialties/objects）
// 接了 pickI18n，parameters 列组 name/unit、standards 列组 name 仍裸基列——en 语下
// 参数页名称/单位渲染中文。本测试钉住：parameters name+unit、standards name 均经
// pickI18n 按 locale 取孪生值；缺键回退基列（不跨语言回退，specialtiesI18n 同款语义）。
// 工程设施测试，不挂业务 fn ID（refdata-i18n 是展示层设施，非新业务功能）。
import { describe, expect, beforeEach, vi, afterEach, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { DEFAULT_LOCALE, setLocale } from "@/i18n";
import { InspectionCapabilityPage } from "@/features/inspection-capability/InspectionCapabilityPage";
import { apiClient, API_ROUTES } from "@/api/legacy-client";
import { useAuthStore } from "@/state/authStore";

interface MockRow {
  code: string;
  name: string;
  nameI18n?: Record<string, string>;
  unit?: string;
  unitI18n?: Record<string, string>;
}

// IP01：name+unit 双孪生（有 en）；IP99：缺 en 键 → 回退基列
const mockParameters: MockRow[] = [
  {
    code: "IP01",
    name: "颗粒级配",
    nameI18n: { en: "particle grading" },
    unit: "毫米",
    unitI18n: { en: "mm" },
  },
  {
    code: "IP99",
    name: "未灌译文参数",
    nameI18n: { ja: "未翻訳パラメータ" },
    unit: "小时",
    unitI18n: { ja: "時間" },
  },
];

const mockStandards: MockRow[] = [
  {
    code: "GB0001",
    name: "通用硅酸盐水泥",
    nameI18n: { en: "Common Portland cement" },
  },
];

const mockObjects: MockRow[] = [
  {
    code: "OB01",
    name: "水泥",
    nameI18n: { en: "Cement" },
  },
];

// 只覆写 parameters/standards 两路由，其余放行原实现（页面加载期并行拉树/链接端点）
function mockRulesDictGet() {
  const originalGet = apiClient.get.bind(apiClient);
  return vi.spyOn(apiClient, "get").mockImplementation(((path: string, cfg?: unknown) => {
    if (path === API_ROUTES["/inspection-parameters"]) {
      return Promise.resolve({
        data: { items: mockParameters, total: mockParameters.length },
      });
    }
    if (path === API_ROUTES["/inspection-standards"]) {
      return Promise.resolve({
        data: { items: mockStandards, total: mockStandards.length },
      });
    }
    if (path === API_ROUTES["/inspection-objects"]) {
      return Promise.resolve({
        data: { items: mockObjects, total: mockObjects.length },
      });
    }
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

describe("parameters/standards 列组 i18n 接线（refdata-i18n Task 14 收口）", () => {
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

  it("parameters locale=en：name+unit 均渲染英文孪生，缺键行回退基列", async () => {
    setLocale("en");
    mockRulesDictGet();

    render(<InspectionCapabilityPage resource="parameters" />);

    expect(await screen.findByText("particle grading")).toBeTruthy();
    expect(screen.getByText("mm")).toBeTruthy();
    expect(screen.queryByText("颗粒级配")).toBeNull();
    // 缺 en 键：name 回退中文基列、unit 回退基列（不跨语言落 ja）
    expect(screen.getByText("未灌译文参数")).toBeTruthy();
    expect(screen.getByText("小时")).toBeTruthy();
  });

  it("standards locale=en：name 渲染英文孪生", async () => {
    setLocale("en");
    mockRulesDictGet();

    render(<InspectionCapabilityPage resource="standards" />);

    expect(await screen.findByText("Common Portland cement")).toBeTruthy();
    expect(screen.queryByText("通用硅酸盐水泥")).toBeNull();
  });

  it("objects locale=en：name 渲染英文孪生（Task 14 同批收口，回归钉）", async () => {
    setLocale("en");
    mockRulesDictGet();

    render(<InspectionCapabilityPage resource="objects" />);

    expect(await screen.findByText("Cement")).toBeTruthy();
    expect(screen.queryByText("水泥")).toBeNull();
  });

  it("zh-CN：基列直出（孪生列不带 zh-CN 键，天然回落）", async () => {
    mockRulesDictGet();

    render(<InspectionCapabilityPage resource="parameters" />);

    expect(await screen.findByText("颗粒级配")).toBeTruthy();
    expect(screen.getByText("毫米")).toBeTruthy();
    expect(screen.queryByText("particle grading")).toBeNull();
  });
});
