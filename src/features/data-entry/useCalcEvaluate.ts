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
import { t } from "@/i18n";
import { ApiError, apiRequest } from "@/api/http-client";
import type { CalcEvaluationResult } from "@/api/endpoints/model/calcEvaluationResult";

import { buildCalcEvaluateRequest } from "./models/calc-request";
import type { CardConfig } from "./models/formula-sources";
import type { CrossRecordInput } from "./models/types";
import type { CalcSampleContext } from "@/api/endpoints/model/calcSampleContext";

// 2026-11-24 evaluate 查找式改形（spec 裁定 1/2/3）+ 2026-11-25 人裁双标准
// 解耦：input 带 parameterCode/judgmentStandardCode（必带）/testingStandardCode
// （可空）/sample——formula 只用于 contexts 组装（不进请求体）；
// techReq/resultNonNegative 退役（判定参照与守卫旗标全服务端读）。
export interface CalcEvaluateInput {
  parameterCode: string;
  /** 判定依据标准码（tech_req 选行键，2026-11-25 人裁必带） */
  judgmentStandardCode: string;
  /** 检测依据标准码（calc_methods 选行键；空 ⇒ 请求体键省略，服务端按参数兜底） */
  testingStandardCode?: string;
  formula: string;
  /** manual 直录单值（2026-11-25 人裁 A 批）：formula==="" 时作 contexts=[{value}] */
  directValue?: number;
  cardConfig?: CardConfig | null;
  extBag?: Record<string, unknown> | null;
  crossValues: Record<string, number | undefined>;
  crossRecord?: CrossRecordInput | null;
  /** 样品属性上下文（裁定 3：服务端 techReq 行属性过滤）；全空 ⇒ 请求无 sample 键。 */
  sample?: CalcSampleContext | null;
}

export interface CalcEvaluateState {
  data: CalcEvaluationResult | null;
  error: string | null;
  pending: boolean;
}

const DEBOUNCE_MS = 300;
const UNREACHABLE = "calc.unreachable";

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
      parameterCode: input.parameterCode,
      judgmentStandardCode: input.judgmentStandardCode,
      testingStandardCode: input.testingStandardCode,
      formula: input.formula,
      directValue: input.directValue,
      cardConfig: input.cardConfig,
      extBag: input.extBag,
      paramResultValue: (code) => input.crossValues[code],
      crossRecord: input.crossRecord,
      sample: input.sample,
    });
    const key = JSON.stringify(request);
    if (key === lastKeyRef.current) return;
    const seq = ++seqRef.current;
    // 新输入即清旧数据——错误面/换值后旧数值不得滞留（Review Focus #1/#2）
    setState({ data: null, error: null, pending: true });
    const timer = setTimeout(() => {
      // 键在发出时才烧（批3 竞态修复）：挂载 armed timer 后父组件重渲染
      // （attrReq 挂载即 emit → applyPatch echo）会 cleanup 清 timer 并以同内容
      // 键重跑——若键在 arm 时已烧，此处去重提前 return 不补 timer ⇒ POST 永不
      // 发出（重开会话 0 evaluate、打字才恢复即此形状）。arm 期键未烧 ⇒ 同内容
      // 重跑会重挂 timer（防抖语义不变）；发出后才烧 ⇒ echo 去重防环语义不变。
      lastKeyRef.current = key;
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
              ? t("calc.failedWithCode", {
                  code: String((e.body as { code: unknown }).code),
                })
              : UNREACHABLE;
          setState({ data: null, error: msg, pending: false });
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);

  return state;
}
