// refdata-i18n en 残留收口②：合同列表业务孪生列接线 dom 测试。
// 五语 tour 截图实付（2026-12-30）：contracts 页 projectName/clientUnit 裸基列
// 渲染（DB project_name_i18n/client_unit_i18n/witness_i18n 已有 en 数据）。
// 本测试钉住：三列均经 pickI18n 按 locale 取孪生值，缺键回退基列。
// 工程设施测试，不挂业务 fn ID。网络全 mock（msw node server），不连真后端。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../setup.dom";
import { setLocale, DEFAULT_LOCALE } from "@/i18n";

vi.setConfig({ testTimeout: 60_000 });

// 动态 import 页面组件（i18n setLocale 在 render 前生效即可）
import ContractsPage from "@/app/(console)/contracts/page";

function mountWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const contractRow = {
  id: "c-1",
  tenantId: "t-test",
  contractCode: "HT-2026-001",
  clientUnit: "委托单位甲",
  projectName: "工程项目甲",
  projectLocationI18n: undefined,
  constructionUnit: "施工单位甲",
  witnessUnit: "见证单位甲",
  witness: "见证人甲",
  clientUnitI18n: { en: "Client Unit A" },
  projectNameI18n: { en: "Project A" },
  witnessI18n: { en: "Witness A" },
  status: "active" as const,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("合同列表孪生列接线（refdata-i18n en 残留收口②）", () => {
  beforeEach(() => {
    cleanup();
    server.use(
      http.get("*/api/contracts", () =>
        HttpResponse.json({ items: [contractRow], total: 1 }),
      ),
      // 专项下拉源软降级：空选项不拦主列表
      http.get("*/api/inspection/specialties", () => HttpResponse.json({ items: [] })),
    );
  });

  afterEach(() => {
    cleanup();
    setLocale(DEFAULT_LOCALE);
  });

  it("locale=en：projectName/clientUnit/witness 渲染英文孪生", async () => {
    setLocale("en");
    mountWithQuery(<ContractsPage />);

    expect(await screen.findByText("Project A")).toBeTruthy();
    expect(screen.getByText("Client Unit A")).toBeTruthy();
    expect(screen.getByText("Witness A")).toBeTruthy();
    expect(screen.queryByText("工程项目甲")).toBeNull();
    expect(screen.queryByText("委托单位甲")).toBeNull();
  });

  it("zh-CN：基列直出（孪生无 zh-CN 键天然回落）", async () => {
    setLocale("zh-CN");
    mountWithQuery(<ContractsPage />);

    expect(await screen.findByText("工程项目甲")).toBeTruthy();
    expect(screen.getByText("委托单位甲")).toBeTruthy();
    expect(screen.queryByText("Project A")).toBeNull();
  });
});
