import { describe, it, expect } from "vitest";
import { resolveInterfaceByParam } from "@/features/data-entry/models/resolveInterfaceByParam";
// B1 Phase4 Task 13：真种子段锚切 shared/seeds 唯一源（src/seeds 镜像退役），
// snake 键形与下方 link 映射直接对应。
import { loadSharedSeedRaw } from "../../../helpers/shared-seeds";

const seedInterfaces = loadSharedSeedRaw("inspection_param_interfaces");
const seedLinks = loadSharedSeedRaw("inspection_param_interface_links");

/**
 * ADR-0056 第二波契约：componentPath / sortOrder / link.config 全部退役，
 * link 新增 inspectionStandardCode；多条 link 优先级 = 作用域特异性
 * （standardCode 精确命中 > reportNameCode 命中 > 通用兜底），同层取先登记者。
 */

const interfaces = [
  { code: "default", version: 1 },
  { code: "cc", version: 1, config: { area: 22500 } },
  { code: "cc100", version: 1, config: { area: 10000 } },
] as never[];

describe("resolveInterfaceByParam", () => {
  it("一个参数绑一个界面 → 返回 interfaceCode + config + version", () => {
    const r = resolveInterfaceByParam(interfaces, [
      { inspectionParameterCode: "IP-1", paramInterfaceCode: "cc" },
    ]);
    expect(r["IP-1"]).toEqual({
      interfaceCode: "cc",
      config: { area: 22500 },
      version: 1,
    });
  });
  it("一个参数绑多条通用 link → 取先登记者（稳定序，无 sortOrder）", () => {
    const r = resolveInterfaceByParam(interfaces, [
      { inspectionParameterCode: "IP-1", paramInterfaceCode: "cc100" },
      { inspectionParameterCode: "IP-1", paramInterfaceCode: "cc" },
    ]);
    expect(r["IP-1"]!.interfaceCode).toBe("cc100"); // 先登记者胜出
    expect((r["IP-1"]!.config as { area: number }).area).toBe(10000);
  });
  it("未绑的参数不出现", () => {
    const r = resolveInterfaceByParam(interfaces, []);
    expect(r["IP-9"]).toBeUndefined();
  });
  it("link 指向不存在的界面 → 忽略", () => {
    const r = resolveInterfaceByParam(interfaces, [
      { inspectionParameterCode: "IP-1", paramInterfaceCode: "ghost" },
    ]);
    expect(r["IP-1"]).toBeUndefined();
  });
});

describe("resolveInterfaceByParam 复验双倍（retest_mode；2026-11-20 收敛批——config 深拷贝翻倍约定，-retest 变体行退役）", () => {
  const ifaces = [
    {
      code: "mech",
      version: 3,
      config: {
        fields: [
          { type: "table", rows: 2 },
          { type: "select_series", count: 6 },
          { type: "number", label: "单值不动" },
        ],
      },
    },
  ] as never[];
  const links = [
    {
      inspectionParameterCode: "IP-0087",
      paramInterfaceCode: "mech",
      reportNameCode: "RN-102-1",
    },
  ];
  it("retestMode=double → 基础 code 命中 + config 深拷贝翻倍（table rows ×2、select_series count ×2、其余字段原样）", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1", undefined, "double");
    expect(r["IP-0087"]!.interfaceCode).toBe("mech");
    expect(r["IP-0087"]!.version).toBe(3);
    const cfg = r["IP-0087"]!.config as {
      fields: { type: string; rows?: number; count?: number; label?: string }[];
    };
    expect(cfg.fields[0]).toMatchObject({ type: "table", rows: 4 });
    expect(cfg.fields[1]).toMatchObject({ type: "select_series", count: 12 });
    expect(cfg.fields[2]).toMatchObject({ type: "number", label: "单值不动" });
  });
  it("翻倍写深拷贝——原 seed config 不被原地污染", () => {
    resolveInterfaceByParam(ifaces, links, "RN-102-1", undefined, "double");
    const cfg = (
      ifaces[0] as unknown as {
        config: { fields: { rows?: number; count?: number }[] };
      }
    ).config;
    expect(cfg.fields[0]?.rows).toBe(2);
    expect(cfg.fields[1]?.count).toBe(6);
  });
  it("rows/count 缺省翻倍基线=渲染器缺省（rows 2/count 2）", () => {
    const bare = [
      {
        code: "bare",
        version: 1,
        config: { fields: [{ type: "table" }, { type: "select_series" }] },
      },
    ] as never[];
    const r = resolveInterfaceByParam(
      bare,
      [{ inspectionParameterCode: "IP-1", paramInterfaceCode: "bare" }],
      undefined,
      undefined,
      "double",
    );
    const cfg = r["IP-1"]!.config as { fields: { rows?: number; count?: number }[] };
    expect(cfg.fields[0]?.rows).toBe(4);
    expect(cfg.fields[1]?.count).toBe(4);
  });
  it("retestMode=none/original/undefined → config 原样（不翻倍）", () => {
    for (const m of ["none", "original", undefined]) {
      const r = resolveInterfaceByParam(ifaces, links, "RN-102-1", undefined, m);
      const cfg = r["IP-0087"]!.config as { fields: { rows?: number; count?: number }[] };
      expect(cfg.fields[0]?.rows).toBe(2);
      expect(cfg.fields[1]?.count).toBe(6);
    }
  });
});

