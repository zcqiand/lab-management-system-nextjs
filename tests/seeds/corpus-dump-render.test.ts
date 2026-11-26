// 批 P1-D（产线优化批 1）：corpus:dump 纯函数测试面。
// 输出形状照 dump-r15-corpus.py 实况钉死（===== std ===== (N clauses) 头 +
// [ch=|id=|pg=|bt=] 标注行）；0 块 fail-fast 由 CLI main 负责，纯函数不抛。
// 批R20 Task 1：CLI 迁 .mjs→.ts（tsx 面），import 路径同步（纯函数搬家，零语义改动）。
import { describe, expect, it } from "vitest";
import { blockTypeStats, renderDump } from "../../scripts/corpus-dump";

type Block = Record<string, unknown>;

const BLOCKS: Block[] = [
  {
    standard_no: "GB/T 176-2025",
    chapter: "6",
    clause_id: "6.14",
    block_type: "prose",
    page: 12,
    text: "甲",
  },
  {
    standard_no: "GB/T 176-2025",
    chapter: "6",
    clause_id: "6.15",
    block_type: "table",
    page: 13,
    text: "乙",
  },
  {
    standard_no: "GB/T 176-2025",
    chapter: "6",
    clause_id: "6.14.1",
    block_type: "prose",
    page: 12,
    text: "丙",
  },
];

describe("corpus-dump 纯函数", () => {
  it("blockTypeStats 按 block_type 计数降序", () => {
    expect(blockTypeStats(BLOCKS)).toEqual([
      ["prose", 2],
      ["table", 1],
    ]);
  });
  it("renderDump 按 (chapter, clause_id) 排序 + 逐块标注行", () => {
    const out = renderDump(BLOCKS);
    expect(out).toContain("===== GB/T 176-2025 ===== (3 clauses)");
    expect(out).toContain("[ch=6|id=6.14|pg=12|bt=prose]\n甲\n\n");
    expect(out.indexOf("6.14")).toBeLessThan(out.indexOf("6.14.1"));
    expect(out.indexOf("6.14.1")).toBeLessThan(out.indexOf("6.15"));
  });
  it("空块集 → renderDump 返回空串（CLI 侧负责 0 块 fail-fast，纯函数不抛）", () => {
    expect(renderDump([])).toBe("");
    expect(blockTypeStats([])).toEqual([]);
  });
  it("text 内 \\r 剥除", () => {
    expect(
      renderDump([
        {
          standard_no: "S",
          chapter: "1",
          clause_id: "1",
          block_type: "prose",
          page: 1,
          text: "a\r\nb",
        },
      ]),
    ).toContain("a\nb");
  });
});
