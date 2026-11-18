// 参数界面作用域批（2026-11-19 用户两则，各带截图）：
// ①「增加检测标准，报告名称」——编辑参数界面弹窗「关联检测参数」页签的添加行
//   增 检测标准/报告名称 两个作用域选择器（主表源下拉、可空=通用）。契约
//   ParamInterfaceLink 本就有 reportNameCode?/inspectionStandardCode? 两列
//   （解析端三档特异性 ADR-0056 在案），缺的只是录入 UI；
// ②「增加关联报告和关联标准列」——参数界面列表加两列，聚合该界面的 link
//   作用域（有作用域 → 解析主表名称；link 全通用 → 「通用」；无关联 → 「-」）。
// 契约锚：ParamInterfacesUnlinkParamInterfaceBody 仅双键——remove 永不带作用域；
// add 时空作用域必须 omit（空串键会让通用 link 变成「绑定空码」）。
// 种子同形锚：现行 36 links 中 14 条 report 作用域、0 条 standard 作用域。
import { describe, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fnTest } from "../../fn";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { ParamInterfaceList } from "@/features/inspection-capability/ParamInterfaceList";
import { useAuthStore } from "@/state/authStore";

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

const RN = { code: "RN-102-1", name: "钢筋力学性能" };
const STD = { code: "GB/T 228.1-2021", name: "金属拉伸试验" };
const OBJ = { code: "OBJ-T1", name: "钢筋" };
const PARAMS = [
  { code: "IP-9001", name: "屈服强度", unit: "MPa" },
  { code: "IP-9002", name: "密度", unit: "g/cm3" },
];
const IFACES = [
  { code: "rebar-mech-yield", name: "屈服强度录入卡", version: 1 },
  { code: "cement-compress", name: "水泥抗压录入卡", version: 1 },
];
const LINKS = [
  {
    paramInterfaceCode: "rebar-mech-yield",
    inspectionParameterCode: "IP-9001",
    reportNameCode: "RN-102-1",
    inspectionStandardCode: "GB/T 228.1-2021",
  },
  { paramInterfaceCode: "cement-compress", inspectionParameterCode: "IP-9002" },
];

const ok = (items: unknown[]) =>
  HttpResponse.json({ items, total: items.length, page: 1, pageSize: 1000 });

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  loginAsAdmin();
});

describe("参数界面列表两列（关联标准/关联报告）", () => {
  beforeEach(() => {
    server.use(
      http.get("*/api/param-interfaces", () => ok(IFACES)),
      http.get("*/api/param-interfaces/links", () => ok(LINKS)),
      http.get("*/api/inspection/parameters", () => ok(PARAMS)),
      http.get("*/api/inspection/standards", () => ok([STD])),
      http.get("*/api/report-names", () => ok([RN])),
    );
  });

  fnTest(
    ["M06.F08.I01"],
    "表头含 关联标准/关联报告 两列；作用域行解析主表名称，全通用行显示「通用」",
    async () => {
      render(<ParamInterfaceList />);
      await waitFor(() => {
        expect(screen.getByRole("columnheader", { name: "关联标准" })).toBeTruthy();
      });
      expect(screen.getByRole("columnheader", { name: "关联报告" })).toBeTruthy();

      // rebar-mech-yield：link 双作用域 → 两列各解析主表名称
      const scopedRow = screen.getByRole("row", { name: /rebar-mech-yield/ });
      expect(within(scopedRow).getByText("钢筋力学性能")).toBeTruthy();
      expect(within(scopedRow).getByText("金属拉伸试验")).toBeTruthy();

      // cement-compress：link 无任何作用域 → 两列各显示「通用」
      const genericRow = screen.getByRole("row", { name: /cement-compress/ });
      expect(within(genericRow).getAllByText("通用").length).toBe(2);
    },
  );
});

