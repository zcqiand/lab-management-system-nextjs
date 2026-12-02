// 报告预览 PDF 模板架构试点（fn-ID: M03.F09.I03）——ReportPreviewModal PDF 分支
// （print 立项批次 Task 11 换调：旧「docx→背景 PDF+坐标叠印」本地管线退役，
// PDF 分支改走同源薄代理 /api/print/* → print 渲染服务 5215）。
//
// 行为标准：
//  - 试点模板（105，登记进 PDF_TEMPLATES 单件模板索引）：经代理链
//    GET /api/print/templates（manifest 反查 templateCode，无登记 → 显式
//    「模板未登记」）→ GET /api/print/templates/{code}/schema（fieldKeys）
//    → POST /api/print/render {templateCode, fields} → 成品 PDF blob →
//    弹窗数据区渲染 <iframe> 而非 docx-preview 容器；
//  - 非试点模板（PDF_TEMPLATES 未登记）：走现有 docx-preview 分支原样渲染
//    （回归红线，reportPreviewLoadingGating.dom.test.tsx 同守）；
//  - print 上游不可达/5xx → 弹窗显式报错「打印服务不可达」（不静默降级）。
// 网络全 mock（msw node server）——本文件只测弹窗分支接线与代理载荷形状。
import { describe, it, expect, beforeEach, afterEach, vi, beforeAll } from "vitest";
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

/** print 渲染服务 mock（经同源薄代理 /api/print/*，Task 10）：
 *  - GET /api/print/templates → manifest 清单（缺省含 105 条目，code/fileName）；
 *  - GET /api/print/templates/105/schema → fieldKeys（schema 端点响应形状）；
 *  - POST /api/print/render → 最小 PDF 字节（onRender 可拦截请求体/改回错误面）。
 *  试点判定仍走 manifests.ts 的 PDF_TEMPLATES 构建期索引（弹窗分支选择器不变）。 */
const RENDER_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e]);
const SCHEMA_KEYS = ["jgmc", "bgmc", "wtdw", "bgbh", "p0_ybbh", "p0_kyqd0"];

function pdfOkResponse() {
  return new HttpResponse(RENDER_PDF_BYTES, {
    headers: { "Content-Type": "application/pdf" },
  });
}

function mockPrintService(
  opts: {
    manifest?: Array<{ code: string; fileName: string; name: string; version: number }>;
    fieldKeys?: string[];
    /** 拦截 render 请求（可捕获载荷/改回 503 等）；缺省回最小 PDF 字节。 */
    onRender?: (req: Request) => Promise<Response> | Response;
  } = {},
): void {
  server.use(
    http.get("*/api/print/templates", () =>
      HttpResponse.json(
        opts.manifest ?? [
          {
            code: "105",
            fileName: `${PILOT_BASENAME}.pdf`,
            name: "混凝土抗压强度检测报告",
            version: 1,
          },
        ],
      ),
    ),
    http.get("*/api/print/templates/105/schema", () =>
      HttpResponse.json({ code: "105", fieldKeys: opts.fieldKeys ?? SCHEMA_KEYS }),
    ),
    http.post("*/api/print/render", (ctx) =>
      opts.onRender ? opts.onRender(ctx.request) : pdfOkResponse(),
    ),
  );
}

