// refdata-i18n 收口追加批（2026-12-30）：src/db/schema.ts 是 pull-schema 产物——
// i18n 迁移给四表加孪生列后本仓未重 pull，Drizzle 不认识 _i18n 列 → db.select()
// 只选 schema 已知列 → API 响应剥掉孪生键 → 前端 pickI18n 全回退中文基列
//（en tour contracts/receipts/data-entry 三页数据面全中文实付，specialties/
// parameters 两页走 rules 直连不受影响）。
// 本测试钉住 DB-First pull 链回归锚：nextjs 后端四表（契约/回执/样品/记录）
// 的孪生列必须存在于 pull 产物 schema——列清单直读 shared 真源 schema.ts 同批核对。
// mock-friendly：纯 schema 形状断言，无 PG 依赖。
import { describe, it, expect } from "vitest";
import { getTableColumns, type Table } from "drizzle-orm";
import { contracts, sampleReceipts, samples, testRecords } from "@/db/schema";

const EXPECTED_I18N_COLUMNS: Record<string, readonly string[]> = {
  contracts: [
    "clientUnitI18n",
    "projectNameI18n",
    "projectLocationI18n",
    "constructionUnitI18n",
    "buildingUnitI18n",
    "supervisorUnitI18n",
    "inspectionPersonI18n",
    "witnessUnitI18n",
    "witnessI18n",
    "contactPersonI18n",
  ],
  sampleReceipts: [
    "projectNameI18n",
    "clientUnitI18n",
    "buildingUnitI18n",
    "supervisorUnitI18n",
    "constructionUnitI18n",
    "witnessUnitI18n",
    "samplingLocationI18n",
    "witnessI18n",
    "inspectorI18n",
    "receivedByI18n",
    "sampleSourceI18n",
    "testCategoryI18n",
    "testEnvironmentI18n",
    "mainEquipmentI18n",
    "testOperatorI18n",
    "remarkI18n",
    "lastSubmittedByI18n",
    "assigneeNameI18n",
    "conclusionI18n",
  ],
  samples: [
    "sampleNameI18n",
    "specificationI18n",
    "manufacturerI18n",
    "structuralPartI18n",
    "representQuantityI18n",
    "sampleQuantityI18n",
    "supplyUnitI18n",
  ],
  testRecords: ["requirementI18n"],
};

describe("pull 产物 schema 携带 i18n 孪生列（DB-First 回归锚）", () => {
  const tables: Record<string, Table> = {
    contracts,
    sampleReceipts,
    samples,
    testRecords,
  };

  for (const [name, expected] of Object.entries(EXPECTED_I18N_COLUMNS)) {
    it(`${name} 表 schema 含全部 ${expected.length} 个孪生列`, () => {
      const cols = getTableColumns(tables[name]!);
      const missing = expected.filter((c) => !(c in cols));
      expect(missing, `${name} 缺孪生列（schema.ts 陈旧，须重跑 pull-schema）`).toEqual(
        [],
      );
    });
  }
});
