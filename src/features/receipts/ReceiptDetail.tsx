import { useCallback, useEffect, useState } from "react";
import type {
  InspectionParameter as TestParameter,
  InspectionStandard,
  ParamInterface as ParamInterfaceRow,
  ParamInterfaceLink,
  StandardParameterLink as InspectionStandardParameter,
  TestRecordsListTestRecordsParams,
} from "@/api/endpoints/model";
import type { TechnicalRequirementRow as InspectionTechnicalRequirement } from "@/features/data-entry/models/types";
import {
  inspectionDictionaryListParameters,
  inspectionDictionaryListStandardParameterLinks,
  inspectionDictionaryListStandards,
} from "@/api/endpoints/inspection-dictionary/inspection-dictionary";
import {
  paramInterfacesListParamInterfaceLinks,
  paramInterfacesListParamInterfaces,
} from "@/api/endpoints/param-interfaces/param-interfaces";
import { receiptsGetReceipt } from "@/api/endpoints/receipts/receipts";
import { InlineLoading } from "@/components/app/inline-loading";
import { samplesListSamples } from "@/api/endpoints/samples/samples";
import { technicalRequirementsListTechnicalRequirements } from "@/api/endpoints/technical-requirements/technical-requirements";
import { testRecordsListTestRecords } from "@/api/endpoints/test-records/test-records";
import { DynamicFormRenderer } from "@/features/data-entry/DynamicFormRenderer";
import { resolveInterfaceByParam } from "@/features/data-entry/models/resolveInterfaceByParam";
import { useReportNameInterfaces } from "@/features/data-entry/models/reportNameInterface";
import { parseFormSchema } from "@/features/data-entry/models/schema";
import { CalcReproductionCard } from "@/features/calc/CalcReproductionCard";
import { pickI18n } from "@/i18n/pick-i18n";
import { useI18n } from "@/i18n/use-i18n";

interface TestRecord {
  id: string;
  // 契约 TestRecord.tenantId 必填（orval 生成物），本地下游 Model 卡直接消费
  tenantId: string;
  sampleId: string;
  parameterCode: string;
  /** 原始采集值 + 计算产物（ADR-0056：契约 TestRecord.ext 必填；2026-11-10 data→ext 对齐；旧记录缺省时渲染器按空对象容忍） */
  ext: Record<string, unknown>;
  requirement: string;
  result: string;
  verdict?: string;
  standardCode?: string;
  createdAt: string;
  updatedAt: string;
}

interface Sample {
  id: string;
  sampleCode?: string;
  sampleName?: string;
  materialType?: string;
  specification?: string;
  grade?: string;
  model?: string;
  brand?: string;
  manufacturer?: string;
  structuralPart?: string;
  representQuantity?: string;
  sampleQuantity?: string;
  batchNumber?: string;
  supplyUnit?: string;
  arrivalDate?: string;
  samplingDate?: string;
  remark?: string;
  ext?: Record<string, string>;
  status?: string;
  // refdata-i18n 孪生列（optional object；缺键回基列）
  sampleNameI18n?: Record<string, string>;
  specificationI18n?: Record<string, string>;
  manufacturerI18n?: Record<string, string>;
  structuralPartI18n?: Record<string, string>;
  representQuantityI18n?: Record<string, string>;
  sampleQuantityI18n?: Record<string, string>;
  supplyUnitI18n?: Record<string, string>;
}

interface ReceiptDetailProps {
  receiptId: string;
  categoryCode: string;
  /** 复验方式：double 时界面 config 翻倍（rows/count ×2，2026-11-20 收敛批） */
  retestMode?: string;
}

