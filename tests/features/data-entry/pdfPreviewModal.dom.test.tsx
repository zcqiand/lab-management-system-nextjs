// 报告预览 PDF 模板架构试点（fn-ID: M03.F09.I03，v2 AcroForm 翻案批）——
// ReportPreviewModal PDF 分支。
//
// 行为标准：
//  - 试点模板（105，登记进 PDF_TEMPLATES 单件模板索引）：并发取 pdf bytes +
//    CJK 字体 bytes → renderPdfReport 填域+拍平 → 弹窗数据区渲染 <iframe>
//    而非 docx-preview 容器（域即 SSOT，不传 coords；flat 缺失 tag 的「—」
//    兜底在内核内做——覆盖见 pdfReportRender.test.ts）；
//  - 非试点模板（PDF_TEMPLATES 未登记）：走现有 docx-preview 分支原样渲染
//    （回归红线，reportPreviewLoadingGating.dom.test.tsx 同守）。
// 网络全 mock（msw node server），渲染器层 mock（renderPdfReport 本体已有
// pdfReportRender.test.ts 内核层覆盖——本文件只测弹窗分支接线）。
import { describe, expect, beforeEach, afterEach, vi, beforeAll } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { server } from "../../setup.dom";
import { installShapeAdapters } from "../../helpers/seed";
import { fnTest } from "../../fn";
import { ReportPreviewModal } from "@/features/data-entry/ReportPreviewModal";
import { PDF_TEMPLATES } from "@/data/templates/manifests";
import type { SampleReceipt } from "@/api/endpoints/model";

// 渲染器层 mock：dom 测试只测「分支接线 + iframe 展示 + 兜底传参」，
// 叠印本体由 pdfReportRender.test.ts 覆盖。
vi.mock("@/features/data-entry/pdfReportRender", () => ({
  renderPdfReport: vi.fn(async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])),
}));

// flattenForDocx 打桩底座：默认直通真身（importActual 保其余导出原样），
// 「—」兜底用例在其上 mockImplementation 删 tag 做真隔离断言。
vi.mock("@/features/data-entry/reportTemplateData", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/data-entry/reportTemplateData")>();
  return { ...actual, flattenForDocx: vi.fn(actual.flattenForDocx) };
});

// 内存饥饿下 jsdom 启动可超 10s——loadingGating 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

const PILOT_BASENAME = "105_混凝土抗压强度检测报告";

// jsdom 不实现 URL.createObjectURL/revokeObjectURL——挂上可观察的 mock（仅本文件环境）。
// 断言 blob 生命周期：渲染后 iframe 持有 blob: URL，关闭/重渲染时 revoke 防泄漏。
const revokedUrls: string[] = [];
const createdUrls: string[] = [];
let blobCounter = 0;
beforeAll(() => {
  const urlCtor = URL as unknown as {
    createObjectURL?: (b: Blob) => string;
    revokeObjectURL?: (u: string) => void;
  };
  urlCtor.createObjectURL = () => {
    const u = `blob:mock-${++blobCounter}`;
    createdUrls.push(u);
    return u;
  };
  urlCtor.revokeObjectURL = (u: string) => {
    revokedUrls.push(u);
  };
});

function receipt(categoryCode: string): SampleReceipt {
  return {
    id: "rc-pdf-1",
    contractId: "c-1",
    commissionCode: "WT-PDF-001",
    commissionDate: "2026-11-30",
    categoryCode,
    receivedBy: "实验员",
    sampleSource: "施工送检",
    testCategory: "委托检验",
    flowStatus: "data_entry",
    flowHistory: [],
    createdAt: "2026-11-30T00:00:00Z",
    updatedAt: "2026-11-30T00:00:00Z",
  } as unknown as SampleReceipt;
}

/** report-names 主数据：categoryCode → templatePath（initReportTemplateData 装载源）。 */
function mockReportNames(items: Array<{ code: string; templatePath: string }>): void {
  server.use(
    http.get("*/api/report-names", () =>
      HttpResponse.json({
        items: items.map((it, i) => ({
          id: `rn-pdf-${i}`,
          code: it.code,
          name: `报告名称 ${it.code}`,
          fullName: `检测报告 ${it.code}`,
          sortOrder: i,
          templatePath: it.templatePath,
        })),
        page: 1,
        pageSize: 200,
        total: items.length,
      }),
    ),
  );
}

