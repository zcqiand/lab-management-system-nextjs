"use client";
// R3（spec 2026-11-23 G3）：公式/比值卡服务端求值 hook——POST /api/calc/evaluate
// （同源代理 → rules 5214），取代本地 formula/比值求值（2026-11-23 人裁「都转给 rules」）。
//
// 行为契约（dom 测试 formulaCardServerEval 钉死）：
//   300ms 防抖（快速击键只发末次）；请求体经 buildCalcEvaluateRequest 组装后
//   JSON 去重（同请求不重发——防 ext 回写 → formulaInput 重算 → 重发的环）；
//   序号守卫只认末次响应（慢响应不得覆盖新结果）；新输入即清旧数据
//   （不滞旧：错误/换值后旧数值不得残留）；input 变 undefined 即清态。
// token 走 getToken()（backend-config，无 Provider 依赖——jsdom 测试面）。
import { useEffect, useRef, useState } from "react";

import { getToken } from "@/api/backend-config";
import { ApiError, apiRequest } from "@/api/http-client";
import type { CalcEvaluationResult } from "@/api/endpoints/model/calcEvaluationResult";

import { buildCalcEvaluateRequest } from "./models/calc-request";
import type { CardConfig } from "./models/formula-sources";
import type { CrossRecordInput } from "./models/types";
import type { CalcTechReqRef } from "@/api/endpoints/model/calcTechReqRef";

export interface CalcEvaluateInput {
  formula: string;
  cardConfig?: CardConfig | null;
  extBag?: Record<string, unknown> | null;
  crossValues: Record<string, number | undefined>;
  crossRecord?: CrossRecordInput | null;
  /** 已选取的判定参照（renderer 侧 pickTechReqRef 产物，镜像 rules I02）。 */
  techReq?: CalcTechReqRef | null;
  /** 负值守卫旗标（spec 2026-11-24 裁定 3）：仅 true 时进请求体（键稳定防去重键抖）。 */
  resultNonNegative?: boolean;
}

export interface CalcEvaluateState {
  data: CalcEvaluationResult | null;
  error: string | null;
  pending: boolean;
}

const DEBOUNCE_MS = 300;
const UNREACHABLE = "计算服务不可达";

export function useCalcEvaluate(input: CalcEvaluateInput | undefined): CalcEvaluateState {
  const [state, setState] = useState<CalcEvaluateState>({
    data: null,
    error: null,
    pending: false,
  });
  const seqRef = useRef(0);
  const lastKeyRef = useRef("");

  useEffect(() => {
    if (!input) {
      lastKeyRef.current = "";
      seqRef.current += 1; // 作废在飞响应
      setState({ data: null, error: null, pending: false });
      return;
    }
    const request = buildCalcEvaluateRequest({
      formula: input.formula,
      cardConfig: input.cardConfig,
      extBag: input.extBag,
      paramResultValue: (code) => input.crossValues[code],
      crossRecord: input.crossRecord,
    });
    if (input.techReq) request.techReq = input.techReq;
    if (input.resultNonNegative === true) request.resultNonNegative = true;
    const key = JSON.stringify(request);
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;
    const seq = ++seqRef.current;
    // 新输入即清旧数据——错误面/换值后旧数值不得滞留（Review Focus #1/#2）
    setState({ data: null, error: null, pending: true });
    const timer = setTimeout(() => {
      apiRequest<CalcEvaluationResult>(
        "/api/calc/evaluate",
        { method: "POST", body: request },
        getToken(),
      )
        .then((data) => {
          if (seqRef.current !== seq) return;
          setState({ data, error: null, pending: false });
        })
        .catch((e: unknown) => {
          if (seqRef.current !== seq) return;
          const msg =
            e instanceof ApiError &&
            e.body &&
            typeof e.body === "object" &&
            "code" in e.body
              ? `计算失败（${String((e.body as { code: unknown }).code)}）`
              : UNREACHABLE;
          setState({ data: null, error: msg, pending: false });
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);

  return state;
}
