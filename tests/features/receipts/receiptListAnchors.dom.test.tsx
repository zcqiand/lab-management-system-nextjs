// ReceiptList 页面锚位守卫（2026-12-05 人裁批 REQ-2026-043 锚位重排）。
//
// 背景：接样页四锚原为错位挂法（新建→I02 详情 / 编辑→I03 创建 / 删除→I04 更新 /
// 过滤器→I06 流程历史），人裁重排为 语义对齐：新建=I03（创建接口）、编辑=I04
// （更新接口）、删除=I05（删除接口）、过滤器=I11（接样三态过滤器，新树行）。
// 本仓此前无接样列表页锚位测试（react 仓有 receiptsList.dom.test 同款断言），
// 本文件补上守卫面：源码级断言（readFileSync，auth.dom.test 同款），DOM 渲染面
// 由 receiptStore / ReceiptFormModal 测试分层覆盖，此处不重复。
//
// 注意 I02（详情接口）不挂本页：真消费面=ReceiptDetailPage（M03.F09.I01
// shared-with M03.F01.I02）；I06（流程历史接口）由详情页流程历史区块消费。
import { describe, expect } from "vitest";
import { fnTest } from "../../fn";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function readSrc(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), "utf8");
}

const src = () => readSrc("src/features/receipts/ReceiptList.tsx");

describe("ReceiptList 页面锚位（2026-12-05 REQ-2026-043 重排）", () => {
  fnTest(["M03.F01.I03"], "toolbar 新建接样挂 I03（创建接口），旧 I02 假锚退役", () => {
    const s = src();
    expect(s).toMatch(/data-fn="M03\.F01\.I03"[\s\S]{0,300}t\("receipts\.new"\)/);
    expect(s).not.toMatch(/data-fn="M03\.F01\.I02"/);
  });

  fnTest(
    ["M03.F01.I04", "M03.F01.I05"],
    "行操作 编辑挂 I04（更新接口）/ 删除挂 I05（删除接口）",
    () => {
      const s = src();
      expect(s).toMatch(/data-fn="M03\.F01\.I04"[\s\S]{0,300}t\("common\.edit"\)/);
      expect(s).toMatch(/data-fn="M03\.F01\.I05"[\s\S]{0,300}t\("common\.delete"\)/);
    },
  );

  fnTest(["M03.F01.I11"], "三态过滤器 filterDataFn 挂 I11，旧 I06 假锚退役", () => {
    const s = src();
    expect(s).toMatch(/filterDataFn="M03\.F01\.I11"/);
    expect(s).toMatch(/@entry M03\.F01\.I11/);
    expect(s).not.toMatch(/M03\.F01\.I06/);
  });
});
