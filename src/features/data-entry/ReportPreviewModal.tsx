import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type {
  Sample,
  SampleReceipt,
  TestRecord,
  TestRecordsListTestRecordsParams,
} from "@/api/endpoints/model";
import { samplesListSamples } from "@/api/endpoints/samples/samples";
import { testRecordsListTestRecords } from "@/api/endpoints/test-records/test-records";
import { ORG_INFO, type OrgInfo } from "./org-info";
import {
  assembleReport,
  flattenForDocx,
  ensureAllDocxTagsFromBuffer,
  initReportTemplateData,
  resolveTemplateCode,
  templatePathFor,
  type PrintTemplateManifestItem,
} from "./reportTemplateData";
import { PDF_TEMPLATES } from "@/data/templates/manifests";
import { getToken } from "@/api/backend-config";
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";
import { useDialogDrag } from "@/hooks/use-dialog-drag";

/** 报告编号(RN) → 模板文件名 → public/templates 下的模板 URL。
 *  B1 Phase3 9b：RN 主数据（templatePath）改经 initReportTemplateData（SDK 取数）装载，
 *  撤 bundle JSON 快照。未 init / 无 templatePath 的类别返回 null → 组件走「暂无报告模板」分支。
 *  导出供测试断言 URL 直构行为（tests/features/data-entry/reportTemplateUrl.test.ts）。 */
export function pickTemplateUrl(categoryCode: string): string | null {
  const fname = templatePathFor(categoryCode);
  return fname ? `/templates/${encodeURIComponent(fname)}` : null;
}

// —— PDF 分支（M03.F09.I03 试点 105；print 立项批次 Task 11 换调 print 渲染服务）——
//
// 旧「docx→背景 PDF+坐标叠印」本地管线（/templates/*.pdf fetch + CJK 字体 embed +
// renderPdfReport 内核）已整体退役（print 立项批次 Task 12：内核文件 pdfReportRender.ts、
// CJK 字体资产、建库期脚本随批删除，成品渲染归 print 服务），
// 本分支改走同源薄代理 /api/print/*（Task 10）→ print 渲染服务（5215）三步链：
//   ① GET /api/print/templates 清单反查 templateCode（manifest 无登记 → 显式
//      「模板未登记」，禁按数字前缀推导兜底——ADR-0019 同款 fail-fast 口径）
//   ② GET /api/print/templates/{code}/schema 取 fieldKeys → flat 投影
//      （schema 键全集覆盖，400 FIELD_SCHEMA_MISMATCH 对称差在消费侧先清零）
//   ③ POST /api/print/render {templateCode, fields} → application/pdf blob
// 错误面：print 不可达/5xx/体不可解析 → 显式「打印服务不可达」；print 语义错误体
//（{code,message}，401/403/400/404）message 原样上浮弹窗。

const PRINT_SERVICE_UNREACHABLE = "打印服务不可达";

