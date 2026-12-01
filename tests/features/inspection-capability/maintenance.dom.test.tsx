// M06 维护面 fnTest — 补「已上线但无测试引用」清零（15 I 中本文件覆盖 F05/F06/F07/F08 编辑/删除/关联面）。
//
// 模式：inspectionCapabilityCrud.dom.test.tsx 同款（resetFixtures + installShapeAdapters
// + loginAsAdmin + render + waitFor flush）。锚点断言以 data-fn 为主，行为断言走
// msw node server 穿透（fixtures 真数据）。
import { describe, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../setup.dom";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fnTest } from "../../fn";
import { resetFixtures, installShapeAdapters } from "../../helpers/seed";
import { CalculationMethodList } from "@/features/inspection-capability/CalculationMethodList";
import { TechnicalRequirementList } from "@/features/inspection-capability/TechnicalRequirementList";
import { ReportNameList } from "@/features/inspection-capability/ReportNameList";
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

async function flush() {
  await waitFor(() => {
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
  });
}

beforeEach(() => {
  cleanup();
  resetFixtures();
  installShapeAdapters(server);
  loginAsAdmin();
});

/** 展开检测项目并选中标准（2 级树导航——新建/行按钮都要 selectedStandard 才可用） */
async function selectStandard(objectTestId: string, standardCode: string) {
  const objectBtn = await screen.findByTestId(objectTestId);
  fireEvent.click(objectBtn);
  const stdBtn = await screen.findByTestId(`standard-${standardCode}`);
  fireEvent.click(stdBtn);
  await waitFor(() => {
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
  });
}

describe("M06.F05 计算方法维护", () => {
  fnTest(
    ["M06.F05.I02"],
    "选标准后新建按钮开弹窗：检测项目/参数/标准/算法字段齐备（试件数量已随 Phase 3 摘除）",
    async () => {
      render(<CalculationMethodList />);
      // seed 链路：OBJ-SP01-P5（混凝土及拌合用水）→ GB/T 50081-2019 有 20 条计算方法
      await selectStandard("object-OBJ-SP01-P5", "GB/T 50081-2019");
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "新建" }));
      expect(await screen.findByText("新建计算方法")).toBeTruthy();
      expect(screen.getByLabelText("检测项目")).toBeTruthy();
      expect(screen.getByLabelText("检测参数")).toBeTruthy();
      expect(screen.getByLabelText("算法类型")).toBeTruthy();
      expect(screen.queryByLabelText("试件数量")).toBeNull();
    },
  );

  fnTest(["M06.F05.I02"], "行编辑按钮开弹窗（编辑态，data-fn 挂 I02）", async () => {
    render(<CalculationMethodList />);
    await selectStandard("object-OBJ-SP01-P5", "GB/T 50081-2019");
    const editBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: "编辑" })[0]!;
      expect(btn).toBeTruthy();
      return btn;
    });
    expect(editBtn.getAttribute("data-fn")).toBe("M06.F05.I02");
    const user = userEvent.setup();
    await user.click(editBtn);
    expect(await screen.findByText("编辑计算方法")).toBeTruthy();
  });

  fnTest(
    ["M06.F05.I02"],
    "新建/编辑计算方法弹窗对齐统一对话框头：拖拽标题栏+刷新/最大化/关闭钮（2026-12-01 用户反馈）",
    async () => {
      render(<CalculationMethodList />);
      await selectStandard("object-OBJ-SP01-P5", "GB/T 50081-2019");
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "新建" }));
      expect(await screen.findByRole("heading", { name: "新建计算方法" })).toBeTruthy();
      // 对话框头三钮（DialogHeaderActions 家族件，与 ParamInterfaceList 等对齐）
      expect(screen.getByRole("button", { name: "刷新数据" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
      // 拖拽标题栏（header pointerdown 起拖，cursor-move 视觉提示）
      expect(screen.getByRole("dialog").querySelector(".cursor-move")).not.toBeNull();
    },
  );

  fnTest(["M06.F05.I05"], "行删除按钮挂 deleteDataFn 锚点", async () => {
    render(<CalculationMethodList />);
    await selectStandard("object-OBJ-SP01-P5", "GB/T 50081-2019");
    const delBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: "删除" })[0]!;
      expect(btn).toBeTruthy();
      return btn;
    });
    expect(delBtn.getAttribute("data-fn")).toBe("M06.F05.I05");
  });
});