beforeEach(async () => {
  cleanup();
  createdUrls.length = 0;
  installShapeAdapters(server);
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
      mockPrintService();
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
      mockPrintService();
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
    "传参形状：render 载荷 {templateCode, fields}——fields 键面与 schema fieldKeys 对称差清零",
    async () => {
      let renderBody: unknown = null;
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPrintService({
        onRender: async (req) => {
          renderBody = await req.json();
          return pdfOkResponse();
        },
      });
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );

      await waitFor(
        () => {
          expect(document.querySelector('iframe[title="报告预览 PDF"]')).toBeTruthy();
        },
        { timeout: 10_000 },
      );
      // 试点判定真源：105 在 PDF_TEMPLATES 登记（gen-template-index 生成面）
      expect(PDF_TEMPLATES).toContain(PILOT_BASENAME);
      expect(renderBody, "render 载荷须已被代理捕获").not.toBeNull();
      const body = renderBody as {
        templateCode: unknown;
        fields: Record<string, unknown>;
      };
      // templateCode 来自 print 服务 manifest 反查（105_….docx → code "105"）
      expect(body.templateCode).toBe("105");
      expect(typeof body.fields).toBe("object");
      // fields 键 ⊆ schema fieldKeys（不多——多键 400 FIELD_SCHEMA_MISMATCH）
      for (const key of Object.keys(body.fields)) {
        expect(
          SCHEMA_KEYS,
          `fields 键 ${key} 不在 schema fieldKeys（对称差非零）`,
        ).toContain(key);
      }
      // schema 键全覆盖（不少——缺键同 400 对称差）
      for (const key of SCHEMA_KEYS) {
        expect(body.fields, `schema 键 ${key} 须在 fields 载荷内`).toHaveProperty(key);
      }
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "PDF 预览保留内置查看器工具栏：预览 iframe 裸 blob（无 #toolbar 片段，2026-11-30 用户反馈：缩放/下载工具栏仍需要），打印 iframe 同为裸 blob",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPrintService();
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
      mockPrintService();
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
      mockPrintService();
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
    "打开即有最小高度：面板 min-h-[92vh]（2026-11-30 用户反馈压扁抬地板 70vh；2026-12-02 用户「高度再高一点」抬至 92vh——PDF 分支 wrapper absolute 后数据区零内容高度，面板实际停在 min-h 地板上）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPrintService();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );
      const panel = (await waitFor(() => {
        const heading = document.querySelector("h2");
        expect(heading?.textContent).toBe("报告预览");
        return heading!.parentElement!.parentElement!;
      })) as HTMLElement;
      expect(panel.className, "面板须挂最小高度（打开即不矮）").toContain("min-h-[92vh]");
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "PDF 预览贴满数据区：wrapper 绝对定位填充（2026-12-02 用户报「预览刚开始打开高度没有撑到底」——面板高度 auto 下百分比高度链（flex-1→h-full→iframe 100%）解析不定，iframe 回落默认 150px；绝对定位 inset-0 不依赖百分比链，数据区挂 relative 作包含块）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPrintService();
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );
      await waitFor(
        () => {
          expect(document.querySelector('iframe[title="报告预览 PDF"]')).toBeTruthy();
        },
        { timeout: 10_000 },
      );
      const wrap = document.getElementById("report-print-wrap") as HTMLElement;
      expect(
        wrap.className,
        "wrapper 须绝对定位填充（absolute inset-0，非 h-full 百分比链）",
      ).toContain("absolute");
      expect(wrap.className).toContain("inset-0");
      const dataArea = wrap.parentElement as HTMLElement;
      expect(dataArea.className, "数据区须挂 relative 作 wrapper 的包含块").toContain(
        "relative",
      );
    },
  );

  fnTest(["M03.F09.I03"], "关闭弹窗后 blob URL 被 revoke（防泄漏）", async () => {
    mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
    mockPrintService();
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
      // 可控 gate registry：render 代理第 N 次请求挂起，由测试按序放行——
      // 制造「旧 run 晚完成」时序（新 run 先返回、旧 run 后返回）。
      const renderGates: Array<() => void> = [];
      mockPrintService({
        onRender: async () => {
          await new Promise<void>((resolve) => renderGates.push(resolve));
          return pdfOkResponse();
        },
      });
      try {
        const { rerender } = render(
          <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
        );
        await waitFor(() => expect(renderGates.length).toBe(1), { timeout: 10_000 });
        // 切单据：同 DOM、新 receipt 对象（同 pilot categoryCode）→ effect 重跑，
        // cleanup revoke + cancelled=true，旧 run（第 1 调）仍在 render 请求内挂起
        rerender(
          <ReportPreviewModal
            open
            receipt={{ ...receipt("RN-105-1"), id: "rc-pdf-2" }}
            onClose={() => {}}
          />,
        );
        await waitFor(() => expect(renderGates.length).toBe(2), { timeout: 10_000 });
        // 新 run（B）先完成 → iframe 出现，记下 src_B
        renderGates[1]!();
        await waitFor(
          () => {
            expect(document.querySelector("iframe")).toBeTruthy();
          },
          { timeout: 10_000 },
        );
        const srcB = (document.querySelector("iframe") as HTMLIFrameElement).src.split(
          "#",
        )[0]!;
        expect(srcB).toMatch(/^blob:/);
        // 旧 run（A）晚完成——取消语义必须静默放弃：不得 createObjectURL、
        // 不得 setPdfBlobUrl（否则 revoke 掉 B 并把错误单据 A 静默展示）
        renderGates[0]!();
        await new Promise((r) => setTimeout(r, 100));
        expect(
          (document.querySelector("iframe") as HTMLIFrameElement).src.split("#")[0],
          "旧 run 晚完成不得覆盖新 run 的 blob",
        ).toBe(srcB);
        expect(createdUrls, "被取消的旧 run 不得产出 blob URL").toEqual([srcB]);
      } finally {
        // 放行残余挂起请求，防 msw/vitest 收尾悬挂
        for (const gate of renderGates) gate();
      }
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "print 上游 503 → 弹窗显式报错「打印服务不可达」（不静默降级 docx 分支、不出 iframe）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPrintService({
        onRender: () =>
          new HttpResponse(JSON.stringify({ code: "INTERNAL_ERROR", message: "boom" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }),
      });
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );

      await waitFor(
        () => {
          expect(screen.getByText("打印服务不可达")).toBeInTheDocument();
        },
        { timeout: 10_000 },
      );
      // 失败即失败：不静默降级 docx 渲染，也不出任何 PDF iframe
      expect(document.querySelector("iframe")).toBeNull();
      expect(document.querySelector(".report-docx-host")?.innerHTML ?? "").toBe("");
    },
  );

  fnTest(
    ["M03.F09.I03"],
    "模板文件在 print 服务 manifest 无登记 → 弹窗显式报错「模板未登记」（禁按数字前缀推导兜底）",
    async () => {
      mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
      mockPrintService({
        manifest: [
          {
            code: "999",
            fileName: "999_未登记占位模板.pdf",
            name: "未登记占位",
            version: 1,
          },
        ],
      });
      render(
        <ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />,
      );

      await waitFor(
        () => {
          expect(screen.getByText("模板未登记")).toBeInTheDocument();
        },
        { timeout: 10_000 },
      );
      expect(document.querySelector("iframe")).toBeNull();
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
      mockPrintService();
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

// —— 样品/检测记录拉取失败不静默吞（2026-12-02 修复批 ⑤，工程钉不挂 fn ID）——
// 现状指纹：samples/test-records 两拉取挂 .catch(() => [])，接口挂了也照常出
// 「全 —」假报告；收口语义=与 init 同策略：拉取失败走既有 error 态（红条显式
// 报错），不静默降级空数据。断言面：samples 500 → .text-red-600 错误条出现，
// 且不出 iframe（PDF 分支不渲染假报告）。
describe("样品/检测记录拉取失败 → 显式报错（不静默降级空数据假报告）", () => {
  it("samples 接口 500 → 弹窗红条显式报错，不出 iframe", async () => {
    mockReportNames([{ code: "RN-105-1", templatePath: `${PILOT_BASENAME}.docx` }]);
    mockPrintService();
    server.use(
      http.get("*/api/samples*", () =>
        HttpResponse.json({ code: "INTERNAL_ERROR", message: "boom" }, { status: 500 }),
      ),
    );
    render(<ReportPreviewModal open receipt={receipt("RN-105-1")} onClose={() => {}} />);

    await waitFor(
      () => {
        expect(document.querySelector(".text-red-600")).not.toBeNull();
      },
      { timeout: 10_000 },
    );
    expect(document.querySelector("iframe")).toBeNull();
  });
});