/** 带登录 token 的 print 代理 fetch（同源 /api/print/*；BFF token 化同款形状）。 */
function printFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = getToken();
  return fetch(url, {
    ...init,
    headers: {
      ...(init?.headers as Record<string, string> | undefined),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
}

/** print 响应非 2xx → Error：5xx 或体不可解析 = 「打印服务不可达」；
 * print 语义错误体（{code,message}）message 原样上浮。 */
async function assertPrintOk(res: Response): Promise<void> {
  if (res.ok) return;
  let body: { message?: unknown } | null = null;
  try {
    body = (await res.json()) as { message?: unknown };
  } catch {
    body = null;
  }
  if (res.status >= 500 || !body || typeof body.message !== "string") {
    throw new Error(PRINT_SERVICE_UNREACHABLE);
  }
  throw new Error(body.message);
}

/** PDF 分支换调（Task 11）：试点 basename → 经 print 服务渲染成品 PDF 的 Blob。
 *  取消语义：blob 的 createObjectURL 归调用方在 isCancelled 复核之后做——
 *  本函数只取字节，被取消的旧 run 不得产出 blob URL（竞态防覆盖）。
 *  isCancelled 贯穿全 await 链；中途取消返回 null。 */
async function renderPdfViaPrintService(opts: {
  basename: string;
  flat: Record<string, unknown>;
  isCancelled: () => boolean;
}): Promise<Blob | null> {
  const manifestRes = await printFetch("/api/print/templates");
  await assertPrintOk(manifestRes);
  const manifest = (await manifestRes.json()) as PrintTemplateManifestItem[];
  const templateCode = resolveTemplateCode(`${opts.basename}.docx`, manifest);
  if (!templateCode) throw new Error("模板未登记");
  if (opts.isCancelled()) return null;

  const schemaRes = await printFetch(
    `/api/print/templates/${encodeURIComponent(templateCode)}/schema`,
  );
  await assertPrintOk(schemaRes);
  const schema = (await schemaRes.json()) as { fieldKeys?: unknown };
  const fieldKeys = Array.isArray(schema.fieldKeys)
    ? schema.fieldKeys.filter((k): k is string => typeof k === "string")
    : [];

  // flat → fields 投影：schema 键全集覆盖（不多不少）；flat 缺键落空串
  //（flattenForDocx 的「—」兜底只在 flat 有键时生效）
  const fields: Record<string, string> = {};
  for (const key of fieldKeys) {
    const v = opts.flat[key];
    fields[key] =
      typeof v === "string" ? v : v === undefined || v === null ? "" : String(v);
  }

  const renderRes = await printFetch("/api/print/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ templateCode, fields }),
  });
  await assertPrintOk(renderRes);
  if (opts.isCancelled()) return null;
  return renderRes.blob();
}

/** PDF 试点判定（M03.F09.I03）：模板 basename 在 PDF_TEMPLATES 登记
 *（gen-template-index 生成）→ 其 basename，否则 null。
 * effect 与 renderPreview 共用单一来源，避免两处各算一遍。 */
function pdfPilotBasename(categoryCode: string): string | null {
  const fname = templatePathFor(categoryCode);
  const basename = fname ? fname.replace(/\.docx$/, "") : null;
  return basename && PDF_TEMPLATES.includes(basename) ? basename : null;
}

interface Props {
  open: boolean;
  receipt: SampleReceipt;
  onClose: () => void;
}

/** 预览渲染（模块级，组件外）：docx 回退分支 + PDF 叠印分支共用数据装配。
 *  containerRef / setPdfBlobUrl / isCancelled 由调用方注入——组件作用域不留此函数，
 *  effect 不再产生 exhaustive-deps 函数依赖（模块函数非响应式值）。
 *  isCancelled：effect 重跑（切单据/刷新钮）后旧 run 的取消旗标。renderPreview
 *  内部多段 await（print 代理链、docx 渲染链）期间 effect 可能
 *  已重跑——cleanup 已 revoke 且新 run 在途，旧 run 完成后若仍 setPdfBlobUrl 会
 *  revoke 掉新 run 的 blob 并把**错误单据**的预览静默展示。因此每个 await 之后、
 *  setPdfBlobUrl 与 containerRef.innerHTML 触碰之前都查取消；取消即静默 return
 *（静默放弃属取消语义，非兜底）。 */
async function renderPreview({
  templateUrl,
  samples,
  records,
  org,
  receipt: rcpt,
  containerRef,
  setPdfBlobUrl,
  isCancelled,
}: {
  templateUrl: string;
  samples: Sample[];
  records: TestRecord[];
  org: OrgInfo | null;
  receipt: SampleReceipt;
  containerRef: RefObject<HTMLDivElement | null>;
  setPdfBlobUrl: (url: string) => void;
  isCancelled: () => boolean;
}): Promise<void> {
  if (isCancelled()) return;
  // 预览合成：模板（103/104/110 等）的「样品名称」cell 来自 sample.sampleName，
  // 但用户在样品管理里实际录入的是 型号 / 等级 / 牌号（sample.model/grade/brand），
  // 这两个字段对不上 → 预览跟数据录入「压根不匹配」。
  // 这里把首样品的 sampleName 合成成 `${model} ${grade} ${brand}`，
  // 优先取 sample.ext.sampleModel/sampleGrade/sampleBrand（extFields 补录的），
  // 再回退到 sample 内建字段，最后才用 sampleName 原值。
  // 不改 DB；只改本次预览用的内存对象。
  // （型号/等级/牌号本身由 SampleManagerModal 收集在 sample.model/grade/brand；
  // 不再作为 InspectionReportName.extFields 由「检测报告名称扩展属性维护」维护——
  // 它们是样品事实，不该走报告类别配置层。）
  const displaySamples = applyComposedSampleName(samples);
  const data = assembleReport({ receipt: rcpt, samples: displaySamples, records, org });
  const basename = pdfPilotBasename(rcpt.categoryCode);
  const flat = flattenForDocx(rcpt.categoryCode, basename, data, displaySamples, records);
  // PDF 分支（print 立项批次 Task 11 换调）：成品 PDF 由 print 渲染服务产出，
  // 经同源薄代理取 blob；flat（数据装配单一来源）投影到 schema fieldKeys 后
  // 作 fields 载荷。本地叠印管线已退役（Task 12 清）。
  if (basename) {
    const blob = await renderPdfViaPrintService({
      basename,
      flat: flat as Record<string, unknown>,
      isCancelled,
    });
    if (isCancelled() || !blob) return;
    setPdfBlobUrl(URL.createObjectURL(blob));
    return;
  }
  // —— docx 回退分支（非试点模板，行为不变）——
  const tplRes = await fetch(templateUrl);
  if (!tplRes.ok) throw new Error("模板加载失败：" + tplRes.status);
  const arrayBuffer = await tplRes.arrayBuffer();
  if (isCancelled()) return;
  // 兜底：manifest 漏登记的 {tag} 也补成「—」，避免 docxtemplater 渲染 "undefined"。
  await ensureAllDocxTagsFromBuffer(flat, arrayBuffer);
  if (isCancelled()) return;
  const PizZip = (await import("pizzip")).default;
  const Docxtemplater = (await import("docxtemplater")).default;
  const { renderAsync } = await import("docx-preview");
  if (isCancelled()) return;
  const zip = new PizZip(arrayBuffer);
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true });
  doc.render(flat);
  const filled = doc.getZip().generate({ type: "uint8array" });
  if (!containerRef.current || isCancelled()) return;
  containerRef.current.innerHTML = "";
  await renderAsync(filled, containerRef.current, undefined, {
    inWrapper: false,
  });
}

