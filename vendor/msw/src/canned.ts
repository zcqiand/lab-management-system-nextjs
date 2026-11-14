// B1 Phase4 Task 12：handlers 默认数据源——最小 canned 集（内联，测试基建）。
//
// fixtures/seed（vendor seeds JSON 镜像 + flow-matrix 生成器）随种子唯一源改造
// 退役；dom 测试链的数据供给已改 per-test：tests/helpers/seed.ts 的
// installShapeAdapters/seedData 直读 shared/seeds 唯一源。本文件只承接
// 未被适配层覆盖的端点（auth/tenants、少量 contracts 下拉）与 CRUD 写读闭环，
// 数组内容保持最小——需要 richer 数据的测试请 per-test server.use 注入。
//
// 与旧 fixtures/seed 的接口完全同形（27 数组 + lookup helpers + resetFixtures），
// handlers-extra / server.ts 只换 import 源，不动逻辑。
import type {
  Contract,
  MyTenant,
  SampleReceipt,
  Sample,
  TestRecord,
  CatalogEntry,
  TechnicalRequirement,
  InspectionSpecialty,
  InspectionObject,
  InspectionParameter,
  InspectionStandard,
  CalculationMethod,
  InspectionReportName,
  InspectionParamInterface,
  SpecialtyObjectLink,
  ObjectParameterLink,
  ObjectStandardLink,
  StandardParameterLink,
  ObjectReportNameLink,
  ReportNameStandardLink,
  ReportNameParameterLink,
  ParamInterfaceLink,
  ReportNameInterface,
  ReportNameInterfaceLink,
} from "./generated_ts_shim";

// ———— 最小 canned 数据 ————

// auth 流（login/switch-tenant/me）需要 tenants 非空且 [0] 为默认租户
// （handlers-extra `currentTenantId = tenants[0]?.tenantId`）。
export const tenants: MyTenant[] = [
  { tenantId: "TENANT-001", code: "city-lab", name: "市住建工程质量检测中心", roleIds: ["admin"] },
  { tenantId: "TENANT-002", code: "district-lab", name: "区检测站", roleIds: ["technician"] },
  { tenantId: "TENANT-003", code: "third-party", name: "第三方检测实验室", roleIds: ["viewer"] },
];

// 合同下拉兜底 1 行（receipt 表单组件拉 /api/contracts 渲染下拉；契约测试自带覆盖）。
export const contracts: Contract[] = [
  {
    id: "c-001",
    contractCode: "HT-2024-001",
    clientUnit: "石泉县城投公司",
    projectName: "滨江花园一期",
    constructionUnit: "中建三局",
    witnessUnit: "华监监理",
    witness: "张监理",
    status: "active",
    createdAt: "2024-05-01T00:00:00.000Z",
    updatedAt: "2024-05-01T00:00:00.000Z",
    tenantId: "TENANT-001",
  },
];

export const sampleReceipts: SampleReceipt[] = [];
export const samples: Sample[] = [];
export const testRecords: TestRecord[] = [];
export const inspectionBrands: CatalogEntry[] = [];
export const inspectionModels: CatalogEntry[] = [];
export const inspectionSpecs: CatalogEntry[] = [];
export const inspectionGrades: CatalogEntry[] = [];
export const technicalRequirements: TechnicalRequirement[] = [];
export const inspectionSpecialties: InspectionSpecialty[] = [];
export const inspectionObjects: InspectionObject[] = [];
export const inspectionParameters: InspectionParameter[] = [];
export const inspectionStandards: InspectionStandard[] = [];
export const inspectionObjectParameters: ObjectParameterLink[] = [];
export const inspectionObjectStandards: ObjectStandardLink[] = [];
export const inspectionStandardParameters: StandardParameterLink[] = [];
export const inspectionSpecialtyObjects: SpecialtyObjectLink[] = [];
export const inspectionCalculationMethods: CalculationMethod[] = [];
export const inspectionReportNames: InspectionReportName[] = [];
export const inspectionObjectReportNames: ObjectReportNameLink[] = [];
export const inspectionReportNameStandards: ReportNameStandardLink[] = [];
export const inspectionReportNameParameters: ReportNameParameterLink[] = [];
export const inspectionParamInterfaces: InspectionParamInterface[] = [];
export const inspectionParamInterfaceLinks: ParamInterfaceLink[] = [];
export const inspectionReportNameInterfaces: ReportNameInterface[] = [];
export const inspectionReportNameInterfaceLinks: ReportNameInterfaceLink[] = [];

