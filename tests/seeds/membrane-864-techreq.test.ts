// JC/T 864-2023（聚合物乳液建筑防水涂料）tech-req 导入批护栏（2026-11-20 批R11）。
// 净导入面 6 行：表1 三参数 ×T/G 两列——IP-0045 固体含量（≥65/≥60 %）、IP-0034
// 拉伸强度（≥1.2/≥2.0 MPa，拉伸性能（标准状态）组）、IP-0017 断裂伸长率
// （≥300/≥500 %）；model 键=T/G 型别（4.1.1 符号形，R10 model=PY 品种面同形）。
// 先红后绿：shared 种子 append 前天然真红（种子零 864 行）——守卫先行落红，
// gate --only L4 取红证据正门消费（phase lock 正解顺序：先 --to red 再 gate 取证）。
// 锚纪律：禁 clause_id 直取——text 层行全串剥空白锚（「>固体含量/%≥65≥60」形）
// 块内命中+全语料唯一双查；「表1 (续)」pg6 块不取（粘结强度嫌疑区所在）。
// **列身份证据链（整面 MED 旗标）**：表1 列头行（T/G）语料缺失——列身份=4.1.1
// 行文序（通用型（T)在先）+注2 语义（高弹型→水性聚氨酯→高伸长 G 列自洽）双佐证，
// 零矛盾（pipe 层无三参数值行）；解锁=原版 PDF 表头重摄。
// 历史编号映射：本批无映射——语料 standard_no=「JC/T 864-2023」=在册码原形
// （R9/R10 异形映射反形，逐标实测再证）。
// 定性不导面（挂账另批，账 73）：①粘结强度 IP-0057（junction 在+std 绑定缺+
// 行串位矛盾嫌疑：pipe「≥1.0标准状态/≥0.8潮湿基面」单值 vs text 12 区「拉伸强度
// ≥1.0 ≥2.0」双值行——绑定变更+行身份人批）；②撕裂强度 IP-0018（std 绑定在+
// junction 缺，≥12/≥15 值面净——绑定变更人批）；③表干时间 IP-0025（junction/
// 绑定均在，值面双缺——语料损，24492 账 70 同族）；④低温弯折 IP-0041/吸水率
// IP-0059（junction 缺——绑定变更人批）；⑤实干时间/加热伸缩率（字典无码，立码
// 候选）；⑥密度 IP-0074 报告实测值无限值（定性关闭）；⑦表2 有害物质限量
// （非对象检验参数面，定性关闭不挂后续）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const here = (at: string) => resolve(HERE, "../..", at);

const techReqs = JSON.parse(
  readFileSync(
    here("../lab-management-system-shared/seeds/inspection_technical_requirements.json"),
    "utf8",
  ),
) as Array<Record<string, unknown>>;

const STD = "JC/T 864-2023";
const OBJ = "OBJ-SP01-P10-防水涂料";
const rows = techReqs.filter((r) => r.judgment_standard_code === STD);

describe("JC/T 864-2023 tech-req 批护栏", () => {
  it("恰 6 行（净导入面钉死：三参数×T/G 两列；粘结强度行串位/撕裂强度 junction 缺/表干时间值缺/立码面不导）", () => {
    expect(rows.length).toBe(6);
    expect(
      [...new Set(rows.map((r) => r.inspection_parameter_code))].sort(),
      "参数面=三码（固体含量/拉伸强度/断裂伸长率）",
    ).toEqual(["IP-0017", "IP-0034", "IP-0045"]);
  });

  it("model 面=T/G×3（型别键）+ min_value 面钉死（65/60、1.2/2.0、300/500）", () => {
    for (const [param, tVal, gVal] of [
      ["IP-0045", 65, 60],
      ["IP-0034", 1.2, 2.0],
      ["IP-0017", 300, 500],
    ] as const) {
      const t = rows.find(
        (x) => x.inspection_parameter_code === param && x.model === "T",
      );
      const g = rows.find(
        (x) => x.inspection_parameter_code === param && x.model === "G",
      );
      expect(t, `${param} T row missing`).toBeDefined();
      expect(g, `${param} G row missing`).toBeDefined();
      expect(t!.min_value).toBe(tVal);
      expect(g!.min_value).toBe(gVal);
    }
  });

  it("逐行形状钉（expression/unit/comparison/clause=表1/page=5/automatic/verified；MED 旗标过门不改变 verified 状态）", () => {
    const unitByParam: Record<string, string> = {
      "IP-0045": "%",
      "IP-0034": "MPa",
      "IP-0017": "%",
    };
    for (const r of rows) {
      expect(r.inspection_object_code).toBe(OBJ);
      expect(r.value_type).toBe("numeric");
      expect(r.comparison).toBe("≥");
      expect(r.expression).toBe(`≥${Number(r.min_value)}`);
      expect(r.unit).toBe(unitByParam[r.inspection_parameter_code as string]);
      expect(r.judgment_mode).toBe("automatic");
      expect(r.verification_status).toBe("verified");
      expect(r.clause).toBe("表1");
      expect(r.source_page).toBe(5);
      expect(typeof r.source_hash).toBe("string");
      expect(r.remark).toContain("列身份");
      for (const k of ["brand", "grade", "spec", "sieve"]) {
        expect(r[k], `${k} sentinel`).toBe("");
      }
    }
  });

  it("8 键唯一：批内 (obj,param,std,model) 无撞 + 与全库零撞", () => {
    const key = (r: Record<string, unknown>) =>
      [
        r.inspection_object_code,
        r.inspection_parameter_code,
        r.judgment_standard_code,
        r.brand,
        r.model,
        r.spec,
        r.grade,
        r.sieve,
      ].join("|");
    const batchKeys = rows.map(key);
    expect(new Set(batchKeys).size).toBe(batchKeys.length);
    const allKeys = new Set(techReqs.map(key));
    expect(allKeys.size).toBe(techReqs.length);
  });

  it("六行同源（同 source_hash——同表1 pg5 语料块 text 层行串锚）", () => {
    const hashes = new Set(rows.map((x) => x.source_hash));
    expect(hashes.size).toBe(1);
  });
});
