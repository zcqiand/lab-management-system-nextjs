// AssociationManager「/inspection-standard-parameters」junction 注册回归测试——
// bug（live 截图实报）：JUNCTION_API 缺该键 → 编辑检测标准「关联检测参数」
// 页签红条「未知关联端点：/inspection-standard-parameters」，关联面整体不可用。
// 模式：本目录既有 dom 测试同款（msw node server + server.use 覆盖端点 +
// render + waitFor flush）；直接渲染 AssociationManager（modal 内该页签同款
// props，省略 prefilter——junction 三函数接线是本测对象）。
import { describe, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fnTest } from "../../fn";
import { AssociationManager } from "@/features/inspection-capability/AssociationManager";

const STD = "GB 175-2023";
const PARAM = "IP-0001";

let listStdCodes: Array<string | null> = [];
let addBodies: unknown[] = [];
let removeBodies: unknown[] = [];

beforeEach(() => {
  cleanup();
  listStdCodes = [];
  addBodies = [];
  removeBodies = [];
  server.use(
    http.get("*/api/inspection/links/standard-parameter", ({ request }) => {
      const url = new URL(request.url);
      listStdCodes.push(url.searchParams.get("inspectionStandardCode"));
      const std = url.searchParams.get("inspectionStandardCode");
      return HttpResponse.json({
        items:
          std === STD
            ? [{ inspectionStandardCode: STD, inspectionParameterCode: PARAM }]
            : [],
      });
    }),
    http.post("*/api/inspection/links/standard-parameter", async ({ request }) => {
      addBodies.push(await request.json());
      return new HttpResponse(null, { status: 200 });
    }),
    http.delete("*/api/inspection/links/standard-parameter", async ({ request }) => {
      removeBodies.push(await request.json());
      return new HttpResponse(null, { status: 200 });
    }),
    http.get("*/api/inspection/parameters", () =>
      HttpResponse.json({
        items: [{ code: PARAM, name: "密度", unit: "g/cm3" }],
        total: 1,
        page: 1,
        pageSize: 1000,
      }),
    ),
  );
});

function renderStdParamManager() {
  render(
    <AssociationManager
      ariaLabel="关联检测参数"
      endpoint="/inspection-standard-parameters"
      parentParam="inspectionStandardCode"
      parentCode={STD}
      targetLabel="检测参数"
      targetEndpoint="/inspection-parameters"
      targetParam="inspectionParameterCode"
      targetValueKey="code"
      targetTextKey="name"
    />,
  );
}

describe("AssociationManager /inspection-standard-parameters junction 注册", () => {
  fnTest(
    ["M06.F04.I04"],
    "标准↔参数页签不报未知关联端点，list 按标准码过滤加载",
    async () => {
      renderStdParamManager();
      await waitFor(() => {
        expect(listStdCodes).toContain(STD);
      });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText(/未知关联端点/)).toBeNull();
      expect(screen.queryByText("暂无关联")).toBeNull();
      expect(screen.getByRole("button", { name: `移除 ${PARAM}` })).toBeTruthy();
    },
  );

  fnTest(["M06.F04.I04"], "添加走 linkStandardParameter（POST body 双码）", async () => {
    renderStdParamManager();
    await waitFor(() => {
      expect(listStdCodes.length).toBeGreaterThan(0);
    });
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("检测参数"), PARAM);
    await user.click(screen.getByRole("button", { name: "添加" }));
    await waitFor(() => {
      expect(addBodies).toEqual([
        { inspectionStandardCode: STD, inspectionParameterCode: PARAM },
      ]);
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  fnTest(
    ["M06.F04.I04"],
    "移除走 unlinkStandardParameter（DELETE body 双码）",
    async () => {
      renderStdParamManager();
      await waitFor(() => {
        expect(screen.getByRole("button", { name: `移除 ${PARAM}` })).toBeTruthy();
      });
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: `移除 ${PARAM}` }));
      await waitFor(() => {
        expect(removeBodies).toEqual([
          { inspectionStandardCode: STD, inspectionParameterCode: PARAM },
        ]);
      });
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );
});