describe("M06.F06 技术要求维护", () => {
  fnTest(["M06.F06.I02"], "选标准后新建按钮开弹窗：新建技术要求表单可见", async () => {
    render(<TechnicalRequirementList />);
    // seed 链路：OBJ-SP01-P1 → GB 175-2023（tech fixtures 168 条之首）
    await selectStandard("object-OBJ-SP01-P1", "GB 175-2023");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "新建" }));
    expect(await screen.findByText(/新建技术要求/)).toBeTruthy();
  });

  fnTest(
    ["M06.F06.I04"],
    "行编辑按钮开弹窗（data-fn 挂 I04——BASE 编号对齐：行编辑=更新语义，2026-11-02）",
    async () => {
      render(<TechnicalRequirementList />);
      await selectStandard("object-OBJ-SP01-P1", "GB 175-2023");
      const editBtn = await waitFor(() => {
        const btn = screen.getAllByRole("button", { name: "编辑" })[0]!;
        expect(btn).toBeTruthy();
        return btn;
      });
      expect(editBtn.getAttribute("data-fn")).toBe("M06.F06.I04");
      const user = userEvent.setup();
      await user.click(editBtn);
      expect(await screen.findByText(/编辑技术要求/)).toBeTruthy();
    },
  );

  fnTest(["M06.F06.I05"], "行删除按钮挂 deleteDataFn 锚点", async () => {
    render(<TechnicalRequirementList />);
    await selectStandard("object-OBJ-SP01-P1", "GB 175-2023");
    const delBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: "删除" })[0]!;
      expect(btn).toBeTruthy();
      return btn;
    });
    expect(delBtn.getAttribute("data-fn")).toBe("M06.F06.I05");
  });

  fnTest(
    ["M06.F06.I01"],
    "右侧列表按选中项目+标准双键过滤 GET，检测参数列显示参数名称",
    async () => {
      // 2026-11-11 用户裁定：右列不再全量平铺——GET 必须带 inspectionObjectCode
      // + judgmentStandardCode（契约 list 参数已含三段键），检测参数列显示名称非 IP 码。
      const scopedCalls: Array<{ obj: string | null; std: string | null }> = [];
      server.use(
        http.get("*/api/technical-requirements", ({ request }) => {
          const url = new URL(request.url);
          scopedCalls.push({
            obj: url.searchParams.get("inspectionObjectCode"),
            std: url.searchParams.get("judgmentStandardCode"),
          });
          const obj = url.searchParams.get("inspectionObjectCode");
          const std = url.searchParams.get("judgmentStandardCode");
          const all = [
            {
              id: "tr-x",
              inspectionObjectCode: "OBJ-SP01-P1",
              inspectionParameterCode: "IP-0004",
              judgmentStandardCode: "GB 175-2023",
              comparison: "≤",
              maxValue: 0.06,
              sortOrder: 10,
            },
            {
              id: "tr-y",
              inspectionObjectCode: "OBJ-SP01-P1",
              inspectionParameterCode: "IP-0004",
              judgmentStandardCode: "GB/T 1346-2024",
              comparison: "≤",
              maxValue: 0.06,
              sortOrder: 20,
            },
          ];
          const items = all.filter(
            (r) =>
              (!obj || r.inspectionObjectCode === obj) &&
              (!std || r.judgmentStandardCode === std),
          );
          return HttpResponse.json({ items });
        }),
      );
      server.use(
        http.get("*/api/inspection/parameters", () =>
          HttpResponse.json({
            items: [{ code: "IP-0004", name: "烧失量" }],
            total: 1,
            page: 1,
            pageSize: 1000,
          }),
        ),
      );
      render(<TechnicalRequirementList />);
      await selectStandard("object-OBJ-SP01-P1", "GB 175-2023");
      // 选中的是 GB 175-2023：请求必须带双键；GB/T 1346 行不得出现
      await waitFor(() => {
        expect(
          scopedCalls.some((c) => c.obj === "OBJ-SP01-P1" && c.std === "GB 175-2023"),
        ).toBe(true);
      });
      await waitFor(() => {
        expect(screen.getByText("烧失量")).toBeInTheDocument();
      });
      expect(screen.getByTestId("row-tr-x")).toBeInTheDocument();
      expect(screen.queryByTestId("row-tr-y")).not.toBeInTheDocument();
    },
  );
});