/** 试点模板 mock：单件模板 pdf / CJK 字体 bytes。
 *  试点判定走 manifests.ts 的 PDF_TEMPLATES 构建期索引（域即 SSOT，无 coords）。 */
function mockPdfAssets(): void {
  server.use(
    http.get(
      /\/templates\/[^/]+\.pdf$/,
      () =>
        new HttpResponse(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
          headers: { "Content-Type": "application/pdf" },
        }),
    ),
    http.get(
      /\/fonts\/NotoSerifSC-Regular\.ttf$/,
      () =>
        new HttpResponse(new Uint8Array([0x00, 0x01, 0x00, 0x00]), {
          headers: { "Content-Type": "font/ttf" },
        }),
    ),
  );
}

beforeEach(async () => {
  cleanup();
  createdUrls.length = 0;
  installShapeAdapters(server);
  // renderPdfReport mock 调用记录逐用例清零：vi.fn 实例跨用例共享，不清零则
  // calls[0] / toHaveBeenCalledTimes 会拖上前用例的调用（coords 用例打桩断言
  // 与竞态用例计数都被此坑过）
  const { renderPdfReport } = await import("@/features/data-entry/pdfReportRender");
  vi.mocked(renderPdfReport).mockClear();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

describe("ReportPreviewModal PDF 分支（105 试点，M03.F09.I03）", () => {
  fnTest(
    ["M03.F09.I03"],
    "试点模板：渲染 <iframe>（blob URL）而非 docx-preview 容器",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );

      await waitFor(() => {
        expect(screen.getByText("生成预览中...")).toBeInTheDocument();
      });

      // PDF 分支完成：数据区渲染 iframe（blob URL），无 docx-preview 容器
      await waitFor(
        () => {
          const iframe = document.querySelector("iframe");
          expect(iframe, "PDF 分支应渲染 iframe").toBeTruthy();
          expect((iframe as HTMLIFrameElement).src).toMatch(/^blob:/);
        },
        { timeout: 10_000 },
      );
      expect(document.querySelector(".report-docx-host")).toBeNull();
      expect(document.getElementById("report-print-wrap")).toBeTruthy();
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "ext 补录弹窗退役（2026-12-01 用户裁定：养护条件/龄期已在样品维护录入）——报告名称挂了界面 schema 且样品 ext 未覆盖也直接渲染预览，不再先弹类别参数补录",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      server.use(
        http.get("*/api/samples", () =>
          HttpResponse.json({
            items: [
              { id: "s-pdf-1", sampleCode: "YB-PDF-1", receiptId: "rc-pdf-1", ext: {} },
            ],
            page: 1,
            pageSize: 100,
            total: 1,
          }),
        ),
        http.get("*/api/report-name-interfaces", () =>
          HttpResponse.json({
            items: [
              {
                id: "rif-pdf-1",
                code: "RIF-105",
                name: "混凝土扩展属性",
                config: {
                  fields: [
                    {
                      field: "curingCondition",
                      label: "养护条件",
                      type: "select",
                      options: ["自然养护", "标准养护"],
                    },
                    { field: "age", label: "龄期", type: "input" },
                  ],
                },
              },
            ],
            page: 1,
            pageSize: 200,
            total: 1,
          }),
        ),
        http.get("*/api/report-name-interfaces/links", () =>
          HttpResponse.json({
            items: [
              {
                id: "rl-pdf-1",
                reportNameCode: "RN-105-1",
                reportNameInterfaceCode: "RIF-105",
              },
            ],
            page: 1,
            pageSize: 200,
            total: 1,
          }),
        ),
      );
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );
      await waitFor(
        () => {
          expect(document.querySelector('iframe[title="报告预览 PDF"]')).toBeTruthy();
        },
        { timeout: 10_000 },
      );
      expect(screen.queryByText(/类别参数补录/)).toBeNull();
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "传参形状：renderPdfReport 收 {pdfBytes, flat, fontBytes}——域即 SSOT 不传 coords",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      const { renderPdfReport: mockedRender } =
        await import("@/features/data-entry/pdfReportRender");
      const mock = vi.mocked(mockedRender);
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );

      await waitFor(() => expect(mock).toHaveBeenCalled(), { timeout: 10_000 });
      // 试点判定真源：105 在 PDF_TEMPLATES 登记（gen-template-index 生成面）
      expect(PDF_TEMPLATES).toContain(PILOT_BASENAME);
      const input = mock.mock.calls[0]![0] as unknown as Record<string, unknown>;
      // v2 契约：coords 不进渲染器（域是唯一几何真源）
      expect(input).not.toHaveProperty("coords");
      expect(input.pdfBytes).toBeTruthy();
      expect(input.fontBytes).toBeTruthy();
      expect(typeof input.flat).toBe("object");
      // flat 与模板域的「—」兜底属内核职责（flat 缺 tag 由内核按域名补「—」），
      // 覆盖见 pdfReportRender.test.ts——本文件只断言弹窗把 flat 原样递进
      expect(input.flat).not.toBeNull();
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "PDF 预览保留内置查看器工具栏：预览 iframe 裸 blob（无 #toolbar 片段，2026-11-30 用户反馈：缩放/下载工具栏仍需要），打印 iframe 同为裸 blob",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );
      const preview = (await waitFor(() => {
        const el = document.querySelector(
          'iframe[title="报告预览 PDF"]',
        ) as HTMLIFrameElement | null;
        expect(el).toBeTruthy();
        return el!;
      })) as HTMLIFrameElement;
      expect(preview.src).toMatch(/^blob:.+$/);
      expect(preview.src, "预览不得再加 #toolbar 片段隐藏内置工具栏").not.toContain("#");
      const printIframe = document.querySelector(
        'iframe[title="报告打印 PDF"]',
      ) as HTMLIFrameElement;
      expect(printIframe.src).not.toContain("#");
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "v1 叠印遗留面退役：无 X/Y 偏移/套打工具栏、无底部 关闭/打印 footer（2026-11-30 用户反馈）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );
      await waitFor(
        () => {
          expect(document.querySelector('iframe[title="报告预览 PDF"]')).toBeTruthy();
        },
        { timeout: 10_000 },
      );
      expect(screen.queryByText("X 偏移(mm)")).toBeNull();
      expect(screen.queryByText(/套打模式/)).toBeNull();
      expect(document.querySelector("footer")).toBeNull();
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "弹窗可拖拽：点住标题栏移动（2026-11-30 用户需求）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );
      await waitFor(
        () => {
          expect(document.querySelector('iframe[title="报告预览 PDF"]')).toBeTruthy();
        },
        { timeout: 10_000 },
      );
      const heading = screen.getByText("报告预览", { exact: true }) as HTMLElement;
      const headerBar = heading.parentElement as HTMLElement;
      const panel = headerBar.parentElement as HTMLElement;
      expect(panel.style.transform).toBe("");
      fireEvent.pointerDown(headerBar, { clientX: 100, clientY: 100, button: 0 });
      fireEvent.pointerMove(window, { clientX: 140, clientY: 130 });
      fireEvent.pointerUp(window, { clientX: 140, clientY: 130 });
      expect(panel.style.transform).toContain("translate(40px");
      expect(panel.style.transform).toContain("30px");
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "打开即有最小高度：面板 min-h-[70vh]（2026-11-30 用户反馈：默认高度太小——加载态内容矮把弹窗压扁）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );
      const panel = (await waitFor(() => {
        const heading = document.querySelector("h2");
        expect(heading?.textContent).toBe("报告预览");
        return heading!.parentElement!.parentElement!;
      })) as HTMLElement;
      expect(panel.className, "面板须挂最小高度（打开即不矮）").toContain("min-h-[70vh]");
    },
  );

  fnTest(["M03.F09.I03"], "关闭弹窗后 blob URL 被 revoke（防泄漏）", async () => {
    mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
    mockPdfAssets();
    const { unmount } = render(
      <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
    );
    await waitFor(
      () => {
        expect(document.querySelector("iframe")).toBeTruthy();
      },
      { timeout: 10_000 },
    );
    const iframe = document.querySelector("iframe") as HTMLIFrameElement;
    // 预览 iframe 的 src 带 #toolbar 片段（Chromium 内置工具栏隐藏），blob 本体去片段再比
    const blobUrl = iframe.src.split("#")[0]!;
    unmount();
    expect(revokedUrls).toContain(blobUrl);
  });

  fnTest(
    ["M03.F09.I03"],
    "竞态：旧 run 晚完成不得覆盖新 run 的 blob（cancelled 贯穿 renderPreview 全 await 链）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      const { renderPdfReport: mockedRender } =
        await import("@/features/data-entry/pdfReportRender");
      const mock = vi.mocked(mockedRender);
      // 可控 deferred registry：renderPdfReport 第 N 次调用的 promise 由测试按序
      // 手动 resolve——制造「旧 run 晚完成」时序（首拉字体 vs 缓存命中可致此序）。
      const deferreds: Array<{ resolve: (v: Uint8Array) => void }> = [];
      mock.mockImplementation(() => {
        let resolve!: (v: Uint8Array) => void;
        const promise = new Promise<Uint8Array>((res) => {
          resolve = res;
        });
        deferreds.push({ resolve });
        return promise;
      });
      try {
        const { rerender } = render(
          <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
        );
        await waitFor(() => expect(mock).toHaveBeenCalledTimes(1), { timeout: 10_000 });
        // 切单据：同 DOM、新 receipt 对象（同 pilot categoryCode）→ effect 重跑，
        // cleanup revoke + cancelled=true，旧 run（第 1 调）仍在 renderPdfReport 内挂起
        rerender(
          <ReportPreviewModal
            open
            receipt={{ ...receipt("RN-105-1"), id: "rc-pdf-2" }}
            onClose={() => {}}
          />,
        );
        await waitFor(() => expect(mock).toHaveBeenCalledTimes(2), { timeout: 10_000 });
        // 新 run（B）先完成 → iframe 出现，记下 src_B
        deferreds[1]!.resolve(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]));
        await waitFor(
          () => {
            expect(document.querySelector("iframe")).toBeTruthy();
          },
          { timeout: 10_000 },
        );
        // 预览 iframe 的 src 带 #toolbar 片段（Chromium 内置工具栏隐藏），
        // blob 本体去片段再比
        const srcB = (document.querySelector("iframe") as HTMLIFrameElement).src.split(
          "#",
        )[0]!;
        expect(srcB).toMatch(/^blob:/);
        // 旧 run（A）晚完成——取消语义必须静默放弃：不得 createObjectURL、
        // 不得 setPdfBlobUrl（否则 revoke 掉 B 并把错误单据 A 静默展示）
        deferreds[0]!.resolve(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]));
        await new Promise((r) => setTimeout(r, 100));
        expect(
          (document.querySelector("iframe") as HTMLIFrameElement).src.split("#")[0],
          "旧 run 晚完成不得覆盖新 run 的 blob",
        ).toBe(srcB);
        expect(createdUrls, "被取消的旧 run 不得产出 blob URL").toEqual([srcB]);
      } finally {
        mock.mockReset();
        mock.mockImplementation(
          async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
        );
      }
    },
  );
});

