// B1 Phase1（种子唯一源改造，2026-11-14 人裁）：种子手写唯一源 = shared 仓 seeds/。
// 三管线（tech-req-pipeline / calc-method-import / interface-config-import）的
// 读写落点全部指向 shared/seeds/<同名>.json，nextjs src/seeds 镜像不再回写
// （镜像随 B1 Phase4 退役）。
//
// 本模块必须保持无副作用：被 vitest 测试（tests/lib/standard-gen/write-targets）
// 与 CLI 脚本共同 import；CLI 脚本顶层直落不可 import，故路径常量抽到这里。
import { dirname, resolve } from "node:path";

const scriptsDir = dirname(import.meta.url.replace(/^file:\/\/\//, ""));
/** nextjs 仓根 */
export const REPO_ROOT = resolve(scriptsDir, "..");
/** shared 仓根（suite workspace 兄弟仓，种子唯一源所在） */
export const SHARED_ROOT = resolve(REPO_ROOT, "..", "lab-management-system-shared");

export const TECH_REQ_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_technical_requirements.json",
);
/** tech-req 管线只读腿：标准种子 */
export const STANDARDS_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_standards.json",
);
export const CALC_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_calculation_methods.json",
);
export const IFACE_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_param_interfaces.json",
);