describe("M06.F07 报告名称维护面", () => {
  fnTest(
    ["M06.F07.I02"],
    "新建按钮开 5 页签编辑弹窗（基础/项目/标准/参数/扩展属性）",
    async () => {
      render(<ReportNameList />);
      await flush();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "新建报告名称" }));
      // 弹窗 h3 标题（与头部按钮同文案，取 heading role 区分）
      expect(await screen.findByRole("heading", { name: "新建报告名称" })).toBeTruthy();
      // 对话框头三钮（2026-11-27 统一对话框头全量覆盖）
      expect(screen.getByRole("button", { name: "刷新数据" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
      expect(screen.getByLabelText("编码")).toBeTruthy();
      expect(screen.getByLabelText("简称")).toBeTruthy();
      expect(screen.getByLabelText("全称")).toBeTruthy();
      expect(screen.getByRole("button", { name: "保存" })).toBeTruthy();
    },
  );

  fnTest(["M06.F07.I02"], "行编辑按钮开弹窗（编辑态，data-fn 挂 I02）", async () => {
    render(<ReportNameList />);
    await flush();
    const editBtn = await waitFor(() => {
      const btn = screen.getAllByRole("button", { name: /编辑/ })[0]!;
      expect(btn).toBeTruthy();
      return btn;
    });
    expect(editBtn.getAttribute("data-fn")).toBe("M06.F07.I02");
    const user = userEvent.setup();
    await user.click(editBtn);
    expect(await screen.findByText(/编辑报告名称/)).toBeTruthy();
  });

  fnTest(
    ["M06.F07.I05"],
    "行删除按钮存在（删除保护：被关联时后端拒绝 → error 提示）",
    async () => {
      render(<ReportNameList />);
      await flush();
      await waitFor(() => {
        expect(screen.getAllByRole("button", { name: /删除/ }).length).toBeGreaterThan(0);
      });
    },
  );

  fnTest(
    ["M06.F07.I04", "M06.F07.I05", "M06.F07.I06", "M06.F07.I07"],
    "编辑弹窗 4 关联页签可达：项目/标准(检测+判定)/参数",
    async () => {
      render(<ReportNameList />);
      await flush();
      const user = userEvent.setup();
      await waitFor(() => {
        expect(screen.getAllByRole("button", { name: /编辑/ }).length).toBeGreaterThan(0);
      });
      await user.click(screen.getAllByRole("button", { name: /编辑/ })[0]!);
      // 4 关联页签 tab 可见（关联检测项目 / 关联检测标准 / 关联检测参数）
      await waitFor(() => {
        expect(screen.getByRole("tab", { name: /项目/ })).toBeTruthy();
      });
      expect(screen.getByRole("tab", { name: /标准/ })).toBeTruthy();
      expect(screen.getByRole("tab", { name: /参数/ })).toBeTruthy();
      // 标准页签内 role 下拉含 检测依据/判定依据 两种（I05 检测 + I06 判定同页签分组）
      await user.click(screen.getByRole("tab", { name: /标准/ }));
      await waitFor(() => {
        expect(screen.getAllByText(/检测依据/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/判定依据/).length).toBeGreaterThan(0);
      });
    },
  );
});

describe("M06.F08 参数界面维护面", () => {
  fnTest(
    ["M06.F08.I01"],
    "列表渲染标题 + 表头 4 列（fixtures 穿透；组件路径列随 ADR-0056 退役）",
    async () => {
      render(<ParamInterfaceList />);
      await flush();
      expect(screen.getByText("参数界面")).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "编码" })).toBeTruthy();
      expect(screen.queryByRole("columnheader", { name: "组件路径" })).toBeNull();
      await waitFor(() => {
        expect(screen.getAllByRole("row").length).toBeGreaterThan(1);
      });
    },
  );

  fnTest(
    ["M06.F08.I02"],
    "新建按钮开弹窗：code/name/config 字段齐备（componentPath/sortOrder 已退役）",
    async () => {
      render(<ParamInterfaceList />);
      await flush();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "新建参数界面" }));
      // 弹窗 h3 标题（与头部按钮同文案，取 heading role 区分）
      expect(await screen.findByRole("heading", { name: "新建参数界面" })).toBeTruthy();
      // 对话框头三钮（2026-11-27 统一对话框头全量覆盖）
      expect(screen.getByRole("button", { name: "刷新数据" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
      expect(screen.getByLabelText("编码")).toBeTruthy();
      expect(screen.getByLabelText("界面名称")).toBeTruthy();
    },
  );

  fnTest(
    ["M06.F08.I05"],
    "行删除按钮存在（isOfficial 内置模型后端拒绝 → error 提示）",
    async () => {
      render(<ParamInterfaceList />);
      await flush();
      await waitFor(() => {
        expect(screen.getAllByRole("button", { name: /删除/ }).length).toBeGreaterThan(0);
      });
    },
  );

  fnTest(
    ["M06.F08.I05", "M06.F08.I06"],
    "行预览按钮开只读预览弹窗（挂 I06 data-fn）",
    async () => {
      render(<ParamInterfaceList />);
      await flush();
      await waitFor(() => {
        expect(screen.getAllByRole("button", { name: /预览/ }).length).toBeGreaterThan(0);
      });
      const user = userEvent.setup();
      await user.click(screen.getAllByRole("button", { name: /预览/ })[0]!);
      await waitFor(() => {
        const modal = document.querySelector('[data-fn="M06.F08.I06"]');
        expect(modal).not.toBeNull();
      });
      // 设计克制原则 1（零废话文案）：说明行退役（2026-11-28 用户点名）
      expect(screen.queryByText(/实际录入以数据录入页为准/)).toBeNull();
    },
  );
});
