// @vitest-environment node
// BackendBadge SSR 水合同帧钉（2026-12-13 实锤：选 aspnetcore 后登录页刷新炸
// hydration mismatch——React 19 文本帧不一致整树重建）。
//
// 根因：`useState(getSelectedBackend())` 初始化器在客户端首帧（水合帧）直接读
// localStorage，SSR 帧拿不到只能渲染 env 默认 → 两帧文本不一致。
// 钉面=同 login-page apiMode 的双帧规避形状：初始化器钉 env 稳定默认
// （DEFAULT_BACKEND_KEY），mount 后 useEffect 再同步 localStorage 选择。
// 源码级静态钉：水合首帧差异在 RTL 渲染后不可观测（effect 已跑完），行为级
// 断言测不到这个约束，故 fs 读源钉初始化器与同步 effect 两个形状。
// 注意：测试标题不带 M/F/I 字面（fnReporter 正则会误吸作 functional coverage）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const source = readFileSync(
  join(ROOT, "src", "components", "app", "backend-badge.tsx"),
  "utf8",
);

describe("BackendBadge 水合同帧（SSR 首帧不读 localStorage）", () => {
  it("selected 初始化器禁直接读 localStorage 后端选择", () => {
    expect(source).not.toMatch(/useState\(\s*getSelectedBackend\(\)\s*\)/);
  });

  it("mount 后经 useEffect 同步 localStorage 选择", () => {
    expect(source).toMatch(
      /useEffect\(\s*\(\)\s*=>\s*\{\s*setSelected\(getSelectedBackend\(\)\);?\s*\},?\s*\[\]\s*\)/,
    );
  });
});
