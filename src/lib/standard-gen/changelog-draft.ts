// 批 P2-F：changelog:draft 纯渲染器——聚合四 import CLI 的机读 summary
// 成 CHANGELOG [Unreleased] 草稿。草稿只进 _work/（CHANGELOG.md 是正式件，
// 机器禁直写，人誊抄）；无 LLM、无 child_process。
// 空输入 throw（空输入报阻在渲染层先钉，禁静默空转）。

import type { ImportSummary } from "./import-summary";

export function renderChangelogDraft(
  batchName: string,
  summaries: ImportSummary[],
): string {
  if (summaries.length === 0) {
    throw new Error("changelog-draft: summaries 空数组——无来源可聚合，报阻不产空草稿");
  }
  const lines: string[] = [
    `# ${batchName} CHANGELOG 草稿`,
    "",
    "> 机器草稿（_work 过程件）——正式条目由人誊抄进 CHANGELOG.md，语义描述人补。",
    "",
    "## 导入面计数",
    "",
    "| tool | acceptedNew | skippedExisting | medCount(人过目面) | rejected | retired |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const s of summaries) {
    lines.push(
      `| ${s.tool} | ${s.acceptedNew} | ${s.skippedExisting} | ${s.medCount} | ${s.rejectedCount} | ${s.retiredCount} |`,
    );
  }
  const superseded = summaries.flatMap((s) =>
    s.supersededCodes.map((code) => ({ tool: s.tool, code })),
  );
  lines.push("", "## 真实换版（人批差异表回执）", "");
  if (superseded.length === 0) {
    lines.push("（无换版行）");
  } else {
    for (const { tool, code } of superseded) {
      lines.push(`- \`${code}\`（${tool}）`);
    }
  }
  lines.push(
    "",
    "## 条目（人补语义描述）",
    "",
    "<!-- 每条导入面写一行人话：导了什么标准/域、为什么、影响哪些消费面 -->",
    "",
    "## 同步清单（照单回放）",
    "",
    "- [ ] lab-management-system-shared",
    "- [ ] lab-management-system-contract-test",
    "",
    "<!-- 人誊抄：确认后把本段誊进 CHANGELOG.md [Unreleased]，本文件留 _work 不入库 -->",
    "",
  );
  return lines.join("\n");
}

/** batch → 归档名安全段：路径敌对字符（空白/分隔符/控制面）收敛为 - */
function safeBatchSegment(batch: string): string {
  const seg = batch.replace(/[^\p{L}\p{N}_.-]+/gu, "-");
  if (seg === "" || seg === "-" || seg === ".") {
    throw new Error(`changelog-draft: batch 归档段退化（实得 ${JSON.stringify(batch)}）`);
  }
  return seg;
}

/**
 * 终审 I-2（consume-once）：聚合后 summary 改名归档 `*.used-<batch>.json`——
 * glob 契约不变（CLI 仍只认 `*-import-summary.json`），但消费过的文件退出
 * 命中面，下一批不再聚合到本批残留。names 空/batch 空白 throw（禁静默空转）。
 */
export function summaryArchiveRenames(
  names: string[],
  batch: string,
): { from: string; to: string }[] {
  if (!batch || batch.trim() === "") {
    throw new Error("changelog-draft: batch 空白——归档名无段可用，报阻");
  }
  if (names.length === 0) {
    throw new Error("changelog-draft: names 空——无可归档面，报阻");
  }
  const seg = safeBatchSegment(batch);
  return names.map((from) => ({
    from,
    to: from.replace(/-import-summary\.json$/, `-import-summary.used-${seg}.json`),
  }));
}
