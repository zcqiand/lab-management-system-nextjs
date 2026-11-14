// 终审 Important #1 fix pass — mock dup 语义与 PG 路由对齐钉子。
// PG 路由 src/app/api/param-interfaces/links 的 dup 判定 = 2 键（param+iface，PG PK，
// B1 Phase3 Ruling）；两处 mock（vendor handlers-extra POST + tests/helpers/seed.ts
// hub 适配层 POST）曾保留旧 3 键三元组（+reportNameCode）——dom 测试可对后端行为
// 说谎（同 (param,iface) 不同 reportNameCode：mock 201 / 真库 400「关联已存在」）。
// 本文件两层各钉一发，钉「同二元组不同 reportNameCode → 400」。MARKER 隔离，
// 不 resetFixtures（vendor/hub 数组为模块态，跨文件唯一码不互染）。
import { describe, it, expect, afterEach } from "vitest";
import { server } from "../setup.dom";
import { installShapeAdapters, resetFixtures } from "../helpers/seed";

const URL = "/api/param-interfaces/links";

function post(body: Record<string, unknown>) {
  return fetch(URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function expectDup400(param: string, iface: string) {
  // 顺序发射：先 201 建行、后 400 撞 dup。并发发射会让两请求竞速，
  // 后到者才见 dup——断言结果取决于调度而非语义。
  const first = await post({
    inspectionParameterCode: param,
    paramInterfaceCode: iface,
    reportNameCode: "R1",
  });
  expect(first.status).toBe(201);
  const res = await post({
    inspectionParameterCode: param,
    paramInterfaceCode: iface,
    reportNameCode: "R2",
  });
  expect(res.status).toBe(400);
  const body = (await res.json()) as { message?: string };
  expect(body.message).toBe("关联已存在");
}

afterEach(() => {
  resetFixtures();
});

describe("param-interfaces/links mock dup = PG 二元组语义（终审 Important #1）", () => {
  it("vendor handlers-extra 层：同 (param,iface) 不同 reportNameCode → 400", async () => {
    await expectDup400("__MDUP-SP", "__MDUP-IF");
  });

  it("tests/helpers/seed hub 适配层：同 (param,iface) 不同 reportNameCode → 400", async () => {
    installShapeAdapters(server);
    await expectDup400("__MDUP2-SP", "__MDUP2-IF");
  });
});
