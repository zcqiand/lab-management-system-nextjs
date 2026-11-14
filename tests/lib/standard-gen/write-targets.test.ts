import { describe, expect, it } from "vitest";
import {
  CALC_SEED_PATH,
  IFACE_SEED_PATH,
  TECH_REQ_SEED_PATH,
} from "../../../scripts/seed-paths";

// B1 Phase1（种子唯一源改造）：三管线写落点必须指向 shared/seeds 唯一源，
// 不再写 nextjs src/seeds 镜像。落点常量集中在 scripts/seed-paths.ts
// （CLI 脚本顶层直落不可 import，故抽无副作用常量模块）。
describe("standard-gen 三管线写落点", () => {
  it("全部指向 shared/seeds 且文件名与 shared 清单一致", () => {
    for (const [name, p] of [
      ["inspection_technical_requirements.json", TECH_REQ_SEED_PATH],
      ["inspection_calculation_methods.json", CALC_SEED_PATH],
      ["inspection_param_interfaces.json", IFACE_SEED_PATH],
    ] as const) {
      expect(p.replace(/\\/g, "/")).toMatch(
        /lab-management-system-shared\/seeds\/[^/]+\.json$/,
      );
      expect(p.endsWith(name), `${p} 应为 ${name}`).toBe(true);
    }
  });
});