describe("编辑弹窗「关联检测参数」页签作用域选择器", () => {
  let addBodies: unknown[] = [];
  let deleteBodies: unknown[] = [];

  beforeEach(() => {
    addBodies = [];
    deleteBodies = [];
    server.use(
      http.get("*/api/param-interfaces", () => ok(IFACES)),
      http.get("*/api/param-interfaces/links", () => ok(LINKS)),
      http.get("*/api/inspection/parameters", () => ok(PARAMS)),
      http.get("*/api/inspection/standards", () => ok([STD])),
      http.get("*/api/report-names", () => ok([RN])),
      http.get("*/api/inspection/objects", () => ok([OBJ])),
      http.get("*/api/inspection/links/object-parameter", ({ request }) => {
        const obj = new URL(request.url).searchParams.get("inspectionObjectCode");
        return ok(
          obj === "OBJ-T1"
            ? [{ inspectionObjectCode: "OBJ-T1", inspectionParameterCode: "IP-9001" }]
            : [],
        );
      }),
      http.post("*/api/param-interfaces/links", async ({ request }) => {
        addBodies.push(await request.json());
        return new HttpResponse(null, { status: 200 });
      }),
      http.delete("*/api/param-interfaces/links", async ({ request }) => {
        deleteBodies.push(await request.json());
        return new HttpResponse(null, { status: 200 });
      }),
    );
  });

  async function openParametersTab() {
    render(<ParamInterfaceList />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "编辑 rebar-mech-yield" })).toBeTruthy();
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "编辑 rebar-mech-yield" }));
    await user.click(screen.getByRole("tab", { name: "关联检测参数" }));
    await waitFor(() => {
      expect(screen.getByLabelText("检测标准")).toBeTruthy();
    });
    return user;
  }

  fnTest(
    ["M06.F08.I04"],
    "添加行含 检测标准/报告名称 两个主表源下拉（选项为标准/报告名称）",
    async () => {
      await openParametersTab();
      const stdSel = screen.getByLabelText("检测标准") as HTMLSelectElement;
      const rnSel = screen.getByLabelText("报告名称") as HTMLSelectElement;
      const stdTexts = [...stdSel.options].map((o) => o.textContent);
      const rnTexts = [...rnSel.options].map((o) => o.textContent);
      expect(stdTexts.some((t) => t?.includes("金属拉伸试验"))).toBe(true);
      expect(rnTexts.some((t) => t?.includes("钢筋力学性能"))).toBe(true);
    },
  );

  fnTest(["M06.F08.I04"], "关联行显示作用域（报告名称/检测标准解析名称）", async () => {
    await openParametersTab();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "移除 IP-9001" })).toBeTruthy();
    });
    const row = screen
      .getByRole("button", { name: "移除 IP-9001" })
      .closest("li") as HTMLElement;
    expect(row.textContent).toContain("报告名称: 钢筋力学性能");
    expect(row.textContent).toContain("检测标准: 金属拉伸试验");
  });

  fnTest(
    ["M06.F08.I04"],
    "带作用域添加：POST body 四键（双码+双作用域，空作用域 omit）",
    async () => {
      const user = await openParametersTab();
      await user.selectOptions(screen.getByLabelText("选择检测项目"), "OBJ-T1");
      await waitFor(() => {
        expect((screen.getByLabelText("检测参数") as HTMLSelectElement).disabled).toBe(
          false,
        );
      });
      await user.selectOptions(screen.getByLabelText("检测参数"), "IP-9001");
      await user.selectOptions(screen.getByLabelText("检测标准"), STD.code);
      await user.selectOptions(screen.getByLabelText("报告名称"), RN.code);
      await user.click(screen.getByRole("button", { name: "添加" }));
      await waitFor(() => {
        expect(addBodies).toEqual([
          {
            paramInterfaceCode: "rebar-mech-yield",
            inspectionParameterCode: "IP-9001",
            inspectionStandardCode: STD.code,
            reportNameCode: RN.code,
          },
        ]);
      });
    },
  );

  fnTest(
    ["M06.F08.I04"],
    "作用域留空添加：POST body 仅双码（空串键不得混入——通用 link 语义）",
    async () => {
      const user = await openParametersTab();
      await user.selectOptions(screen.getByLabelText("选择检测项目"), "OBJ-T1");
      await waitFor(() => {
        expect((screen.getByLabelText("检测参数") as HTMLSelectElement).disabled).toBe(
          false,
        );
      });
      await user.selectOptions(screen.getByLabelText("检测参数"), "IP-9001");
      await user.click(screen.getByRole("button", { name: "添加" }));
      await waitFor(() => {
        expect(addBodies).toEqual([
          {
            paramInterfaceCode: "rebar-mech-yield",
            inspectionParameterCode: "IP-9001",
          },
        ]);
      });
    },
  );

  fnTest(
    ["M06.F08.I04"],
    "移除走双键契约：DELETE body 不带作用域键（ParamInterfacesUnlinkParamInterfaceBody）",
    async () => {
      const user = await openParametersTab();
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "移除 IP-9001" })).toBeTruthy();
      });
      await user.click(screen.getByRole("button", { name: "移除 IP-9001" }));
      await waitFor(() => {
        expect(deleteBodies).toEqual([
          {
            paramInterfaceCode: "rebar-mech-yield",
            inspectionParameterCode: "IP-9001",
          },
        ]);
      });
    },
  );
});
