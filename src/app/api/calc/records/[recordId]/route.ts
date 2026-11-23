// M06.F10.I02 服务面：GET /api/calc/records/:recordId —— 代理 rules 记录复现链
// （test_record → calc_methods → contexts → techReq → autoVerdict，只读不落库）。
// 语义见 ../../_proxy.ts 头注（本地 401 / 透传 / 502 / ENV_MISSING 500）。
import { proxyCalc } from "../../_proxy";

export async function GET(req: Request, { params }: { params: { recordId: string } }) {
  return proxyCalc(req, `/api/calc/records/${encodeURIComponent(params.recordId)}`, {
    method: "GET",
  });
}
