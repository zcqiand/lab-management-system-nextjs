// rules 域直连判定模块（spec 2026-11-23 rules 域直连改造 Task 3）。
//
// env.ts 顶层读 process.env（build 期 DefinePlugin 只认字面量），所以测试用
// vi.resetModules() + 动态 import 驱动三种 env 态：undefined → import 即 throw
//（ADR-0019 禁兜底）；"" → 显式同源，命中前缀也返回原相对 path；绝对 URL → 命中
// 返回 rules base 拼接。模块注册表每次重置，保证 env 态改变能穿透模块级快照。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const RULES_KEY = "NEXT_PUBLIC_LAB_RULES_API_URL";
const API_BASE_KEY = "NEXT_PUBLIC_API_BASE_URL";

/** 保存/恢复原始 env 态，避免污染同 worker 其他测试。 */
let savedRules: string | undefined;
let savedApiBase: string | undefined;
let hadRules = false;
let hadApiBase = false;

beforeEach(() => {
  hadRules = Object.prototype.hasOwnProperty.call(process.env, RULES_KEY);
  hadApiBase = Object.prototype.hasOwnProperty.call(process.env, API_BASE_KEY);
  savedRules = process.env[RULES_KEY];
  savedApiBase = process.env[API_BASE_KEY];
});

afterEach(() => {
  if (hadRules) process.env[RULES_KEY] = savedRules;
  else delete process.env[RULES_KEY];
  if (hadApiBase) process.env[API_BASE_KEY] = savedApiBase;
  else delete process.env[API_BASE_KEY];
});

async function loadDispatch() {
  vi.resetModules();
  return await import("@/api/rules-dispatch");
}

describe("rules 直连判定（rules 域前缀清单）", () => {
  it("前缀清单含全部十条具体路径", async () => {
    const { RULES_DOMAIN_PREFIXES } = await loadDispatch();
    expect(RULES_DOMAIN_PREFIXES).toEqual([
      "/api/calculation-methods",
      "/api/technical-requirements",
      "/api/param-interfaces",
      "/api/report-name-interfaces",
      "/api/report-names",
      "/api/catalog/",
      "/api/calc/",
      "/api/inspection/standards",
      "/api/inspection/parameters",
      "/api/inspection/links/standard-parameter",
    ]);
  });

  it("env 键未设时 import 即 throw（禁字面兜底）", async () => {
    delete process.env[RULES_KEY];
    await expect(loadDispatch()).rejects.toThrow(RULES_KEY);
  });

  it("env 设为空串时命中前缀返回原相对 path（显式同源）", async () => {
    process.env[RULES_KEY] = "";
    const { resolveRulesDispatch, resolveRequestUrl } = await loadDispatch();
    expect(resolveRulesDispatch("/api/calc/evaluate")).toBe("");
    expect(resolveRequestUrl("/api/calc/evaluate")).toBe("/api/calc/evaluate");
  });

  it("env 设为绝对地址时命中前缀返回该地址拼接", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { resolveRulesDispatch, resolveRequestUrl } = await loadDispatch();
    expect(resolveRulesDispatch("/api/calc/evaluate")).toBe("http://localhost:5214");
    expect(resolveRequestUrl("/api/calc/evaluate")).toBe(
      "http://localhost:5214/api/calc/evaluate",
    );
  });

  it("十条前缀及其子路径全部命中", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { resolveRulesDispatch } = await loadDispatch();
    const hits = [
      "/api/calculation-methods",
      "/api/calculation-methods/cm-01",
      "/api/technical-requirements",
      "/api/technical-requirements/tr-081/items",
      "/api/param-interfaces",
      "/api/param-interfaces/pi-1/links",
      "/api/report-name-interfaces",
      "/api/report-name-interfaces/rni-1",
      "/api/report-names",
      "/api/report-names/rn-1",
      "/api/catalog/",
      "/api/catalog/models/M-1",
      "/api/calc/",
      "/api/calc/evaluate",
      "/api/inspection/standards",
      "/api/inspection/standards/std-1",
      "/api/inspection/parameters",
      "/api/inspection/parameters/par-1",
      "/api/inspection/links/standard-parameter",
      "/api/inspection/links/standard-parameter/bulk",
    ];
    for (const p of hits) {
      expect(resolveRulesDispatch(p), p).toBe("http://localhost:5214");
    }
  });

  it("rules 域之外的路由不命中返回空", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    const { resolveRulesDispatch } = await loadDispatch();
    const misses = [
      "/api/inspection/objects",
      "/api/inspection/specialties",
      "/api/inspection/links/object-standard",
      "/api/samples",
      "/api/auth/me",
    ];
    for (const p of misses) {
      expect(resolveRulesDispatch(p), p).toBeNull();
    }
  });

  it("未命中走同源 base 拼接（供三transport链接线复用）", async () => {
    process.env[RULES_KEY] = "http://localhost:5214";
    process.env[API_BASE_KEY] = "http://localhost:5201";
    const { resolveRequestUrl } = await loadDispatch();
    expect(resolveRequestUrl("/api/samples")).toBe("http://localhost:5201/api/samples");
    expect(resolveRequestUrl("/api/inspection/objects")).toBe(
      "http://localhost:5201/api/inspection/objects",
    );
  });

  it("calculate 相邻路由不因前缀粘连误命中", async () => {
    // /api/calc/ 与 /api/report-names 都是带边界的前缀：相邻拼不出误命中
    process.env[RULES_KEY] = "http://localhost:5214";
    const { resolveRulesDispatch } = await loadDispatch();
    expect(resolveRulesDispatch("/api/calculator")).toBeNull();
    expect(resolveRulesDispatch("/api/report-name-templates")).toBeNull();
  });
});