// ———— E2E reset（同 fixtures/seed 旧语义：快照 + splice 原位还原保引用稳定）————
const E2E_SNAP = {
  contracts: structuredClone(contracts),
  tenants: structuredClone(tenants),
  sampleReceipts: structuredClone(sampleReceipts),
  samples: structuredClone(samples),
  testRecords: structuredClone(testRecords),
  inspectionBrands: structuredClone(inspectionBrands),
  inspectionModels: structuredClone(inspectionModels),
  inspectionSpecs: structuredClone(inspectionSpecs),
  inspectionGrades: structuredClone(inspectionGrades),
  technicalRequirements: structuredClone(technicalRequirements),
  inspectionSpecialties: structuredClone(inspectionSpecialties),
  inspectionObjects: structuredClone(inspectionObjects),
  inspectionParameters: structuredClone(inspectionParameters),
  inspectionStandards: structuredClone(inspectionStandards),
  inspectionObjectParameters: structuredClone(inspectionObjectParameters),
  inspectionObjectStandards: structuredClone(inspectionObjectStandards),
  inspectionStandardParameters: structuredClone(inspectionStandardParameters),
  inspectionSpecialtyObjects: structuredClone(inspectionSpecialtyObjects),
  inspectionCalculationMethods: structuredClone(inspectionCalculationMethods),
  inspectionReportNames: structuredClone(inspectionReportNames),
  inspectionObjectReportNames: structuredClone(inspectionObjectReportNames),
  inspectionReportNameStandards: structuredClone(inspectionReportNameStandards),
  inspectionReportNameParameters: structuredClone(inspectionReportNameParameters),
  inspectionParamInterfaces: structuredClone(inspectionParamInterfaces),
  inspectionParamInterfaceLinks: structuredClone(inspectionParamInterfaceLinks),
  inspectionReportNameInterfaces: structuredClone(inspectionReportNameInterfaces),
  inspectionReportNameInterfaceLinks: structuredClone(inspectionReportNameInterfaceLinks),
};

// splice 目标的稳定引用表（与 E2E_SNAP 同 key 集，指向导出的数组实例）
const seedTables: Record<string, unknown[]> = {
  contracts,
  tenants,
  sampleReceipts,
  samples,
  testRecords,
  inspectionBrands,
  inspectionModels,
  inspectionSpecs,
  inspectionGrades,
  technicalRequirements,
  inspectionSpecialties,
  inspectionObjects,
  inspectionParameters,
  inspectionStandards,
  inspectionObjectParameters,
  inspectionObjectStandards,
  inspectionStandardParameters,
  inspectionSpecialtyObjects,
  inspectionCalculationMethods,
  inspectionReportNames,
  inspectionObjectReportNames,
  inspectionReportNameStandards,
  inspectionReportNameParameters,
  inspectionParamInterfaces,
  inspectionParamInterfaceLinks,
  inspectionReportNameInterfaces,
  inspectionReportNameInterfaceLinks,
};

export function resetFixtures(): void {
  for (const [key, snap] of Object.entries(E2E_SNAP)) {
    // 消费方（nextjs/react）tsconfig 带 noUncheckedIndexedAccess，索引访问须先收窄。
    const table = (seedTables as Record<string, unknown[]>)[key];
    if (!table) {
      throw new Error(`resetFixtures: seedTables 缺 key "${key}"（与 E2E_SNAP 不同步）`);
    }
    table.splice(0, table.length, ...(snap as unknown[]));
  }
}

// === Lookup helpers（与旧 fixtures/seed 同形）===
export const getContract = (id: string) => contracts.find((c) => c.id === id);

export const getReceipt = (id: string) => sampleReceipts.find((r) => r.id === id);
export const listReceipts = () => sampleReceipts;

export const getSample = (id: string) => samples.find((s) => s.id === id);
export const listSamplesByReceipt = (receiptId: string) =>
  samples.filter((s) => s.receiptId === receiptId);

export const getTestRecord = (id: string) => testRecords.find((t) => t.id === id);
export const listTestRecordsBySample = (sampleId: string) =>
  testRecords.filter((t) => t.sampleId === sampleId);

// Generic catalog lookup factory (brand/model/spec/grade share shape)
function makeCatalogOps(arr: CatalogEntry[]) {
  return {
    list: (inspectionObjectCode?: string) =>
      inspectionObjectCode
        ? arr.filter((e) => e.inspectionObjectCode === inspectionObjectCode)
        : arr,
    get: (code: string) => arr.find((e) => e.code === code),
  };
}

export const brandOps = makeCatalogOps(inspectionBrands);
export const modelOps = makeCatalogOps(inspectionModels);
export const specOps = makeCatalogOps(inspectionSpecs);
export const gradeOps = makeCatalogOps(inspectionGrades);

// === M06 字典 lookups ===
export const getSpecialty = (code: string) => inspectionSpecialties.find((s) => s.code === code);
export const getObject = (code: string) => inspectionObjects.find((o) => o.code === code);
export const getParameter = (code: string) => inspectionParameters.find((p) => p.code === code);
export const getStandard = (code: string) => inspectionStandards.find((s) => s.code === code);
export const getReportName = (code: string) => inspectionReportNames.find((r) => r.code === code);
export const getInspectionParamInterface = (code: string) => inspectionParamInterfaces.find((p) => p.code === code);
export const getReportNameInterface = (code: string) => inspectionReportNameInterfaces.find((p) => p.code === code);
export const getCalculationMethod = (objectCode: string, parameterCode: string) =>
  inspectionCalculationMethods.find(
    (r) => r.inspectionObjectCode === objectCode && r.inspectionParameterCode === parameterCode,
  );
