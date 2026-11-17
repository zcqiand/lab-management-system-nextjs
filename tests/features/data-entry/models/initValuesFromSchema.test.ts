// specimen_count 归属迁移 Phase 2（2026-11-17 人裁迁移序第二步）：录入端摘
// calcRule.specimenCount 死回退——27+12 卡 count/rows 全配齐（护栏 T3 钉死），
// 回退链 f.count ?? calcRule.specimenCount ?? 2 中间层退役。
// 本文件是新签名锚：3 参调用（initValuesFromSchema(schema, data, result)）——
// 旧签名第 4 参 calcSpecimenCount 必传，摘除前 L3 必红。
import { describe, expect, it } from "vitest";
import { initValuesFromSchema } from "@/features/data-entry/models/algorithms";
import type { FormSchema } from "@/features/data-entry/models/schema";

const schema: FormSchema = {
  fields: [
    { field: "loads", type: "number_series", label: "荷载", count: 3 },
    { field: "free", type: "number_series", label: "无count序列" },
    { field: "value", type: "number", label: "单值" },
  ],
  computed: [],
  params: {},
};

describe("initValuesFromSchema（Phase 2 摘 calcSpecimenCount 位）", () => {
  it("series 字段 count 驱动数组长度", () => {
    const out = initValuesFromSchema(schema, undefined, undefined);
    expect(out["loads"]).toHaveLength(3);
  });

  it("无 count series 缺省 2（calcRule 中间层退役，直接落缺省）", () => {
    const out = initValuesFromSchema(schema, undefined, undefined);
    expect(out["free"]).toHaveLength(2);
  });

  it("number 单值字段初值 0", () => {
    const out = initValuesFromSchema(schema, undefined, undefined);
    expect(out["value"]).toBe(0);
  });
});
