"use client";
// R3（spec 2026-11-23 G3）：记录复现卡——GET /api/calc/records/{recordId}
// （同源代理 → rules I02），ReceiptDetail 记录行「公式复现」展开动作消费。
// 只读四段展示（逐组值/均值/错误/判定），不落库；404 CALC_METHOD_NOT_FOUND →
// 「该记录无适用计算方法」，502/网络错 → 「计算服务不可达」（禁兜本地旧值）。
import { useState } from "react";

import { getToken } from "@/api/backend-config";
import { ApiError, apiRequest } from "@/api/http-client";
import type { CalcEvaluationResult } from "@/api/endpoints/model/calcEvaluationResult";
import { useI18n } from "@/i18n/use-i18n";
import { dictVerdict } from "@/i18n/dict-verdict";

const NOT_FOUND_MSG = "calc.notFound";
const UNREACHABLE = "calc.unreachable";

export function CalcReproductionCard({ recordId }: { recordId: string }) {
  const { t, locale } = useI18n();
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
        {open ? t("calc.collapse") : t("calc.expand")}
      </button>
      {open && (
        <div className="mt-1 text-xs text-gray-600 bg-gray-50 rounded p-2 space-y-1">
          {pending && <div>{t("calc.pending")}</div>}
          {error && <div className="text-red-500">{t(error)}</div>}
          {data && (
            <>
              <div>
                {t("calc.strengths")}
                <span className="font-medium text-gray-900">
                  {data.strengths.map((v) => (v === null ? "—" : String(v))).join("、") ||
                    "—"}
                </span>
              </div>
              <div>
                {t("calc.mean")}
                <span className="font-medium text-gray-900">
                  {data.mean === null ? "—" : String(data.mean)}
                </span>
              </div>
              <div>
                {t("calc.errors")}
                {data.errors.length > 0 ? (
                  <span className="text-red-500">
                    {data.errors.map((e) => e.message).join("；")}
                  </span>
                ) : (
                  t("calc.none")
                )}
              </div>
              <div>
                {t("calc.verdict")}
                <span className="font-medium text-gray-900">
                  {dictVerdict(data.verdict ?? "", locale) || "—"}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
