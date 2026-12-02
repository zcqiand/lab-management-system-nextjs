// B1 Phase1（种子唯一源改造，2026-11-14 人裁）：种子手写唯一源 = shared 仓 seeds/。
// 三管线（tech-req-pipeline / calc-method-import / interface-config-import）的
// 读写落点全部指向 shared/seeds/<同名>.json，nextjs src/seeds 镜像不再回写
// （镜像随 B1 Phase4 退役）。
//
// 本模块必须保持无副作用：被 vitest 测试（tests/lib/standard-gen/write-targets）
// 与 CLI 脚本共同 import；CLI 脚本顶层直落不可 import，故路径常量抽到这里。
// 批M（2026-11-27）产线整体迁移：本件与 rules 仓 scripts/seed-paths.ts 孪生并存
// （复制非搬）——两仓守卫面各锚同一 shared 快照，**改动任一侧须双边同步**，
// 否则两仓测试静默漂移（rules 侧同款案底注释在册）。
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// fileURLToPath 是正解：手写 replace(/^file:\/\/\//) 在 POSIX（CI Linux）上把
// file:///home/... 的三个斜杠全剥掉，scriptsDir 变相对路径，resolve 后拼出
// cwd+绝对路径的双倍路径（2026-12-02 CI 实锤于 rules 仓，本仓孪生件同款回放）。
const scriptsDir = dirname(fileURLToPath(import.meta.url));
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
/** 项目↔标准挂链种子（REQ-2026-039 T3 导入管线挂链维护：--write 落库后补缺追加） */
export const OBJECT_STANDARDS_LINK_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_object_standards.json",
);
export const IFACE_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_param_interfaces.json",
);
/** 批 P1-A：护栏计数快照三读腿（counts:snapshot CLI 消费） */
export const PARAMS_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_parameters.json",
);
export const OBJECT_PARAMS_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_object_parameters.json",
);
export const STANDARD_PARAMS_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_standard_parameters.json",
);
/** 样品界面配置生成面（spec 2026-11-14-specimen-config-generation）：写落点四族 */
export const SPECIMEN_IFACE_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_report_name_interfaces.json",
);
export const SPECIMEN_LINK_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_report_name_interface_links.json",
);
/** FK 源（只读腿）：report_names / objects 码集 */
export const REPORT_NAMES_SEED_PATH = resolve(
  SHARED_ROOT,
  "seeds",
  "inspection_report_names.json",
);
export const OBJECTS_SEED_PATH = resolve(SHARED_ROOT, "seeds", "inspection_objects.json");
export const SPECIMEN_DICT_SEED_PATHS = {
  brands: resolve(SHARED_ROOT, "seeds", "inspection_brands.json"),
  grades: resolve(SHARED_ROOT, "seeds", "inspection_grades.json"),
  models: resolve(SHARED_ROOT, "seeds", "inspection_models.json"),
  specs: resolve(SHARED_ROOT, "seeds", "inspection_specs.json"),
} as const;
