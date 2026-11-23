// 记录复现卡（R3 spec 2026-11-23 G3）：ReceiptDetail 记录行「公式复现」展开动作
// → GET /api/calc/records/{recordId}（同源代理 → rules），只读四段展示
// strengths/mean/errors/verdict，不落库。404 CALC_METHOD_NOT_FOUND →
// 「该记录无适用计算方法」；502/网络错 → 「计算服务不可达」。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { afterEach, beforeEach, describe, expect, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { fnTest } from "../../fn";
import { CalcReproductionCard } from "@/features/calc/CalcReproductionCard";

const fetchMock = vi.fn();

const jsonRes = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });

beforeEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("记录复现卡", () => {
  fnTest(["M06.F10.I02"], "展开 → 请求记录复现接口并只读展示复算均值与判定", async () => {
    fetchMock.mockResolvedValue(
      jsonRes(200, {
        strengths: [1.5],
        mean: 1.5,
        errors: [],
        verdict: "合格",
      }),
    );
    const { container, getByRole } = render(<CalcReproductionCard recordId="r1" />);
    fireEvent.click(getByRole("button", { name: "公式复现" }));
    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    expect(String(fetchMock.mock.calls[0]![0])).toContain("/api/calc/records/r1");
    await waitFor(
      () => {
        expect(container.textContent).toContain("1.5");
        expect(container.textContent).toContain("合格");
      },
      { timeout: 2000 },
    );
  });

  fnTest(
    ["M06.F10.I02"],
    "404 CALC_METHOD_NOT_FOUND → 显该记录无适用计算方法",
    async () => {
      fetchMock.mockResolvedValue(
        jsonRes(404, { code: "CALC_METHOD_NOT_FOUND", message: "no method" }),
      );
      const { container, getByRole } = render(<CalcReproductionCard recordId="r2" />);
      fireEvent.click(getByRole("button", { name: "公式复现" }));
      await waitFor(
        () => {
          expect(container.textContent).toContain("该记录无适用计算方法");
        },
        { timeout: 2000 },
      );
    },
  );

  fnTest(["M06.F10.I02"], "502/网络错 → 显计算服务不可达", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const { container, getByRole } = render(<CalcReproductionCard recordId="r3" />);
    fireEvent.click(getByRole("button", { name: "公式复现" }));
    await waitFor(
      () => {
        expect(container.textContent).toContain("计算服务不可达");
      },
      { timeout: 2000 },
    );
  });
});