describe("resolveInterfaceByParam 作用域特异性（第二波裁定）", () => {
  const ifaces = [
    { code: "weld", version: 1 },
    { code: "mech", version: 1, config: { formulaKey: "tensile_strength" } },
    {
      code: "conn",
      version: 1,
      config: { formulaKey: "tensile_strength", connection: true },
    },
  ] as never[];
  const links = [
    { inspectionParameterCode: "IP-0087", paramInterfaceCode: "weld" }, // 通用（无作用域）= 焊接兜底
    {
      inspectionParameterCode: "IP-0087",
      paramInterfaceCode: "mech",
      reportNameCode: "RN-102-1",
    },
    {
      inspectionParameterCode: "IP-0087",
      paramInterfaceCode: "conn",
      reportNameCode: "RN-102-2",
    },
  ];
  it("reportNameCode 命中(RN-102-1) → 力学界面", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1");
    expect(r["IP-0087"]!.interfaceCode).toBe("mech");
    expect((r["IP-0087"]!.config as { connection?: boolean }).connection).toBeUndefined();
  });
  it("reportNameCode 命中(RN-102-2) → 连接界面", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-2");
    expect((r["IP-0087"]!.config as { connection?: boolean }).connection).toBe(true);
  });
  it("焊接报告(RN-102-3) 无作用域命中 → 退回通用兜底", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-3");
    expect(r["IP-0087"]!.interfaceCode).toBe("weld");
  });
  it("无 categoryCode → 退回通用关联", () => {
    const r = resolveInterfaceByParam(ifaces, links);
    expect(r["IP-0087"]!.interfaceCode).toBe("weld");
  });

  it("inspectionStandardCode 精确命中 > reportNameCode > 通用", () => {
    const ifaces2 = [
      { code: "generic", version: 1, config: { tier: "generic" } },
      { code: "by-report", version: 1, config: { tier: "report" } },
      { code: "by-std", version: 1, config: { tier: "std" } },
    ] as never[];
    const links2 = [
      { inspectionParameterCode: "IP-9", paramInterfaceCode: "generic" },
      {
        inspectionParameterCode: "IP-9",
        paramInterfaceCode: "by-report",
        reportNameCode: "RN-1",
      },
      {
        inspectionParameterCode: "IP-9",
        paramInterfaceCode: "by-std",
        inspectionStandardCode: "STD-A",
      },
    ];
    const r = resolveInterfaceByParam(ifaces2, links2, "RN-1", "STD-A");
    expect((r["IP-9"]!.config as { tier: string }).tier).toBe("std");
    // 只给报告作用域 → report 命中
    const r2 = resolveInterfaceByParam(ifaces2, links2, "RN-1");
    expect((r2["IP-9"]!.config as { tier: string }).tier).toBe("report");
    // 都不命中 → 通用兜底
    const r3 = resolveInterfaceByParam(ifaces2, links2, "RN-X");
    expect((r3["IP-9"]!.config as { tier: string }).tier).toBe("generic");
  });
});

