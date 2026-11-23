"use client";
// R3（spec 2026-11-23 G3）：记录复现卡——GET /api/calc/records/{recordId}
// （同源代理 → rules I02），ReceiptDetail 记录行「公式复现」展开动作消费。
// 只读四段展示（逐组值/均值/错误/判定），不落库；404 CALC_METHOD_NOT_FOUND →
// 「该记录无适用计算方法」，502/网络错 → 「计算服务不可达」（禁兜本地旧值）。
import { useState } from "react";

import { getToken } from "@/api/backend-config";
import { ApiError, apiRequest } from "@/api/http-client";
import type { CalcEvaluationResult } from "@/api/endpoints/model/calcEvaluationResult";

const NOT_FOUND_MSG = "该记录无适用计算方法";
const UNREACHABLE = "计算服务不可达";

export function CalcReproductionCard({ recordId }: { recordId: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<CalcEvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setPending(true);
    setError(null);
    setData(null);
    apiRequest<CalcEvaluationResult>(
      `/api/calc/records/${encodeURIComponent(recordId)}`,
      {},
      getToken(),
    )
      .then((res) => {
        setData(res);
        setPending(false);
      })
      .catch((e: unknown) => {
        setError(e instanceof ApiError && e.status === 404 ? NOT_FOUND_MSG : UNREACHABLE);
        setPending(false);
      });
  };

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={toggle}
        className="text-xs text-blue-600 hover:underline"
        aria-expanded={open}
      >
        {open ? "收起公式复现" : "公式复现"}
      </button>
      {open && (
        <div className="mt-1 text-xs text-gray-600 bg-gray-50 rounded p-2 space-y-1">
          {pending && <div>复现中…</div>}
          {error && <div className="text-red-500">{error}</div>}
          {data && (
            <>
              <div>
                逐组值：
                <span className="font-medium text-gray-900">
                  {data.strengths.map((v) => (v === null ? "—" : String(v))).join("、") ||
                    "—"}
                </span>
              </div>
              <div>
                均值：
                <span className="font-medium text-gray-900">
                  {data.mean === null ? "—" : String(data.mean)}
                </span>
              </div>
              <div>
                错误：
                {data.errors.length > 0 ? (
                  <span className="text-red-500">
                    {data.errors.map((e) => e.message).join("；")}
                  </span>
                ) : (
                  "无"
                )}
              </div>
              <div>
                判定：
                <span className="font-medium text-gray-900">{data.verdict || "—"}</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