// —— 打印分流（M03.F09.I03）：PDF 路径走打印专用 iframe，docx 路径维持 window.print ——
//
// jsdom 的 iframe 挂载后即有 contentWindow（与资源加载无关），但 window.print
// 未实现——对两处分别挂可观察 spy：打印专用 iframe 的 contentWindow.print 用
// defineProperty 覆写（jsdom Window 自有属性可覆写），window.print 用 spyOn。

describe("打印分流（M03.F09.I03）", () => {
  /** 对打印专用 iframe 的 contentWindow.print 挂 spy，返回该 spy 供断言。 */
  function spyPrintOnIframe(iframe: HTMLIFrameElement): ReturnType<typeof vi.fn> {
    const win = iframe.contentWindow as (Window & { print?: () => void }) | null;
    expect(win, "jsdom 挂载后的 iframe 应有 contentWindow").toBeTruthy();
    const spy = vi.fn();
    Object.defineProperty(win, "print", {
      value: spy,
      configurable: true,
      writable: true,
    });
    return spy;
  }

  fnTest(
    ["M03.F09.I03"],
    "PDF 路径点「打印」：不调 window.print，触发打印专用 iframe 的 contentWindow.print",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPdfAssets();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );

      // PDF 分支就绪：打印专用 iframe（隐藏，随 pdfUrl 常驻挂载）已出现在 DOM
      const printIframe = (await waitFor(
        () => {
          const el = document.querySelector(
            'iframe[title="报告打印 PDF"]',
          ) as HTMLIFrameElement | null;
          expect(el).toBeTruthy();
          return el!;
        },
        { timeout: 10_000 },
      )) as HTMLIFrameElement;
      const iframePrint = spyPrintOnIframe(printIframe);
      const winPrint = vi.spyOn(window, "print").mockImplementation(() => {});

      fireEvent.click(screen.getByRole("button", { name: "打印" }));

      expect(iframePrint).toHaveBeenCalledTimes(1);
      expect(winPrint).not.toHaveBeenCalled();
      winPrint.mockRestore();
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "docx 回退路径点「打印」：维持 window.print()（回归守卫）",
    async () => {
      mockReportNames([{ code: "RN-110-1", templatePath: "110_防水卷材检测报告.docx" }]);
      const docxBytes = readFileSync(
        resolve(__dirname, "../../../public/templates/110_防水卷材检测报告.docx"),
      );
      server.use(
        http.get(
          /\/templates\/[^/]+\.docx$/,
          () =>
            new HttpResponse(new Uint8Array(docxBytes), {
              headers: {
                "Content-Type":
                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              },
            }),
        ),
      );
      render(
        <ReportPreviewModal open receipt={receipt("RN-110-1")} onClose={() => {}} />,
      );

      await waitFor(
        () => {
          expect(document.querySelector(".report-docx-host")?.innerHTML).not.toBe("");
        },
        { timeout: 15_000 },
      );
      expect(document.querySelector('iframe[title="报告打印 PDF"]')).toBeNull();
      const winPrint = vi.spyOn(window, "print").mockImplementation(() => {});

      fireEvent.click(screen.getByRole("button", { name: "打印" }));

      expect(winPrint).toHaveBeenCalledTimes(1);
      winPrint.mockRestore();
    },
  );
});

