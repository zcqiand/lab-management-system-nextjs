// 批 P2-F 前置：四 import CLI 报告形状异构（tech-req 带 retired 计数 / calc
// 最简 / interface-config 带 superseded / specimen 三段嵌套），adapter 归一到
// ImportSummary 供 changelog:draft 聚合。缺字段 throw 不猜 0（禁兜底纪律）；
// supersededCodes 供草稿「真实换版」段（interface-config/specimen 面）；
// retiredCount 供 tech-req 退役翻转计数（其余工具 0）。
// 注：tech-req report.retired 是 number（retireSuperseded 返回型），非行数组
// ——plan 初稿误记为 Row[]，终审面已裁 retiredCount 字段收编。
import { describe, expect, it } from "vitest";
import {
  buildImportSummary,
  type ImportSummary,
} from "@/lib/standard-gen/import-summary";

describe("buildImportSummary 四形状 adapter", () => {
  it("tech-req：retired 是计数（retireSuperseded 返回型），进 retiredCount", () => {
    const s = buildImportSummary("tech-req", {
      acceptedNew: 31,
      skippedExisting: 2,
      medCount: 5,
      retired: 4,
      rejected: [1, 2],
    });
    expect(s).toEqual<ImportSummary>({
      tool: "tech-req",
      acceptedNew: 31,
      skippedExisting: 2,
      medCount: 5,
      rejectedCount: 2,
      retiredCount: 4,
      supersededCodes: [],
    });
  });
  it("calc-method：无 retired/superseded 面 → 两字段归零", () => {
    expect(
      buildImportSummary("calc-method", {
        acceptedNew: 3,
        skippedExisting: 1,
        medCount: 0,
        rejected: [],
      }),
    ).toEqual({
      tool: "calc-method",
      acceptedNew: 3,
      skippedExisting: 1,
      medCount: 0,
      rejectedCount: 0,
      retiredCount: 0,
      supersededCodes: [],
    });
  });
  it("interface-config：superseded 元素取 code", () => {
    const s = buildImportSummary("interface-config", {
      acceptedNew: 1,
      skippedExisting: 4,
      superseded: [{ code: "sri-ce-001" }, { code: "sri-ce-002" }],
      rejected: [],
      medCount: 2,
    });
    expect(s.supersededCodes).toEqual(["sri-ce-001", "sri-ce-002"]);
    expect(s.retiredCount).toBe(0);
  });
  it("specimen-config：三段嵌套归一（medCount 位=links.updated+dicts.updated.length+sortOrderFlags.length；rejectedCount=gate.rejected 接线面，禁猜 0）", () => {
    expect(
      buildImportSummary("specimen-config", {
        interfaces: {
          acceptedNew: 2,
          skippedExisting: 9,
          superseded: [{ code: "sri-a", fromVersion: 1, toVersion: 2 }],
        },
        links: { appended: 1, updated: 1, skipped: 7, changes: [] },
        dicts: {
          appended: 3,
          skipped: 100,
          updated: [{ table: "brands", code: "b1", changes: [] }],
          sortOrderFlags: [{ table: "grades", code: "g1", from: 1, to: 2 }],
        },
        rejected: [{ key: "sri-x", reason: "FK_MISS" }],
      }),
    ).toEqual({
      tool: "specimen-config",
      acceptedNew: 2,
      skippedExisting: 9,
      medCount: 3,
      rejectedCount: 1,
      retiredCount: 0,
      supersededCodes: ["sri-a"],
    });
  });
  it("缺字段 throw（禁猜 0 兜底）", () => {
    expect(() => buildImportSummary("calc-method", { acceptedNew: 1 })).toThrow();
    expect(() =>
      buildImportSummary("specimen-config", { interfaces: { acceptedNew: 1 } }),
    ).toThrow();
    expect(() => buildImportSummary("tech-req", {})).toThrow();
  });
  it("specimen 缺 rejected 面 → throw（终审 I-1：拒收在 gate 不在 report，CLI 接线传入；缺面报阻不记零拒收）", () => {
    expect(() =>
      buildImportSummary("specimen-config", {
        interfaces: {
          acceptedNew: 1,
          skippedExisting: 1,
          superseded: [],
        },
        links: { appended: 0, updated: 0, skipped: 0, changes: [] },
        dicts: {
          appended: 0,
          skipped: 0,
          updated: [],
          sortOrderFlags: [],
        },
      }),
    ).toThrow();
  });
});
