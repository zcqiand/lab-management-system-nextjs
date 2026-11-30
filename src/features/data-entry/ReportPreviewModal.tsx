import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type {
  Sample,
  SampleReceipt,
  TestRecord,
  TestRecordsListTestRecordsParams,
} from "@/api/endpoints/model";
import { samplesListSamples, samplesUpdateSample } from "@/api/endpoints/samples/samples";
import { testRecordsListTestRecords } from "@/api/endpoints/test-records/test-records";
import { ORG_INFO, type OrgInfo } from "./org-info";
import { reportNameInterfaceExtFields } from "./models/reportNameInterface";
import {
  assembleReport,
  flattenForDocx,
  ensureAllDocxTagsFromBuffer,
  initReportTemplateData,
  templatePathFor,
} from "./reportTemplateData";
import { SampleExtFieldsModal, type ExtFieldDefLike } from "./SampleExtFieldsModal";
import { renderPdfReport } from "./pdfReportRender";
import { PDF_TEMPLATES } from "@/data/templates/manifests";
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

// —— PDF 叠印分支（M03.F09.I03 试点 105）——

/** CJK 字体 URL（gen-template-index.mjs 从 src/assets/fonts 同步到 public/fonts）。 */
const CJK_FONT_URL = "/fonts/NotoSerifSC-Regular.ttf";

/** 字体 bytes 模块级缓存（14.8MB 一次性拉取，弹窗多次打开复用）。
 *  缓存 Promise 而非结果：首开并发两路只 fetch 一次（缓存 ArrayBuffer 时两路
 *  会各自 miss 各自 fetch）。不缓存失败——catch 时清空 promise，fail-fast 重试。 */
let cjkFontPromise: Promise<ArrayBuffer> | undefined;
function loadCjkFontBytes(): Promise<ArrayBuffer> {
  if (!cjkFontPromise) {
    cjkFontPromise = fetch(CJK_FONT_URL).then(async (res) => {
      if (!res.ok) throw new Error("CJK 字体加载失败：" + res.status);
      return res.arrayBuffer();
    });
    cjkFontPromise.catch(() => {
      cjkFontPromise = undefined;
    });
  }
  return cjkFontPromise;
}

