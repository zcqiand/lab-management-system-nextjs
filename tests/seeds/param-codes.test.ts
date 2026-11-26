// 批 P1-C（产线优化批 1）：码号空闲查证纯函数 + registry 首版自洽。
// R15 撞段事故原值钉死（HISTORY 批R15：初立 IP-0648 撞批F3 退役段 0648~0676，
// 人裁改号 IP-0677）——nextFree 必须跳退役段，checkCodes 必须报 RETIRED/GAP。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  checkParamCodes,
  collectCodeArgs,
  nextFreeParamCodes,
  type RetiredRange,
} from "@/lib/standard-gen/param-codes";

const HERE = dirname(fileURLToPath(import.meta.url));

const RETIRED: RetiredRange[] = [
  { start: "IP-0648", end: "IP-0676", batch: "批F3", reason: "中间量撤码" },
];

describe("nextFreeParamCodes——R15 撞段事故原值", () => {
  it("现役 max=IP-0647 + 退役段 0648~0676 → nextFree(1) = IP-0677（R15 人裁改号案）", () => {
    const existing = ["IP-0001", "IP-0647"];
    expect(nextFreeParamCodes(1, existing, RETIRED)).toEqual(["IP-0677"]);
  });
  it("连号跳段：nextFree(3) 从 0677 起三连号", () => {
    const existing = ["IP-0647"];
    expect(nextFreeParamCodes(3, existing, RETIRED)).toEqual([
      "IP-0677",
      "IP-0678",
      "IP-0679",
    ]);
  });
});

describe("checkParamCodes 判定", () => {
  const existing = ["IP-0001", "IP-0647", "IP-0677"];
  it("现役在位 → COLLISION", () => {
    expect(checkParamCodes(["IP-0647"], existing, RETIRED)).toEqual([
      { code: "IP-0647", num: 647, verdict: "COLLISION" },
    ]);
  });
  it("退役段内 → RETIRED", () => {
    expect(checkParamCodes(["IP-0650"], existing, RETIRED)).toEqual([
      { code: "IP-0650", num: 650, verdict: "RETIRED" },
    ]);
  });
  it("低于现役 max、未注册、非退役 → GAP（号段空洞）", () => {
    expect(checkParamCodes(["IP-0700"], ["IP-0001", "IP-0701"], [])).toEqual([
      { code: "IP-0700", num: 700, verdict: "GAP" },
    ]);
  });
  it("max 之上且空闲 → FREE", () => {
    expect(checkParamCodes(["IP-0678"], existing, RETIRED)).toEqual([
      { code: "IP-0678", num: 678, verdict: "FREE" },
    ]);
  });
  it("形状坏 → MALFORMED（非 IP-\\d{3,4}）", () => {
    expect(
      checkParamCodes(["IP-67", "PARAM-X"], existing, RETIRED).map((v) => v.verdict),
    ).toEqual(["MALFORMED", "MALFORMED"]);
  });
  it("COLLISION 优先于 RETIRED（码既在役又在退役段时报 COLLISION）", () => {
    expect(
      checkParamCodes(["IP-0650"], [...existing, "IP-0650"], RETIRED)[0]!.verdict,
    ).toBe("COLLISION");
  });
});

describe("collectCodeArgs——形状坏令牌必须透传（CLI 曾正则预滤吞掉 MALFORMED 判定 exit 0）", () => {
  it("--codes 后取词，遇下一个 -- 旗标停；坏形状原样透传交 checkParamCodes 判 MALFORMED", () => {
    expect(
      collectCodeArgs(["--codes", "IP-0680", "IP680", "typo", "--next", "3"]),
    ).toEqual(["IP-0680", "IP680", "typo"]);
  });
});

describe("registry 文件自洽", () => {
  it("src/data/param-code-registry.json 至少含批F3 段 0648~0676", () => {
    const reg = JSON.parse(
      readFileSync(resolve(HERE, "../../src/data/param-code-registry.json"), "utf8"),
    ) as { retired: RetiredRange[] };
    expect(reg.retired).toContainEqual(
      expect.objectContaining({ start: "IP-0648", end: "IP-0676" }),
    );
  });
});
