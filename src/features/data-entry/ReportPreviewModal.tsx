import { useEffect, useRef, useState } from "react";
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
import { DialogHeaderActions } from "@/components/app/dialog-header-actions";
import { useDialogMaximize } from "@/hooks/use-dialog-maximize";

/** 报告编号(RN) → 模板文件名 → public/templates 下的模板 URL。
 *  B1 Phase3 9b：RN 主数据（templatePath）改经 initReportTemplateData（SDK 取数）装载，
 *  撤 bundle JSON 快照。未 init / 无 templatePath 的类别返回 null → 组件走「暂无报告模板」分支。
 *  导出供测试断言 URL 直构行为（tests/features/data-entry/reportTemplateUrl.test.ts）。 */
export function pickTemplateUrl(categoryCode: string): string | null {
  const fname = templatePathFor(categoryCode);
  return fname ? `/templates/${encodeURIComponent(fname)}` : null;
}

interface Props {
  open: boolean;
  receipt: SampleReceipt;
  onClose: () => void;
}

/** 报告预览：docxtemplater 填充 → docx-preview 渲染 → 打印/套打。
 * 纯前端链路：模板取自 data/templates，浏览器内替换占位符，无后端。
 * 当前报告类别无模板时，提示「没有报告模板」。 */
export function ReportPreviewModal({ open, receipt, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  // REQ-2026-040 T6：初始即加载中（首帧不闪空 A4 壳；弹窗未开时本组件渲染 null，无代价）
  const [loading, setLoading] = useState(true);
  // 最大化/恢复（2026-11-27 用户需求：所有对话框标题栏加最大化钮）
  const { maximized, toggleMaximize } = useDialogMaximize();
  const [error, setError] = useState<string | null>(null);
  const [noTemplate, setNoTemplate] = useState(false);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [overlay, setOverlay] = useState(false);
  // 类别级扩展属性补录弹窗（M03.F01.I07）：当报告名称界面 schema 有字段且当前样品
  // 未覆盖对应 key 时，先弹补录窗，提交后再渲染预览。
  const [extModalOpen, setExtModalOpen] = useState(false);
  const [extDraftReady, setExtDraftReady] = useState<Record<string, string> | null>(null);
  const [extDraftSample, setExtDraftSample] = useState<Sample | null>(null);
  // 扩展字段定义来自报告名称界面 schema（ext_fields 已退役，2026-11-10）
  const [extDraftFields, setExtDraftFields] = useState<ExtFieldDefLike[]>([]);
  // 刷新钮（2026-11-27 统一对话框头）：bump 重跑预览渲染 effect
  const [reloadTick, setReloadTick] = useState(0);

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
          fetch(templateUrl),
        ]);
        if (!tplRes.ok) throw new Error("模板加载失败：" + tplRes.status);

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
        await renderPreview({ templateUrl, samples, records, org, receipt });
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "预览失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [open, receipt, reloadTick]);

  async function renderPreview({
    templateUrl,
    samples,
    records,
    org,
    receipt: rcpt,
  }: {
    templateUrl: string;
    samples: Sample[];
    records: TestRecord[];
    org: OrgInfo | null;
    receipt: SampleReceipt;
  }): Promise<void> {
    const tplRes = await fetch(templateUrl);
    if (!tplRes.ok) throw new Error("模板加载失败：" + tplRes.status);
    const arrayBuffer = await tplRes.arrayBuffer();
    // 预览合成：模板（103/104/110 等）的「样品名称」cell 来自 sample.sampleName，
    // 但用户在样品管理里实际录入的是 型号 / 等级 / 牌号（sample.model/grade/brand），
    // 这两个字段对不上 → 预览跟数据录入「压根不匹配」。
    // 这里把首样品的 sampleName 合成成 `${model} ${grade} ${brand}`，
    // 优先取 sample.ext.sampleModel/sampleGrade/sampleBrand（extFields 补录的），
    // 再回退到 sample 内建字段，最后才用 sampleName 原值。
    // 不改 DB；只改本次预览用的内存对象。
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
    const fname = templatePathFor(rcpt.categoryCode);
    const basename = fname ? fname.replace(/\.docx$/, "") : null;
    const flat = flattenForDocx(
      rcpt.categoryCode,
      basename,
      data,
      displaySamples,
      records,
    );
    // 兜底：manifest 漏登记的 {tag} 也补成「—」，避免 docxtemplater 渲染 "undefined"。
    await ensureAllDocxTagsFromBuffer(flat, arrayBuffer);
    const PizZip = (await import("pizzip")).default;
    const Docxtemplater = (await import("docxtemplater")).default;
    const { renderAsync } = await import("docx-preview");
    const zip = new PizZip(arrayBuffer);
    const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true });
    doc.render(flat);
    const filled = doc.getZip().generate({ type: "uint8array" });
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";
    await renderAsync(filled, containerRef.current, undefined, {
      inWrapper: false,
    });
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
        .report-overlay table,
        .report-overlay td,
        .report-overlay th { border-color: transparent !important; }
      `}</style>
      <div
        className={`bg-white shadow-xl w-full flex flex-col ${
          maximized
            ? "h-full max-h-full max-w-none rounded-none"
            : "rounded-lg max-w-5xl max-h-[94vh]"
        }`}
      >
        <header className="flex items-center justify-between px-5 py-3 border-b">
          <h2 className="text-base font-semibold">报告预览</h2>
          <DialogHeaderActions
            onClose={onClose}
            maximized={maximized}
            onToggleMaximize={toggleMaximize}
            onRefresh={() => setReloadTick((t) => t + 1)}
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
            <div className="flex items-center gap-4 px-5 py-2 border-b text-xs text-gray-600 flex-wrap">
              <label className="flex items-center gap-1">
                X 偏移(mm)
                <input
                  type="number"
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-16 border rounded px-1 py-0.5"
                />
              </label>
              <label className="flex items-center gap-1">
                Y 偏移(mm)
                <input
                  type="number"
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="w-16 border rounded px-1 py-0.5"
                />
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={overlay}
                  onChange={(e) => setOverlay(e.target.checked)}
                />
                套打模式（隐藏表格线，仅打数据）
              </label>
              <div className="flex-1" />
              <span className="text-gray-400">预览与打印共用同一组偏移</span>
            </div>

            {error && (
              <div className="px-5 py-2 text-sm text-red-600 bg-red-50">{error}</div>
            )}

            <div className="flex-1 overflow-auto bg-gray-100 p-4">
              {/* REQ-2026-040 T6：A4 预览数据区严格门控——数据未到只显示行内提示，
                  正文不渲染旧数据/空壳；外壳/工具栏/关闭钮在门控之外不动 */}
              {loading ? (
                <div className="text-sm text-gray-500 p-4">生成预览中...</div>
              ) : (
                <div
                  id="report-print-wrap"
                  className={`mx-auto bg-white shadow ${overlay ? "report-overlay" : ""}`}
                  style={{ width: "210mm", minHeight: "297mm" }}
                >
                  <div style={{ transform: `translate(${offsetX}mm, ${offsetY}mm)` }}>
                    <div ref={containerRef} className="report-docx-host" />
                  </div>
                </div>
              )}
            </div>

            <footer className="flex items-center justify-end gap-2 px-5 py-3 border-t bg-gray-50">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-sm border rounded hover:bg-gray-100"
              >
                关闭
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                打印
              </button>
            </footer>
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
