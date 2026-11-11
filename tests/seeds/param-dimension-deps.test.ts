// 种子维度依赖不变式（REQ-2026-038 T-5 方案 A，2026-11-11 人裁）：
// 技术要求行的维度赋值（brand/spec/grade/model/sieve）必须落在该参数
// 声明的依赖维度内——依赖表来自标准分析（GB 1499.2-2024 表4/6/7 原文），
// 不是猜的。本次 spec=Φ22/grade=一级 污染（存活 4 个月）即无此门所致。
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect } from "vitest";
import { technicalRequirements } from "@lab/management-system-msw/fixtures";
import { checkDimensionDeps } from "../../src/seeds/parameter-dimension-deps";
import { fnTest } from "../fn";

describe("种子不变式：技术要求维度依赖（GB 1499.2-2024）", () => {
  fnTest(["M06.F06.I01"], "fixtures 面（vendor 84 行）无越维赋值", () => {
    const rows = technicalRequirements as unknown as Record<string, unknown>[];
    expect(checkDimensionDeps(rows)).toEqual([]);
  });

  fnTest(["M06.F06.I01"], "DB 种子面（src/seeds snake_case）无越维赋值", () => {
    const raw = readFileSync(
      path.resolve(process.cwd(), "src/seeds/inspection_technical_requirements.json"),
      "utf8",
    );
    expect(checkDimensionDeps(JSON.parse(raw) as Record<string, unknown>[])).toEqual([]);
  });

  fnTest(
    ["M06.F06.I01"],
    "机器门真的拦：力学行带 spec / 重量行带 brand / 任意行带 grade 均报红",
    () => {
      const mk = (over: Record<string, unknown>) => ({
        inspection_parameter_code: "IP-0086",
        inspection_object_code: "OBJ-SP01-P2",
        judgment_standard_code: "GB 1499.2-2024",
        brand: "HRB400",
        spec: null,
        grade: null,
        model: null,
        sieve: null,
        ...over,
      });
      const violations = checkDimensionDeps([
        mk({ spec: "Φ22" }), // 屈服强度：只许牌号（表6 语义）
        mk({ inspection_parameter_code: "IP-0153", brand: "HRB400", spec: "Φ6~12" }), // 重量偏差：只许规格（表4 语义）
        mk({ grade: "一级" }), // GB 1499.2 全参数无等级维度
        mk({ inspection_parameter_code: "IP-0155", spec: "Φ6~25" }), // 弯曲：牌号+规格 ✓ 不报
      ]);
      expect(violations).toHaveLength(3);
      expect(violations.join("\n")).toContain("IP-0086");
      expect(violations.join("\n")).toContain("IP-0153");
      expect(violations.join("\n")).toContain("grade");
    },
  );
});
