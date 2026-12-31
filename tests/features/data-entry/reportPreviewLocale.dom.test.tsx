// 报告预览 locale 接线（六语化批 2026-12-31 Task 10，工程设施测试不挂 fn ID）——
// ReportPreviewModal 打开报告预览时：
//  - render 调用带 Accept-Language 头（当前 UI locale；print 侧按头选模板语种）；
//  - 机构信息 org 字段（fields.jgmc）取 per-locale ORG_INFO 条目。
// mock fetch 形状照 pdfPreviewModal.dom.test.tsx（msw 全 mock，零真后端零真 print）。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { server } from "../../setup.dom";
import { installShapeAdapters } from "../../helpers/seed";
import { ReportPreviewModal } from "@/features/data-entry/ReportPreviewModal";
import { setLocale } from "@/i18n";
import { REPORT_PREVIEW_MESSAGES } from "@/i18n/inner-report-preview-messages";
import { ORG_INFO } from "@/features/data-entry/org-info";
import type { SampleReceipt } from "@/api/endpoints/model";

// 内存饥饿下 jsdom 启动可超 10s——loadingGating 同款文件级放宽
vi.setConfig({ testTimeout: 60_000 });

const PILOT_BASENAME = "105_混凝土抗压强度检测报告";
const RENDER_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e]);
const SCHEMA_KEYS = ["jgmc", "bgmc", "wtdw", "bgbh"];

// jsdom 不实现 URL.createObjectURL——挂可观察 mock（pdfPreviewModal 同款）
let blobCounter = 0;
beforeAll0();
function beforeAll0(): void {
  const urlCtor = URL as unknown as {
    createObjectURL?: (b: Blob) => string;
    revokeObjectURL?: (u: string) => void;
  };
  urlCtor.createObjectURL = () => `blob:mock-locale-${++blobCounter}`;
  urlCtor.revokeObjectURL = () => {};
}

function receipt(): SampleReceipt {
  return {
    id: "rc-locale-1",
    contractId: "c-1",
    commissionCode: "WT-LOCALE-001",
    commissionDate: "2026-12-31",
    categoryCode: "RN-105-1",
    receivedBy: "实验员",
    sampleSource: "施工送检",
    testCategory: "委托检验",
    flowStatus: "data_entry",
    flowHistory: [],
    createdAt: "2026-12-31T00:00:00Z",
    updatedAt: "2026-12-31T00:00:00Z",
  } as unknown as SampleReceipt;
}

/** render 请求捕获：accept-language 头 + body（templateCode/fields）。 */
interface RenderCapture {
  acceptLanguage: string | null;
  body: { templateCode?: string; fields?: Record<string, unknown> };
}

/** 全链 mock + render 捕获（report-names 主数据带 templatePath → print 三步链）。 */
function mockChain(captured: RenderCapture[]): void {
  server.use(
    http.get("*/api/report-names", () =>
      HttpResponse.json({
        items: [
          {
            id: "rn-locale-1",
            code: "RN-105-1",
            name: "混凝土抗压强度检测报告",
            fullName: "混凝土抗压强度检测报告",
            sortOrder: 0,
            templatePath: `${PILOT_BASENAME}.docx`,
          },
        ],
        page: 1,
        pageSize: 200,
        total: 1,
      }),
    ),
    http.get("*/api/print/templates", () =>
      HttpResponse.json([
        {
          code: "105",
          fileName: `${PILOT_BASENAME}.pdf`,
          name: "混凝土抗压强度检测报告",
          version: 1,
        },
      ]),
    ),
    http.get("*/api/print/templates/105/schema", () =>
      HttpResponse.json({ code: "105", fieldKeys: SCHEMA_KEYS }),
    ),
    http.post("*/api/print/render", async (ctx) => {
      captured.push({
        acceptLanguage: ctx.request.headers.get("accept-language"),
        body: (await ctx.request.json()) as {
          templateCode?: string;
          fields?: Record<string, unknown>;
        },
      });
      return new HttpResponse(RENDER_PDF_BYTES, {
        headers: { "Content-Type": "application/pdf" },
      });
    }),
  );
}

/** 挂载 → 等 PDF 分支完成（iframe blob URL）→ 返回捕获面。 */
async function mountAndRender(
  captured: RenderCapture[],
  generatingText: string,
): Promise<void> {
  render(<ReportPreviewModal open receipt={receipt()} onClose={() => {}} />);
  // 加载态文案随 locale 走 t("reportPreview.generating")——传当前语种对应串
  await screen.findByText(generatingText);
  await waitFor(
    () => {
      const iframe = document.querySelector("iframe");
      expect(iframe, "PDF 分支应渲染 iframe").toBeTruthy();
      expect((iframe as HTMLIFrameElement).src).toMatch(/^blob:/);
    },
    { timeout: 10_000 },
  );
  expect(captured.length, "render 恰发一次").toBe(1);
}

beforeEach(() => {
  cleanup();
  installShapeAdapters(server);
});

afterEach(() => {
  cleanup();
  setLocale("zh-CN"); // locale 全局态复位，防跨用例泄漏
  server.resetHandlers();
});

describe("ReportPreviewModal locale 接线（六语化批 Task 10）", () => {
  it("locale=en：render 带 Accept-Language: en，fields.jgmc = 英文机构名", async () => {
    setLocale("en");
    const captured: RenderCapture[] = [];
    mockChain(captured);
    await mountAndRender(
      captured,
      REPORT_PREVIEW_MESSAGES.en["reportPreview.generating"],
    );
    expect(captured[0]!.acceptLanguage, "render 须带 accept-language: en").toBe("en");
    expect(captured[0]!.body.templateCode).toBe("105");
    expect(captured[0]!.body.fields?.jgmc, "机构名须取 en 条目").toBe(
      ORG_INFO.en.orgName,
    );
  });

  it("locale=zh-CN（默认）：render 带 Accept-Language: zh-CN，fields.jgmc = 中文机构名", async () => {
    const captured: RenderCapture[] = [];
    mockChain(captured);
    await mountAndRender(
      captured,
      REPORT_PREVIEW_MESSAGES["zh-CN"]["reportPreview.generating"],
    );
    expect(captured[0]!.acceptLanguage, "render 须带 accept-language: zh-CN").toBe(
      "zh-CN",
    );
    expect(captured[0]!.body.fields?.jgmc, "机构名须取 zh-CN 条目").toBe(
      ORG_INFO["zh-CN"].orgName,
    );
  });

  it("弹窗开着切 locale：effect 重跑触发第二次 render，带新 AL 头与新 jgmc", async () => {
    // ReportPreviewModal 主 effect 依赖 locale——切换语种时预览整链重跑
    //（AL 头与 jgmc 同步翻语，不留旧语预览挂旧弹窗）。pre-fix 下 effect 不重跑
    //（locale 缺出 deps）→ 第二次 render 不发生 → 本用例红。
    setLocale("zh-CN");
    const captured: RenderCapture[] = [];
    mockChain(captured);
    await mountAndRender(
      captured,
      REPORT_PREVIEW_MESSAGES["zh-CN"]["reportPreview.generating"],
    );
    setLocale("en"); // 弹窗仍开：locale 翻转必须触发重渲染
    await waitFor(
      () => {
        expect(
          captured.length,
          "locale 切换须触发第二次 render 调用",
        ).toBe(2);
      },
      { timeout: 10_000 },
    );
    expect(captured[1]!.acceptLanguage, "第二次 render 须带 accept-language: en").toBe("en");
    expect(captured[1]!.body.fields?.jgmc, "机构名须翻 en 条目").toBe(
      ORG_INFO.en.orgName,
    );
  });
});
