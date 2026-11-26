// 批 P2-F：renderChangelogDraft 纯渲染钉——机读 ImportSummary 聚合成
// CHANGELOG 草稿（草稿只进 _work，正式件人誊抄）。空输入 throw（空输入
// 报阻在渲染层先钉）；同步清单骨架行（shared/contract-test 两占位）由
// 「后端 API 端点增/改/删必须同步 contract-test 仓」纪律背书。
import { describe, expect, it } from "vitest";
import { renderChangelogDraft } from "@/lib/standard-gen/changelog-draft";
import type { ImportSummary } from "@/lib/standard-gen/import-summary";

const techReq: ImportSummary = {
  tool: "tech-req",
  acceptedNew: 31,
  skippedExisting: 2,
  medCount: 5,
  rejectedCount: 1,
  retiredCount: 4,
  supersededCodes: [],
};

const iface: ImportSummary = {
  tool: "interface-config",
  acceptedNew: 1,
  skippedExisting: 4,
  medCount: 2,
  rejectedCount: 0,
  retiredCount: 0,
  supersededCodes: ["sri-ce-001", "sri-ce-002"],
};

describe("renderChangelogDraft", () => {
  it("每来源一行计数（acceptedNew/skip/MED/rejected），tech-req 另带退役计数", () => {
    const draft = renderChangelogDraft("批P2-demo", [techReq, iface]);
    expect(draft).toContain("# 批P2-demo CHANGELOG 草稿");
    expect(draft).toContain("tech-req");
    expect(draft).toContain("31");
    expect(draft).toContain("2");
    expect(draft).toContain("5");
    expect(draft).toContain("1");
    expect(draft).toContain("4"); // retiredCount
    expect(draft).toContain("interface-config");
  });
  it("supersededCodes 非空 → 列「真实换版」code 清单", () => {
    const draft = renderChangelogDraft("批P2-demo", [iface]);
    expect(draft).toContain("真实换版");
    expect(draft).toContain("sri-ce-001");
    expect(draft).toContain("sri-ce-002");
  });
  it("含「人补语义描述」与「人誊抄」占位", () => {
    const draft = renderChangelogDraft("批P2-demo", [techReq]);
    expect(draft).toContain("人补语义描述");
    expect(draft).toContain("人誊抄");
  });
  it("含同步清单骨架行（shared/contract-test 两占位）", () => {
    const draft = renderChangelogDraft("批P2-demo", [techReq]);
    expect(draft).toContain("shared");
    expect(draft).toContain("contract-test");
  });
  it("空 summaries → throw（空输入报阻在渲染层先钉）", () => {
    expect(() => renderChangelogDraft("批P2-demo", [])).toThrow();
  });
});
