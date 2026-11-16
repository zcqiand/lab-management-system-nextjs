// REQ-2026-040 T5 reportNameInterface hook loading 透出——行为标准见
// output/lab-management-system-shared/docs/requirements/REQ-2026-040-loading-state.md §3：
// hook 透出 loading 字段（T6 消费），消费方据以门控、禁静默空渲染。
// 工程设施测试：不挂 fn ID（fn.ts 纪律）。
import { describe, it, expect } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useReportNameInterfaces } from "@/features/data-entry/models/reportNameInterface";

describe("useReportNameInterfaces loading 透出（REQ-2026-040 T5）", () => {
  it("初始 loading=true，源落定后 loading=false", async () => {
    const { result } = renderHook(() => useReportNameInterfaces());
    expect(result.current.loading).toBe(true); // 现状红：无 loading 字段（undefined）
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
  });
});
