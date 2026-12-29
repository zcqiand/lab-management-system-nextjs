// refdata-i18n Task 5 Step 3：specialties 页 nameI18n 展示接线 dom 测试。
// mock 响应带 nameI18n（一行有 en、一行缺 en 键）+ locale=en：
// 有 en 的行渲染英文；缺键行回退渲染中文基列（不跨语言回退）。
// 工程设施测试，不挂业务 fn ID（refdata-i18n 是展示层设施，非新业务功能）。
import { describe, expect, beforeEach, vi, afterEach, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { server } from "../../setup.dom";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { DEFAULT_LOCALE, setLocale } from "@/i18n";
import { InspectionCapabilityPage } from "@/features/inspection-capability/InspectionCapabilityPage";
import { apiClient, API_ROUTES } from "@/api/legacy-client";
import { useAuthStore } from "@/state/authStore";

interface MockSpecialty {
  code: string;
  name: string;
  nameI18n?: Record<string, string>;
  enabled?: boolean;
}

// SP01：基行有 en 孪生；SP99：i18n 只有 ja（缺 en 键 → 回退中文基列，不跨语言回退）
const mockSpecialties: MockSpecialty[] = [
  {
    code: "SP01",
    name: "建筑材料及构配件",
    nameI18n: { en: "Construction materials and components" },
    enabled: true,
  },
  {
    code: "SP99",
    name: "未灌译文专项",
    nameI18n: { ja: "未翻訳専攻" },
    enabled: true,
  },
];

// 只覆写 specialties 路由，其余放行原实现（页面加载期可能并行拉其它端点）
function mockSpecialtiesGet() {
  const originalGet = apiClient.get.bind(apiClient);
  return vi.spyOn(apiClient, "get").mockImplementation(((path: string, cfg?: unknown) => {
    if (path === API_ROUTES["/inspection-specialties"]) {
      return Promise.resolve({
        data: { items: mockSpecialties, total: mockSpecialties.length },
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

describe("specialties 页 nameI18n 展示接线（refdata-i18n Task 5）", () => {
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

  it("locale=en：有 en 孪生的行渲染英文，缺 en 键的行渲染中文基列", async () => {
    setLocale("en");
    mockSpecialtiesGet();

    render(<InspectionCapabilityPage resource="specialties" />);

    // 有 en 孪生：英文出列，中文基列不出
    expect(await screen.findByText("Construction materials and components")).toBeTruthy();
    expect(screen.queryByText("建筑材料及构配件")).toBeNull();
    // 缺 en 键：回退中文基列（不跨语言落 ja）
    expect(screen.getByText("未灌译文专项")).toBeTruthy();
    expect(screen.queryByText("未翻訳専攻")).toBeNull();
  });

  it("zh-CN：基列直出（nameI18n 不带 zh-CN 键，天然回落）", async () => {
    mockSpecialtiesGet();

    render(<InspectionCapabilityPage resource="specialties" />);

    expect(await screen.findByText("建筑材料及构配件")).toBeTruthy();
    expect(screen.queryByText("Construction materials and components")).toBeNull();
  });
});