export function ReceiptDetail({
  receiptId,
  categoryCode,
  retestMode,
}: ReceiptDetailProps) {
  const { t, locale } = useI18n();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [testItems, setTestRecords] = useState<TestRecord[]>([]);
  const [parameters, setParameters] = useState<TestParameter[]>([]);
  const [standards, setStandards] = useState<InspectionStandard[]>([]);
  const [stdParams, setStdParams] = useState<InspectionStandardParameter[]>([]);
  const [techReqs, setTechReqs] = useState<InspectionTechnicalRequirement[]>([]);
  const [interfaces, setInterfaces] = useState<ParamInterfaceRow[]>([]);
  const [links, setLinks] = useState<ParamInterfaceLink[]>([]);
  const [testParameterCodes, setTestParameterCodes] = useState<string[] | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  // REQ-2026-040 T5：加载态初始 true（fetch 开始前不闪空态）；数据区按 loading
  // 真值门控（refetch 期间旧样品数据不可见）。
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // test-records 契约参数集无 receiptId（spec gap，后端 /api/test-records 支持），
      // 用交叉类型变量透传，避免 TS 多余属性检查。
      const testRecordParams: TestRecordsListTestRecordsParams & { receiptId?: string } =
        {
          receiptId,
          page: 1,
          pageSize: 500,
        };
      const [sRes, tiRes, pRes, stdRes, stdParamRes, reqRes, piRes, piLinkRes, recRes] =
        await Promise.all([
          samplesListSamples({ receiptId, page: 1, pageSize: 200 }),
          testRecordsListTestRecords(testRecordParams),
          inspectionDictionaryListParameters({ page: 1, pageSize: 1000 }),
          inspectionDictionaryListStandards({ page: 1, pageSize: 500 }),
          inspectionDictionaryListStandardParameterLinks(),
          technicalRequirementsListTechnicalRequirements(),
          paramInterfacesListParamInterfaces({ page: 1, pageSize: 500 }),
          paramInterfacesListParamInterfaceLinks(),
          receiptsGetReceipt(receiptId),
        ]);
      const sItems: Sample[] = sRes.items ?? [];
      const tiItems: TestRecord[] = tiRes.items ?? [];
      setSamples(sItems);
      setTestRecords(tiItems);
      setParameters(pRes.items ?? []);
      setStandards(stdRes.items ?? []);
      setStdParams(stdParamRes.items ?? []);
      // technical-requirements list 按 SSOT 是裸数组（不分页）。
      setTechReqs(
        (Array.isArray(reqRes)
          ? reqRes
          : []) as unknown as InspectionTechnicalRequirement[],
      );
      setInterfaces(piRes.items ?? []);
      setLinks(piLinkRes.items ?? []);
      // 接样单显式声明的检测参数集合——为空时回退到全部 test-records（旧数据兼容）。
      setTestParameterCodes(recRes?.testParameters ?? null);
      if (sItems.length > 0 && !activeSampleId) {
        setActiveSampleId(sItems[0]!.id);
      }
    } catch (e: unknown) {
      // REQ-2026-040 规约 5：错误终态显示既有错误条，不停在加载态
      setError(e instanceof Error ? e.message : "loadFailed");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- activeSampleId 仅为初始选中态，不参与数据获取
  }, [receiptId, categoryCode]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const activeSample = samples.find((s) => s.id === activeSampleId);
  // 样品扩展属性界面（2026-11-10）：按报告名称挂 inspection_report_name_interfaces
  const rnInterfaceBundle = useReportNameInterfaces();
  const rnInterfaceFields =
    parseFormSchema(rnInterfaceBundle.configFor(categoryCode))?.fields ?? [];
  const activeItems = testItems
    .filter((i) => i.sampleId === activeSampleId)
    .filter(
      (i) =>
        testParameterCodes === null ||
        testParameterCodes.length === 0 ||
        testParameterCodes.includes(i.parameterCode),
    );

  // 参数 → 界面组件派发表（按报告作用域；白名单之外的参数走 default 4 格卡）
  // retest_mode=double 时解析器对命中界面 config 深拷贝翻倍（rows/count ×2，2026-11-20 收敛批）。
  const interfaceByParam = resolveInterfaceByParam(
    interfaces,
    links,
    categoryCode,
    undefined,
    retestMode,
  );

  return (
    <div className="bg-white rounded shadow p-4 space-y-3">
      {/* error 条排门控之前（REQ-2026-040 §2 裁定 3：错误不算数据，加载态随之结束） */}
      {error && (
        <p role="alert" className="text-sm text-red-600 py-2">
          {error === "loadFailed" ? t("sampleDetail.loadFailed") : error}
        </p>
      )}

      {/* 数据区按 loading 真值门控（REQ-2026-040 T5）：refetch 期间旧样品数据不可见 */}
      {loading ? (
        <p className="py-4 text-center">
          <InlineLoading />
        </p>
      ) : (
        <>
          {samples.length > 0 && (
            <div className="flex border-b text-sm overflow-x-auto">
              {samples.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setActiveSampleId(s.id)}
                  className={`px-4 py-2 whitespace-nowrap border-b-2 ${s.id === activeSampleId ? "border-blue-600 text-blue-600 font-semibold" : "border-transparent text-gray-500 hover:text-gray-700"}`}
                >
                  {(s.sampleCode ?? pickI18n(s.sampleName, s.sampleNameI18n, locale)) ||
                    s.id}
                </button>
              ))}
            </div>
          )}

          {activeSample && (
            <>
              <div>
                <h4 className="text-sm font-semibold text-gray-600 mb-2">
                  {t("sampleDetail.title")}
                </h4>
                <div className="grid grid-cols-4 gap-x-4 gap-y-1 text-sm">
                  {/* 基本信息 */}
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.code")}</span>
                    {activeSample.sampleCode ?? "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.name")}</span>
                    {pickI18n(
                      activeSample.sampleName,
                      activeSample.sampleNameI18n,
                      locale,
                    ) || "—"}
                  </div>
                  {/* 规格信息 */}
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.model")}</span>
                    {activeSample.model ?? "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">
                      {t("sampleDetail.specification")}
                    </span>
                    {pickI18n(
                      activeSample.specification,
                      activeSample.specificationI18n,
                      locale,
                    ) || "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.grade")}</span>
                    {activeSample.grade ?? "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.brand")}</span>
                    {activeSample.brand ?? "—"}
                  </div>
                  {/* 生产信息 */}
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.batchNumber")}</span>
                    {activeSample.batchNumber ?? "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">
                      {t("sampleDetail.manufacturer")}
                    </span>
                    {pickI18n(
                      activeSample.manufacturer,
                      activeSample.manufacturerI18n,
                      locale,
                    ) || "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.supplyUnit")}</span>
                    {pickI18n(
                      activeSample.supplyUnit,
                      activeSample.supplyUnitI18n,
                      locale,
                    ) || "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.arrivalDate")}</span>
                    {activeSample.arrivalDate ?? "—"}
                  </div>
                  {/* 施工信息 */}
                  <div>
                    <span className="text-gray-500">
                      {t("sampleDetail.structuralPart")}
                    </span>
                    {pickI18n(
                      activeSample.structuralPart,
                      activeSample.structuralPartI18n,
                      locale,
                    ) || "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">
                      {t("sampleDetail.samplingDate")}
                    </span>
                    {activeSample.samplingDate ?? "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">
                      {t("sampleDetail.curingCondition")}
                    </span>
                    {activeSample.ext?.["curingCondition"] ?? "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">{t("sampleDetail.age")}</span>
                    {activeSample.ext?.["age"] ?? "—"}
                  </div>
                  {/* 数量 */}
                  <div>
                    <span className="text-gray-500">
                      {t("sampleDetail.representQuantity")}
                    </span>
                    {activeSample.representQuantity ?? "—"}
                  </div>
                  <div>
                    <span className="text-gray-500">
                      {t("sampleDetail.sampleQuantity")}
                    </span>
                    {activeSample.sampleQuantity ?? "—"}
                  </div>
                  {/* 备注 */}
                  {activeSample.remark && (
                    <div className="col-span-4">
                      <span className="text-gray-500">{t("sampleDetail.remark")}</span>
                      {activeSample.remark}
                    </div>
                  )}
                </div>
                {/* 扩展属性（按报告名称界面 schema 顺序；ext_fields 已退役） */}
                {rnInterfaceFields.length > 0 && (
                  <div className="mt-2 pt-2 border-t grid grid-cols-4 gap-x-4 gap-y-1 text-sm">
                    {rnInterfaceFields.map((f) => (
                      <div key={f.field}>
                        <span className="text-gray-500">{f.label}：</span>
                        {activeSample.ext?.[f.field] ?? "—"}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-sm font-semibold text-gray-600 mb-2">
                  {t("sampleDetail.testData")}
                </h4>
                {activeItems.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-2">
                    {t("sampleDetail.noTestData")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeItems.map((rec) => {
                      // 主数据缺失 = 显式空态（该记录不渲染）——不兜底 bundle 快照
                      //（ADR-0019 同款纪律，B1 Phase3 9b 撤 generatedParameters fallback）
                      const p = parameters.find((x) => x.code === rec.parameterCode);
                      if (!p) return null;
                      const ifce = interfaceByParam[rec.parameterCode];
                      // 按参数范围过滤候选项（和录入弹窗一致：每参数一份）
                      const basisOptions = stdParams
                        .filter((sp) => sp.inspectionParameterCode === rec.parameterCode)
                        .map((sp) =>
                          standards.find((s) => s.code === sp.inspectionStandardCode),
                        )
                        .filter((s): s is InspectionStandard => !!s);
                      const reqOptions = techReqs.filter(
                        (r) => r.inspectionParameterCode === rec.parameterCode,
                      );
                      return (
                        <div key={rec.id}>
                          {/* 详情页只读：onChange 设为 no-op，渲染器用 rec/standards/techReqs 渲染只读视图 */}
                          <DynamicFormRenderer
                            parameter={p}
                            record={rec}
                            sampleId={activeSample.id}
                            sampleSpecification={activeSample.specification}
                            standards={basisOptions}
                            stdParams={stdParams}
                            techReqs={reqOptions}
                            config={ifce?.config}
                            onChange={() => {
                              /* 只读模式：忽略改动 */
                            }}
                            readOnly
                          />
                          {/* R3 记录复现（spec 2026-11-23 G3）：展开 → I02 只读复现，不落库 */}
                          <CalcReproductionCard recordId={rec.id} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default ReceiptDetail;
