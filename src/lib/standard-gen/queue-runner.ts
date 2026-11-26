// 批R20 Task 3:queue schema + 校验纯函数。账 7 Phase 3(E runner)纯侧。
// 校验纪律照 batch-plan:收集全部错误一次返回,错误前缀 queue:。
// Task 4 decideItem / Task 5 buildSpawnPlan+isFresh 同文件追加。

export type QueueTool = "tech-req" | "calc-method" | "interface-config";

export type QueueCandidate = {
  tool: QueueTool;
  candidatesPath: string;
  regressionPath?: string; // calc-method 必带(校验层强制);其余 tool 出现即报错(防呆)
};

export type QueueItem = {
  std: string;
  domain: string;
  candidates: QueueCandidate[];
};

export type ImportQueue = { batch: string; items: QueueItem[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/**
 * 校验 queue 文件形状,收集全部错误一次返回(错误前缀 queue:)。
 * domain 允许值不做白名单——管线侧 own fail-fast,runner 不重复维护域表。
 */
export function validateQueue(raw: unknown): string[] {
  const errs: string[] = [];
  if (!isRecord(raw)) {
    return ["queue: 顶层必须是对象"];
  }
  if (!nonEmptyString(raw.batch)) {
    errs.push("queue: batch 必须为非空串");
  }
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    errs.push("queue: items 必须为非空数组");
    return errs; // items 非数组无法继续逐项——已收集的错误足够定位
  }
  raw.items.forEach((it, i) => {
    const at = `queue: items[${i}]`;
    if (!isRecord(it)) {
      errs.push(`${at} 必须为对象`);
      return;
    }
    if (!nonEmptyString(it.std)) errs.push(`${at}.std 必须为非空串`);
    if (!nonEmptyString(it.domain)) errs.push(`${at}.domain 必须为非空串`);
    if (!Array.isArray(it.candidates) || it.candidates.length === 0) {
      errs.push(`${at}.candidates 必须为非空数组`);
      return;
    }
    it.candidates.forEach((c, j) => {
      const cat = `${at}.candidates[${j}]`;
      if (!isRecord(c)) {
        errs.push(`${cat} 必须为对象`);
        return;
      }
      if (
        c.tool !== "tech-req" &&
        c.tool !== "calc-method" &&
        c.tool !== "interface-config"
      ) {
        errs.push(`${cat}.tool 必须为 tech-req|calc-method|interface-config`);
      }
      if (!nonEmptyString(c.candidatesPath)) {
        errs.push(`${cat}.candidatesPath 必须为非空串`);
      }
      if (c.tool === "calc-method" && !nonEmptyString(c.regressionPath)) {
        errs.push(`${cat}.regressionPath: calc-method 必带回回归锚文件`);
      }
      if (c.tool !== "calc-method" && c.regressionPath !== undefined) {
        errs.push(`${cat}.regressionPath: 仅 calc-method 允许带(防呆)`);
      }
    });
  });
  return errs;
}