/** 报告预览：docxtemplater 填充 → docx-preview 渲染 → 打印/套打。
 * 纯前端链路：模板取自 data/templates，浏览器内替换占位符，无后端。
 * 当前报告类别无模板时，提示「没有报告模板」。 */
export function ReportPreviewModal({ open, receipt, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  // 打印专用 iframe（PDF 分支）：随 pdfUrl 挂载，打印钮分流到 contentWindow.print()
  const printIframeRef = useRef<HTMLIFrameElement>(null);
  // REQ-2026-040 T6：初始即加载中（首帧不闪空 A4 壳；弹窗未开时本组件渲染 null，无代价）
  const [loading, setLoading] = useState(true);
  // 拖拽（2026-11-30 用户需求：报告预览可拖拽）+ 最大化（拖拽位移随最大化清零，
  // useDialogMaximize 接 dragStyle 与其他弹窗同款接线）
  const { panelStyle: dragStyle, onHeaderPointerDown } = useDialogDrag();
  const { maximized, toggleMaximize, panelStyle } = useDialogMaximize(dragStyle);
  const [error, setError] = useState<string | null>(null);
  const [noTemplate, setNoTemplate] = useState(false);
  // 类别参数补录弹窗已退役（2026-12-01 用户裁定：ext 字段在样品维护录入，
  // 预览不再前置补录窗；SampleExtFieldsModal 组件随之删除）。
  // 刷新钮（2026-11-27 统一对话框头）：bump 重跑预览渲染 effect
  const [reloadTick, setReloadTick] = useState(0);
  // PDF 分支产物 blob URL（105 试点）：iframe 展示；重渲染/关闭时 revoke 防泄漏
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const pdfUrlRef = useRef<string | null>(null);
  // useCallback 钉稳身份：renderPreview（effect 内调用）闭包捕获了本函数，
  // 每渲染新建身份会把 renderPreview 拖成 exhaustive-deps 必列依赖（闭包只吃
  // ref + setState，天然稳定）
  const setPdfBlobUrl = useCallback((url: string) => {
    if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    pdfUrlRef.current = url;
    setPdfUrl(url);
  }, []);
  // useCallback 钉稳身份：effect cleanup 引用它，exhaustive-deps 才不把
  // 整个 effect 拖进缺失依赖报错（闭包只吃 ref + setState，天然稳定）
  const revokePdfUrl = useCallback(() => {
    if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    pdfUrlRef.current = null;
    setPdfUrl(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const run = async () => {
      setError(null);
      setLoading(true);
      try {
        // B1 Phase3 9b：模板链主数据（RN/参数/技术要求）SDK 装载后再取模板路径；
        // 失败走统一 catch 设 error 态（fail-fast，不吞）。
        await initReportTemplateData();
        const templateUrl = pickTemplateUrl(receipt.categoryCode);
        if (!templateUrl) {
          setNoTemplate(true);
          return;
        }
        setNoTemplate(false);
        // PDF 分支判定（与 renderPreview 共用 pdfPilotBasename 单一来源）：
        // basename 在 PDF_TEMPLATES 登记 → 走 print 渲染服务，docx 不参与
        //（既有 docx fetch 对非试点模板原样保留，回归红线 loadingGating 不动）。
        const isPdfPilot = pdfPilotBasename(receipt.categoryCode) !== null;
        // 机构信息（本地常量，2026-09-17 私生端点 /api/org-info 删除）+
        // 样品 + 检测记录 + 模板文件 并发拉取。
        // test-records 契约参数集无 receiptId（spec gap，后端支持），交叉类型透传。
        const testRecordParams: TestRecordsListTestRecordsParams & {
          receiptId?: string;
        } = { receiptId: receipt.id, page: 1, pageSize: 200 };
        const [org, samples, records, tplRes] = await Promise.all([
          Promise.resolve(ORG_INFO),
          samplesListSamples({ receiptId: receipt.id, page: 1, pageSize: 100 }).then(
            (r) => r.items ?? [],
          ),
          testRecordsListTestRecords(testRecordParams).then((r) => r.items ?? []),
          // PDF 试点分支无 docx 校验链（模板存在性由 coords 登记 + pdf fetch 保证），
          // null 占位使四元组形状不变、非试点路径逐字不动
          isPdfPilot ? Promise.resolve<Response | null>(null) : fetch(templateUrl),
        ]);
        if (tplRes && !tplRes.ok) throw new Error("模板加载失败：" + tplRes.status);

        // 2026-12-01 用户裁定：类别参数补录弹窗退役——养护条件/龄期等 ext 字段
        // 已在样品维护（SampleManagerModal extDefs 表单）录入，预览直接渲染，
        // 模板 `ext:<key>` 取数链（samples[0].ext）不变。

        if (cancelled) return;
        // REQ-2026-040 T6：A4 数据区按 loading 门控——渲染前先解除门控让容器挂载
        //（templateUrl 已在上方门控内拉取校验；此处 renderPreview 内的 fetch 为
        // 同 URL 缓存命中窗，containerRef 随门控卸载/挂载。T7 R8 勘误：
        // 原注「只剩本地 docx 渲染」不准确，模板文件仍有一次 fetch 链路）
        setLoading(false);
        await renderPreview({
          templateUrl,
          samples,
          records,
          org,
          receipt,
          containerRef,
          setPdfBlobUrl,
          isCancelled: () => cancelled,
        });
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "预览失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
      // PDF blob URL 生命周期：effect 重跑（刷新/换单）或弹窗关闭/卸载时 revoke，
      // 防 blob 泄漏（下一次渲染会 createObjectURL 新 URL）
      revokePdfUrl();
    };
  }, [open, receipt, reloadTick, revokePdfUrl, setPdfBlobUrl]);

  // 打印分流（M03.F09.I03）：PDF 分支 → 打印专用 iframe 的 contentWindow.print()
  //（iframe 随 pdfUrl 常驻挂载，点击时其文档早已加载完，直接调 print 即稳妥形状——
  // 无需 onload 舞步，jsdom 亦可测）；docx 分支 → 维持 window.print() 原状。
  function handlePrint(): void {
    const win = printIframeRef.current?.contentWindow;
    if (pdfUrl) {
      // PDF 分支：contentWindow 缺失是异常态（iframe 随 pdfUrl 常驻挂载）——
      // 报错并放弃，不静默降级 window.print()（那会把弹窗外壳整页打出来）
      if (!win) {
        console.error(
          "打印分流失败：PDF 预览已就绪但打印 iframe 的 contentWindow 缺失，已放弃打印（不降级整页打印）",
          { pdfUrl },
        );
        return;
      }
      win.print();
      return;
    }
    window.print();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-70 p-4">
      {/* 打印样式：A4 零边距，仅 #report-print-wrap 可见；预览与打印共用同一偏移。
          套打模式：把 docx-preview 渲染出的表格线透明掉，只留数据，用于打到预印刷空白表单。 */}
      <style>{`
        @media print {
          @page { size: A4; margin: 0; }
          body * { visibility: hidden; }
          #report-print-wrap, #report-print-wrap * { visibility: visible; }
          #report-print-wrap {
            position: fixed; left: 0; top: 0; margin: 0; padding: 0;
            box-shadow: none !important;
          }
        }
      `}</style>
      <div
        style={panelStyle}
        className={`bg-white shadow-xl w-full flex flex-col ${
          maximized
            ? "h-full max-h-full max-w-none rounded-none"
            : // 2026-11-30 用户反馈：打开即有最小高度——默认内容驱动高度在加载态被压扁；
              // 2026-12-02 再抬地板至 92vh（用户「高度再高一点」）：PDF 分支 wrapper
              // absolute inset-0 后数据区零内容高度，面板实际停在 min-h 地板上
              "rounded-lg max-w-5xl max-h-[94vh] min-h-[92vh]"
        }`}
      >
        <header
          className="flex items-center justify-between px-5 py-3 border-b cursor-move select-none"
          onPointerDown={onHeaderPointerDown}
        >
          <h2 className="text-base font-semibold">报告预览</h2>
          <DialogHeaderActions
            onClose={onClose}
            maximized={maximized}
            onToggleMaximize={toggleMaximize}
            onRefresh={() => setReloadTick((t) => t + 1)}
            onPrint={handlePrint}
          />
        </header>

        {noTemplate ? (
          <div className="p-10 text-center text-gray-500">
            当前报告类别（{receipt.categoryCode || "—"}）暂无报告模板。
            <br />
            仅「混凝土抗压强度」类别支持预览，其他报告名称需要先在 data/templates
            下放入对应模板并注入占位符。
          </div>
        ) : (
          <>
            {error && (
              <div className="px-5 py-2 text-sm text-red-600 bg-red-50">{error}</div>
            )}

            {/* 2026-11-30 用户反馈：PDF 分支预览贴满窗体（数据区零内边距，iframe
                直填 + 隐藏 Chromium 内置工具栏）；docx 分支保留 A4 壳滚动区。
                对话框最大化时 flex-1 数据区随之撑满。 */}
            <div
              className={`relative flex-1 min-h-0 ${
                pdfUrl ? "" : "overflow-auto bg-gray-100 p-4"
              }`}
            >
              {/* REQ-2026-040 T6：A4 预览数据区严格门控——数据未到只显示行内提示，
                  正文不渲染旧数据/空壳；外壳/标题栏钮在门控之外不动 */}
              {loading ? (
                <div className="text-sm text-gray-500 p-4">生成预览中...</div>
              ) : pdfUrl ? (
                // PDF 填域分支（105 试点）：成品 PDF 直接 iframe 贴满数据区。
                // 2026-11-30 用户反馈：内置查看器工具栏（缩放/下载/打印）仍需要，
                // 不再加 #toolbar 片段隐藏——裸 blob 即可（打印 iframe 同为裸 blob）。
                // 2026-12-02 用户报「首开高度没撑到底」：面板高度 auto（min-h 70vh
                // 但内容驱动）时百分比高度链 flex-1→h-full→iframe 100% 解析不定，
                // iframe 回落默认 150px——wrapper 改绝对定位 inset-0 填充包含块
                //（数据区 relative），不依赖百分比链，首开/最大化两态都贴满。
                <div id="report-print-wrap" className="absolute inset-0 bg-white">
                  <iframe
                    src={pdfUrl}
                    title="报告预览 PDF"
                    className="block"
                    style={{ width: "100%", height: "100%", border: "none" }}
                  />
                </div>
              ) : (
                <div
                  id="report-print-wrap"
                  className="mx-auto bg-white shadow"
                  style={{ width: "210mm", minHeight: "297mm" }}
                >
                  <div ref={containerRef} className="report-docx-host" />
                </div>
              )}
              {pdfUrl && (
                // 打印专用 iframe（M03.F09.I03）：与预览 iframe 同 blob 但独立节点。
                // 不用 display:none——Chrome 对其 contentWindow.print() 会静默失败；
                // visibility:hidden + 1px 固定定位是稳妥形状（可打印且不可见）。
                <iframe
                  ref={printIframeRef}
                  src={pdfUrl}
                  title="报告打印 PDF"
                  aria-hidden="true"
                  tabIndex={-1}
                  style={{
                    position: "fixed",
                    right: 0,
                    bottom: 0,
                    width: "1px",
                    height: "1px",
                    opacity: 0,
                    border: "none",
                    visibility: "hidden",
                  }}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default ReportPreviewModal;

/**
 * 预览用：把首个样品的 `sampleName` 合成成 `${model} ${grade} ${brand}`，
 * 直接取 `Sample.model/grade/brand`（SampleManagerModal 已收集）。
 * 兼容：若 ext 仍残留旧 extFields 补录值（sampleModel/sampleGrade/sampleBrand），
 * 优先 ext（历史数据迁移期）。不改 DB；只改本次预览用的内存对象。
 */
export function applyComposedSampleName(samples: Sample[]): Sample[] {
  if (samples.length === 0) return samples;
  const s0 = samples[0]!;
  const ext = (s0 as unknown as { ext?: Record<string, string> }).ext ?? {};
  const model = ext.sampleModel ?? s0.model ?? "";
  const grade = ext.sampleGrade ?? s0.grade ?? "";
  const brand = ext.sampleBrand ?? s0.brand ?? "";
  const composed = [model, grade, brand].filter((p) => p.trim() !== "").join(" ");
  if (!composed) return samples;
  const updated: Sample = { ...s0, sampleName: composed } as Sample;
  return [updated, ...samples.slice(1)];
}