describe("非试点模板回退 docx-preview 分支（M03.F09.I03）", () => {
  fnTest(
    ["M03.F09.I03"],
    "PDF_TEMPLATES 未登记的模板（110）：不渲染 iframe，走 docx-preview 容器",
    async () => {
      mockReportNames([{ code: "RN-110-1", templatePath: "110_防水卷材检测报告.docx" }]);
      // 真 docx 走真渲染链（与 reportTemplateRender.test.ts 同源模板文件）
      const docxBytes = readFileSync(
        resolve(__dirname, "../../../public/templates/110_防水卷材检测报告.docx"),
      );
      server.use(
        http.get(
          /\/templates\/[^/]+\.docx$/,
          () =>
            new HttpResponse(new Uint8Array(docxBytes), {
              headers: {
                "Content-Type":
                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              },
            }),
        ),
      );
      render(
        <ReportPreviewModal open receipt={receipt("RN-110-1")} onClose={() => {}} />,
      );

      // docx 回退：容器挂载且完成渲染（docx-preview 产出 .docx-wrapper），无 iframe
      await waitFor(
        () => {
          expect(document.querySelector(".report-docx-host")?.innerHTML).not.toBe("");
        },
        { timeout: 15_000 },
      );
      expect(document.querySelector("iframe")).toBeNull();
    },
  );
});
