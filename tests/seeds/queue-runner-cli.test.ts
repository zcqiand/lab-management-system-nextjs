// 批R20 Task 5:queue-runner CLI 壳可测纯面(buildSpawnPlan/isFresh)。
// IO/spawn/report 粘合层在 scripts/queue-runner.ts(不可单测,逻辑最小化)。
import { describe, expect, it } from "vitest";
import {
  buildSpawnPlan,
  isFresh,
  type QueueItem,
} from "../../src/lib/standard-gen/queue-runner";

const ITEM_TECH_REQ: QueueItem = {
  std: "GB/T 2653-2026",
  domain: "brick",
  candidates: [{ tool: "tech-req", candidatesPath: "_work/c.json" }],
};

describe("buildSpawnPlan(批R20 Task 5)", () => {
  it("tech-req 两步:dry-run 无 --write,write 相带 --write + probeTable", () => {
    const plan = buildSpawnPlan(ITEM_TECH_REQ);
    expect(plan.length).toBe(2);
    const [dry, write] = plan as [(typeof plan)[number], (typeof plan)[number]];
    expect(dry.phase).toBe("dry-run");
    expect(dry.npmArgs).not.toContain("--write");
    expect(write.phase).toBe("write");
    expect(write.npmArgs).toContain("--write");
    expect(write.npmArgs).toEqual([
      "run",
      "tech-req:import",
      "--",
      "_work/c.json",
      "--domain",
      "brick",
      "--write",
    ]);
    expect(write.probeTable).toBe("inspection_technical_requirements");
    expect(dry.probeTable).toBeUndefined();
    expect(dry.summaryPath).toBe(write.summaryPath);
    expect(dry.summaryPath).toBe("tech-req-import-summary.json");
  });

  it("calc-method 两跑都带 --regression", () => {
    const item: QueueItem = {
      std: "S1",
      domain: "rebar",
      candidates: [
        {
          tool: "calc-method",
          candidatesPath: "_work/calc.json",
          regressionPath: "_work/contexts.json",
        },
      ],
    };
    const plan = buildSpawnPlan(item);
    expect(plan.length).toBe(2);
    for (const step of plan) {
      expect(step.npmArgs).toEqual([
        "run",
        "calc-method:import",
        "--",
        "_work/calc.json",
        "--domain",
        "rebar",
        "--regression",
        "_work/contexts.json",
        ...(step.phase === "write" ? ["--write"] : []),
      ]);
      expect(step.phase === "write" ? step.probeTable : undefined).toBe(
        step.phase === "write" ? "inspection_calculation_methods" : undefined,
      );
    }
  });

  it("interface-config 两步:无 probeTable", () => {
    const item: QueueItem = {
      std: "S1",
      domain: "ce",
      candidates: [{ tool: "interface-config", candidatesPath: "_work/i.json" }],
    };
    const plan = buildSpawnPlan(item);
    expect(plan.length).toBe(2);
    expect(plan[0]!.npmArgs).toEqual([
      "run",
      "interface-config:import",
      "--",
      "_work/i.json",
      "--domain",
      "ce",
    ]);
    expect(plan[1]!.probeTable).toBeUndefined();
  });
});

describe("isFresh(批R20 Task 5)", () => {
  it("after > before -> true(summary 已更新)", () => {
    expect(isFresh(100, 200)).toBe(true);
  });
  it("after === before -> false(文件未动=陈旧)", () => {
    expect(isFresh(100, 100)).toBe(false);
  });
  it("after < before -> false(异常回拨)", () => {
    expect(isFresh(200, 100)).toBe(false);
  });
});

// 批R20 冒烟 B 现场修复:runner spawnSync shell:true 会把含空格参数拆散
// （--std GB/T 11945-2019 -> --std GB/T），探针收到 std=GB/T 被双零门拦截。
// toShellArg 纯函数:含空白/引号的参数加双引号后再拼 shell 命令行。
import { toShellArg } from "../../src/lib/standard-gen/queue-runner";

describe("toShellArg(冒烟 B 修复)", () => {
  it("无空白参数原样返回", () => {
    expect(toShellArg("_work/c.json")).toBe("_work/c.json");
    expect(toShellArg("--write")).toBe("--write");
  });
  it("含空白参数加双引号", () => {
    expect(toShellArg("GB/T 11945-2019")).toBe('"GB/T 11945-2019"');
    expect(toShellArg("_work/a b.json")).toBe('"_work/a b.json"');
  });
  it("含引号参数先转义再包引号", () => {
    expect(toShellArg('a"b c')).toBe('"a\\"b c"');
  });
  it("含 cmd 元字符(& | < > ^ %)的参数包双引号(终审 Important#1:防 shell 拆命令)", () => {
    expect(toShellArg("_work/pcs&ri.json")).toBe('"_work/pcs&ri.json"');
    expect(toShellArg("a|b.json")).toBe('"a|b.json"');
    expect(toShellArg("a>b.json")).toBe('"a>b.json"');
    expect(toShellArg("a<b.json")).toBe('"a<b.json"');
    expect(toShellArg("a^b.json")).toBe('"a^b.json"');
    expect(toShellArg("100%calc.json")).toBe('"100%calc.json"');
  });
});
