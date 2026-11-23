// M06.F10.I01 服务面：POST /api/calc/evaluate —— 代理 rules evaluate。
// formula+contexts(+techReq) → CalcEvaluationResult（strengths/mean/errors/verdict）。
// 语义见 ../_proxy.ts 头注（本地 401 / 透传 / 502 / ENV_MISSING 500）。
import { proxyCalc } from "../_proxy";

export async function POST(req: Request) {
  const body = await req.text();
  return proxyCalc(req, "/api/calc/evaluate", { method: "POST", body });
}