/** PDF 试点判定（M03.F09.I03 v2 AcroForm）：模板 basename 在 PDF_TEMPLATES 登记
 *（gen-template-index 由 src/data/templates/*.pdf 生成）→ 其 basename，否则 null。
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
 *  内部多段 await（pdf/字体 fetch、renderPdfReport、docx 渲染链）期间 effect 可能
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
  // PDF 填域分支（M03.F09.I03 v2 AcroForm 试点 105）：单件模板（版式+域一体）。
  // flattenForDocx/assembleReport 与 docx 分支共用（数据装配单一来源）；
  // flat 缺失 tag 的「—」兜底在内核内按域名字段做（域即 SSOT，无 coords）。
  if (basename) {
    const [pdfRes, fontBytes] = await Promise.all([
      fetch(`/templates/${encodeURIComponent(basename)}.pdf`),
      loadCjkFontBytes(),
    ]);
    if (isCancelled()) return;
    if (!pdfRes.ok) throw new Error("PDF 模板加载失败：" + pdfRes.status);
    const pdfBytes = await pdfRes.arrayBuffer();
    if (isCancelled()) return;
    const out = await renderPdfReport({
      pdfBytes,
      // flattenForDocx 返回宽类型 Record<string, unknown>；所有值在 flatten
      // 内已 String() 规范化（空值另有「—」兜底），运行时恒为字符串
      flat: flat as Record<string, string>,
      fontBytes,
    });
    if (isCancelled()) return;
    setPdfBlobUrl(
      URL.createObjectURL(
        // TS 5.7 ArrayBufferLike 泛型：save() 产物定长，slice 取独立副本满足 BlobPart
        new Blob([out.slice().buffer as ArrayBuffer], {
          type: "application/pdf",
        }),
      ),
    );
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
  // 类别级扩展属性补录弹窗（M03.F01.I07）：当报告名称界面 schema 有字段且当前样品
  // 未覆盖对应 key 时，先弹补录窗，提交后再渲染预览。
  const [extModalOpen, setExtModalOpen] = useState(false);
  const [extDraftReady, setExtDraftReady] = useState<Record<string, string> | null>(null);
  const [extDraftSample, setExtDraftSample] = useState<Sample | null>(null);
  // 扩展字段定义来自报告名称界面 schema（ext_fields 已退役，2026-11-10）
  const [extDraftFields, setExtDraftFields] = useState<ExtFieldDefLike[]>([]);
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
        // basename 在 COORDS_BY_BASENAME 登记 → 走空白背景叠印，docx 不参与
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
          samplesListSamples({ receiptId: receipt.id, page: 1, pageSize: 100 })
            .then((r) => r.items ?? [])
            .catch(() => [] as Sample[]),
          testRecordsListTestRecords(testRecordParams)
            .then((r) => r.items ?? [])
            .catch(() => [] as TestRecord[]),
          // PDF 试点分支无 docx 校验链（模板存在性由 coords 登记 + pdf fetch 保证），
          // null 占位使四元组形状不变、非试点路径逐字不动
          isPdfPilot ? Promise.resolve<Response | null>(null) : fetch(templateUrl),
        ]);
        if (tplRes && !tplRes.ok) throw new Error("模板加载失败：" + tplRes.status);

        // 类别级扩展属性补录决策：当前报告名称若挂了扩展属性界面且首个样品未覆盖，
        // 弹窗先开；保存后再继续渲染。
        const schemaFields = await reportNameInterfaceExtFields(receipt.categoryCode);
        const firstSample = samples[0] ?? null;
        const needExt =
          schemaFields.length > 0 &&
          !!firstSample &&
          schemaFields.some((f) => !(firstSample.ext && firstSample.ext[f.key]));
        if (needExt && firstSample) {
          setExtDraftFields(schemaFields);
          setExtDraftSample(firstSample);
          setExtDraftReady(firstSample.ext ?? {});
          setExtModalOpen(true);
          setLoading(false);
          return;
        }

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

  // 补录提交：合并 ext → 调 PUT /samples/:id → 用合并后的 samples 重新渲染。
  async function handleExtSubmit(mergedExt: Record<string, string>): Promise<void> {
    const target = extDraftSample;
    if (!target) {
      setExtModalOpen(false);
      return;
    }
    try {
      setLoading(true);
      await samplesUpdateSample(target.id, { ext: mergedExt });
      const updatedSamples: Sample[] = [{ ...target, ext: mergedExt }];
      const templateUrl = pickTemplateUrl(receipt.categoryCode);
      if (!templateUrl) {
        setExtModalOpen(false);
        setNoTemplate(true);
        return;
      }
      // 拉一次 records/org（已经缓存一份到本地更稳）：此处复用原 fetch 仅模板文件即可。
      // 为避免重新打散 state，最简单是再走一遍完整链路：
      // —— 用现有 receipt / samples / records / org 重新组装 + 渲染。
      // 这里通过重建一次 fetch 链路最小化耦合：
      const [org, records] = await Promise.all([
        Promise.resolve(ORG_INFO),
        testRecordsListTestRecords({
          receiptId: receipt.id,
          page: 1,
          pageSize: 200,
        } as TestRecordsListTestRecordsParams & { receiptId?: string })
          .then((r) => r.items ?? [])
          .catch(() => [] as TestRecord[]),
      ]);
      // REQ-2026-040 T6：同上——渲染前解除数据区门控（补录数据已合并，A4 容器须已挂载）
      setLoading(false);
      await renderPreview({
        templateUrl,
        samples: updatedSamples,
        records,
        org,
        receipt,
        containerRef,
        setPdfBlobUrl,
        // 补录提交链无取消旗标（独立于 effect 的用户动作），恒未取消
        isCancelled: () => false,
      });
      setExtModalOpen(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "保存补录失败");
    } finally {
      setLoading(false);
    }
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
            : // 2026-11-30 用户反馈：打开即有最小高度——默认内容驱动高度在加载态被压扁
              "rounded-lg max-w-5xl max-h-[94vh] min-h-[70vh]"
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
              className={`flex-1 min-h-0 ${pdfUrl ? "" : "overflow-auto bg-gray-100 p-4"}`}
            >
              {/* REQ-2026-040 T6：A4 预览数据区严格门控——数据未到只显示行内提示，
                  正文不渲染旧数据/空壳；外壳/标题栏钮在门控之外不动 */}
              {loading ? (
                <div className="text-sm text-gray-500 p-4">生成预览中...</div>
              ) : pdfUrl ? (
                // PDF 填域分支（105 试点）：成品 PDF 直接 iframe 贴满数据区。
                // 2026-11-30 用户反馈：内置查看器工具栏（缩放/下载/打印）仍需要，
                // 不再加 #toolbar 片段隐藏——裸 blob 即可（打印 iframe 同为裸 blob）
                <div id="report-print-wrap" className="h-full w-full bg-white">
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
      <SampleExtFieldsModal
        open={extModalOpen}
        extFields={extDraftFields}
        initialExt={extDraftReady ?? undefined}
        onSubmit={handleExtSubmit}
        onCancel={() => setExtModalOpen(false)}
        loading={loading}
      />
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