/**
 * 真种子回归（2026-11-11 用户报障「反向弯曲界面没有改过来」）：
 * RN-102-1 下 IP-0152 同时存在旧占位链（→rebar-mech-tensile，2026-01-01 时代）
 * 与新模板卡链（→rebar-reverse-bend）——同层先登记者胜出，旧链排在前面抢走解析，
 * 反向弯曲一直渲染成抗拉表格卡。裁定：反向弯曲按报告模板独立建卡，旧占位链退役。
 */
describe("真种子：RN-102-1 三新卡解析（2026-11-11 用户裁定批回归锚）", () => {
  const ifaces = (
    seedInterfaces as { code: string; version: number; config: unknown }[]
  ).map((r) => ({ code: r.code, version: r.version, config: r.config })) as never[];
  const links = (seedLinks as unknown as Record<string, string>[]).map((r) => ({
    inspectionParameterCode: r["inspection_parameter_code"],
    paramInterfaceCode: r["param_interface_code"],
    reportNameCode: r["report_name_code"] || undefined,
    inspectionStandardCode: r["inspection_standard_code"] || undefined,
  })) as never[];

  it("IP-0152 反向弯曲 → rebar-reverse-bend（旧占位链 rebar-mech-tensile 不再遮蔽）", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1");
    expect(r["IP-0152"]!.interfaceCode).toBe("rebar-reverse-bend");
  });
  it("IP-0155 弯曲性能 → rebar-bend（全局焊接链不被 RN-102-1 命中）", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1");
    expect(r["IP-0155"]!.interfaceCode).toBe("rebar-bend");
  });
  it("IP-0153 重量偏差 → rebar-weight-deviation", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1");
    expect(r["IP-0153"]!.interfaceCode).toBe("rebar-weight-deviation");
  });
});

/**
 * 真种子回归（2026-11-12 用户裁定「同批清理」；2026-11-29 批R34人裁1 合一改锚）：
 * 2026-11-10 拆卡波只加了新卡链没删旧占位链，同 IP-0152 模式——同层先登记者胜出，
 * 旧链抢走解析：
 *  - IP-0560 超强比：旧链 →rebar-mech-yield-ratio（2026-01-01，错绑强屈比卡）
 *    遮蔽新链 →rebar-mech-super-ratio（2026-11-10）；
 *  - Agt 卡（最大力总伸长率）：2026-11-29 人裁⑨c IP-0097 删码合一 IP-0151，
 *    RN-102-1 作用域 link →rebar-mech-agt（机械连接域通用 link
 *    →rebar-mech-connection-agt 不受影响，外报告作用域不作兜底）。
 * 裁定：旧占位链退役；Agt 卡经 RN-102-1 作用域解析。
 */
describe("真种子：拆卡旧占位链清理（IP-0560；Agt=IP-0151 作用域，2026-11-29 回归锚）", () => {
  const ifaces = (
    seedInterfaces as { code: string; version: number; config: unknown }[]
  ).map((r) => ({ code: r.code, version: r.version, config: r.config })) as never[];
  const links = (seedLinks as unknown as Record<string, string>[]).map((r) => ({
    inspectionParameterCode: r["inspection_parameter_code"],
    paramInterfaceCode: r["param_interface_code"],
    reportNameCode: r["report_name_code"] || undefined,
    inspectionStandardCode: r["inspection_standard_code"] || undefined,
  })) as never[];

  it("IP-0560 超强比 → rebar-mech-super-ratio（旧占位链 rebar-mech-yield-ratio 不再遮蔽）", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1");
    expect(r["IP-0560"]!.interfaceCode).toBe("rebar-mech-super-ratio");
  });
  it("IP-0151 最大力下总延伸率 @RN-102-1 → rebar-mech-agt（作用域优先于机械连接通用链）", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1");
    expect(r["IP-0151"]!.interfaceCode).toBe("rebar-mech-agt");
  });
  it("IP-0151 无报告作用域 → 通用 rebar-mech-connection-agt（机械连接域不受 102 合一影响）", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-2");
    expect(r["IP-0151"]!.interfaceCode).toBe("rebar-mech-connection-agt");
  });
  it("IP-0559 强屈比不受影响 → 仍 rebar-mech-yield-ratio", () => {
    const r = resolveInterfaceByParam(ifaces, links, "RN-102-1");
    expect(r["IP-0559"]!.interfaceCode).toBe("rebar-mech-yield-ratio");
  });
});
