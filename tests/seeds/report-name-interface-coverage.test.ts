// 批R24（2026-11-26 用户三报「还有很多报告参数界面缺少，请补充」）：全表面守卫——
// 每个报告名称引用的每个检测参数都必须能解析到参数界面（报告专属 link 优先、
// 通用 link 兜底，与 ReportNamePreviewModal 缺卡口径一致）。批R22/R22b 逐点修
// 的教训：缺口按报告逐个冒出来，缺的是一张全表面护栏。
// 修复形状（批R22/R22b 延续）：缺口调研（_work/iface-gap-survey.cjs）出 81 参数
// → 全局 default link（零新卡；scoped link 解析优先级更高，加全局兜底不串卡）。
// IP-0577 石子级配的专用筛孔卡属新卡设计（14685 筛孔矩阵按公称粒级分档）=人批面，
// 挂账另批，本批 default 保录入功能可用。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (rel: string) => resolve(HERE, "../..", rel);
const readSeed = (name: string) =>
  JSON.parse(
    readFileSync(here(`../lab-management-system-shared/seeds/${name}`), "utf8"),
  ) as Array<Record<string, unknown>>;

// 钉面：报告名称×参数引用对全集 260（去重后；含已解析面——护栏守护的是全表面，
// 不是只有缺口）。引用面扩容时随批改此数——改数即显式扩守护对象，禁止静默漂移。
const PAIR_TOTAL = 260;

// 批R24 缺口调研的 81 参数（批回归锚；硬编码显式钉，后续批次加 link 不动此列）
const BATCH_R24_PARAMS = [
  "IP-0003",
  "IP-0005",
  "IP-0009",
  "IP-0010",
  "IP-0011",
  "IP-0012",
  "IP-0013",
  "IP-0014",
  "IP-0015",
  "IP-0017",
  "IP-0018",
  "IP-0019",
  "IP-0020",
  "IP-0021",
  "IP-0022",
  "IP-0023",
  "IP-0025",
  "IP-0026",
  "IP-0027",
  "IP-0028",
  "IP-0030",
  "IP-0031",
  "IP-0032",
  "IP-0033",
  "IP-0034",
  "IP-0045",
  "IP-0053",
  "IP-0054",
  "IP-0056",
  "IP-0090",
  "IP-0108",
  "IP-0181",
  "IP-0186",
  "IP-0187",
  "IP-0189",
  "IP-0191",
  "IP-0192",
  "IP-0193",
  "IP-0194",
  "IP-0195",
  "IP-0199",
  "IP-0200",
  "IP-0205",
  "IP-0206",
  "IP-0207",
  "IP-0209",
  "IP-0212",
  "IP-0214",
  "IP-0215",
  "IP-0220",
  "IP-0222",
  "IP-0223",
  "IP-0226",
  "IP-0293",
  "IP-0322",
  "IP-0327",
  "IP-0383",
  "IP-0386",
  "IP-0387",
  "IP-0396",
  "IP-0397",
  "IP-0544",
  "IP-0562",
  "IP-0563",
  "IP-0564",
  "IP-0566",
  "IP-0567",
  "IP-0569",
  "IP-0570",
  "IP-0571",
  "IP-0577",
  "IP-0578",
  "IP-0579",
  "IP-0580",
  "IP-0581",
  "IP-0582",
  "IP-0583",
  "IP-0584",
  "IP-0585",
  "IP-0586",
  "IP-0587",
];

describe("报告名称参数引用 → 参数界面 全表面覆盖（批R24）", () => {
  const rnParams = readSeed("inspection_report_name_parameters.json");
  const links = readSeed("inspection_param_interface_links.json");

  it("引用对全集规模钉面（本护栏守护对象；扩容随批改 PAIR_TOTAL）", () => {
    const pairs = new Set(
      rnParams.map((r) => `${r.report_name_code}|${r.inspection_parameter_code}`),
    );
    expect(pairs.size, "报告名称×参数引用对数").toBe(PAIR_TOTAL);
  });

  it("每个报告名称引用的参数都能解析到界面（报告专属或通用兜底；append 前必红）", () => {
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const r of rnParams) {
      const rn = r.report_name_code as string;
      const pc = r.inspection_parameter_code as string;
      const key = `${rn}|${pc}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const candidates = links.filter((l) => l.inspection_parameter_code === pc);
      const resolved =
        candidates.find((l) => l.report_name_code === rn) ??
        candidates.find((l) => !l.report_name_code);
      if (!resolved) missing.push(key);
    }
    expect(missing, "报告引用参数无法解析到参数界面").toEqual([]);
  });

  it("批R24 的 81 参数各恰一条全局 default link（无任何作用域）", () => {
    expect(BATCH_R24_PARAMS.length, "批R24 参数清单数").toBe(81);
    for (const pc of BATCH_R24_PARAMS) {
      const generic = links.filter(
        (l) =>
          l.inspection_parameter_code === pc &&
          !l.report_name_code &&
          !l.inspection_standard_code,
      );
      expect(generic.length, `${pc} 全局 default link 行数`).toBe(1);
      expect(generic[0]!.param_interface_code, `${pc} 挂卡`).toBe("default");
    }
  });
});
