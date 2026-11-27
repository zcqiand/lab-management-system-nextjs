// 接样表单增加复验方式（2026-11-11 用户裁定「增加复验」）：
// RetestMode 契约字段（none/double/original）此前接样表单不可选——只能靠种子/DB 侧
// 落值。补 select（缺省 none），提交值进 CreateSampleReceiptRequest.retestMode。
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { ReceiptFormModal } from "../../../src/features/receipts/ReceiptFormModal";
import { server } from "../../setup.dom";

const CONTRACTS = [
  {
    id: "c-1",
    contractCode: "CT-001",
    projectName: "测试项目",
    clientUnit: "委托单位A",
    status: "active",
    createdAt: "",
    updatedAt: "",
  },
] as never;

// report-names/standards/parameters 走 per-test server.use 注入（B1 后 vendor
// canned 最小集无种子面，默认 handler 返回空列表）。
// 表单 label 未与控件关联（无 htmlFor/aria），select 用位置取：0=所属合同、
// 1=报告名称；复验方式 select 自带 aria-label，可 getByLabelText。
function makeModal(onSubmit = vi.fn()) {
  return render(
    <ReceiptFormModal
      open
      mode="create"
      contracts={CONTRACTS}
      onSubmit={onSubmit}
      onCancel={() => {}}
    />,
  );
}

async function fillRequired() {
  const selects = document.querySelectorAll("select");
  fireEvent.change(selects[0]!, { target: { value: "c-1" } }); // 所属合同
  await waitFor(() => {
    const cat = selects[1] as HTMLSelectElement; // 报告名称
    expect(cat.options.length).toBeGreaterThan(1);
    fireEvent.change(cat, { target: { value: cat.options[1]!.value } });
  });
  fireEvent.change(screen.getByPlaceholderText(/WT-2024/), {
    target: { value: "WT-2026-001" },
  });
}

describe("接样表单：复验方式", () => {
  // REQ-2026-040 T5：弹窗体数据区在来源（报告名称/标准/参数）加载期间显示行内
  // 「加载中...」——表单字段（含复验方式 select）须等来源到齐后才渲染，断言改显式等待。
  it("缺省显示 无（none），可选 双倍复验 / 原样复验", async () => {
    makeModal();
    const sel = (await screen.findByLabelText("复验方式")) as HTMLSelectElement;
    expect(sel.value).toBe("none");
    const opts = [...sel.options].map((o) => o.value);
    expect(opts).toEqual(["none", "double", "original"]);
  });

  it("对话框头三钮齐全（刷新/最大化/关闭，2026-11-27 统一对话框头全量覆盖）", async () => {
    makeModal();
    expect(await screen.findByRole("button", { name: "刷新数据" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "最大化" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
  });

  it("选 双倍复验 后提交，onSubmit values.retestMode = double", async () => {
    // B1 后 report-names 无默认种子面 → per-test 注入一条，供 fillRequired 选类别
    server.use(
      http.get("*/api/report-names", () =>
        HttpResponse.json({
          items: [{ id: "RN-101", code: "RN-101", name: "水泥" }],
          total: 1,
          page: 1,
          pageSize: 200,
        }),
      ),
    );
    const onSubmit = vi.fn();
    makeModal(onSubmit);
    fireEvent.change(await screen.findByLabelText("复验方式"), {
      target: { value: "double" },
    });
    await fillRequired();
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0].retestMode).toBe("double");
  });

  it("编辑模式回填 initialValues.retestMode = original", async () => {
    render(
      <ReceiptFormModal
        open
        mode="edit"
        contracts={CONTRACTS}
        initialValues={{ retestMode: "original" } as never}
        onSubmit={vi.fn()}
        onCancel={() => {}}
      />,
    );
    expect(((await screen.findByLabelText("复验方式")) as HTMLSelectElement).value).toBe(
      "original",
    );
  });

  it("来源（报告名称/标准/参数）加载失败：合并错误条可见（role=alert），表单仍可用（REQ-2026-040 T7 R5）", async () => {
    // 现状红：三源 catch(()=>[]) 静默吞错 → 表单空渲染无任何错误指示
    //（规约 5：错误终态须显式错误条，不停在加载态、不静默降级为空表单）
    server.use(
      http.get("*/api/report-names", () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
      http.get("*/api/inspection/standards", () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
      http.get("*/api/inspection/parameters", () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    makeModal();
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    // 不阻塞表单可用：门控解除、字段照常渲染（部分来源缺失时表单仍可提交其余字段）
    expect(screen.queryByText("加载中...")).not.toBeInTheDocument();
    expect(screen.getByLabelText("复验方式")).toBeTruthy();
  });
});
