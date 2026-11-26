// 批 P2 Task 3：batch-plan manifest 校验 + dry-run 渲染（纯函数零 IO）。
// Phase 3 runner 将消费同一 schema——本批只铺轨：清单化 runbook Step 2→6
// 序列，dry-run 打印不执行（零 child_process，执行面属 Phase 3 另批）。
// validateBatchPlan 收集**全部**错误一次返回（禁提前 return 短路——人修单
// 一次看全，不来回试错）。

export type BatchPlanStep = {
  step: string;
  name: string;
  cmd: string;
  expect: string;
};

export type BatchPlan = {
  batch: string;
  domain: string;
  standards: string[];
  steps: BatchPlanStep[];
};

function isStr(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

export function validateBatchPlan(raw: unknown): string[] {
  const errs: string[] = [];
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return [`batch-plan: 根必须是对象（实得 ${raw === null ? "null" : typeof raw}）`];
  }
  const o = raw as Record<string, unknown>;
  if (!isStr(o.batch)) errs.push(`batch-plan: batch 必须是非空字符串（实得 ${JSON.stringify(o.batch)}）`);
  if (!isStr(o.domain)) errs.push(`batch-plan: domain 必须是非空字符串（实得 ${JSON.stringify(o.domain)}）`);
  if (!Array.isArray(o.standards) || o.standards.length === 0) {
    errs.push(`batch-plan: standards 必须是非空数组（实得 ${JSON.stringify(o.standards)}）`);
  } else if (!o.standards.every((s) => isStr(s))) {
    errs.push("batch-plan: standards 每项必须是非空字符串");
  }
  if (!Array.isArray(o.steps)) {
    errs.push(`batch-plan: steps 必须是数组（实得 ${JSON.stringify(o.steps)}）`);
  } else {
    if (o.steps.length === 0) errs.push("batch-plan: steps 不能为空——空序列无意义，报阻");
    o.steps.forEach((s, i) => {
      const tag = `steps[${i}]`;
      if (s === null || typeof s !== "object" || Array.isArray(s)) {
        errs.push(`batch-plan: ${tag} 必须是对象`);
        return;
      }
      const st = s as Record<string, unknown>;
      if (!isStr(st.step)) errs.push(`batch-plan: ${tag}.step 必须是非空字符串`);
      if (!isStr(st.name)) errs.push(`batch-plan: ${tag}.name 必须是非空字符串`);
      if (!isStr(st.cmd)) errs.push(`batch-plan: ${tag}.cmd 必须是非空字符串`);
      if (!isStr(st.expect)) errs.push(`batch-plan: ${tag}.expect 必须是非空字符串`);
    });
  }
  return errs;
}

export function renderDryRun(plan: BatchPlan): string {
  const lines: string[] = ["batch-plan dry-run（不执行）"];
  for (const s of plan.steps) {
    lines.push(
      `Step ${s.step} ${s.name}`,
      `cmd: ${s.cmd}`,
      `expect: ${s.expect}`,
      "",
    );
  }
  lines.push(`共 ${plan.steps.length} steps`);
  return lines.join("\n");
}
