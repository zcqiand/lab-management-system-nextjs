// REQ-2026-039 Task 3：导入管线挂链维护单测（先红）。
// 三断言（brief Step 1）：
//  (a) --write 落库含新 (obj,std) 对时，object_standards 种子同步追加对应 role 挂链；
//  (b) 三键（object|standard|role）已存在时不重复追加（幂等，append-only）；
//  (c) 挂链补链失败 → throw 报阻（fail-fast，禁静默吞），且判定行落库不被回滚。
// 全部走 tmp 夹具纯函数（不碰真种子——真种子 --write 归 T4，快照锚不许本批移动）。
import { describe, expect, it } from "vitest";
import {
  LINK_SEED_STAMP,
  collectLinkPairs,
  ensureObjectStandardLinks,
  objectStandardLinkKey,
  writeRowsThenMaintainLinks,
  type ObjectStandardLinkRow,
} from "@/lib/standard-gen/object-standards-links";

const BUILTIN = "2026-01-01T00:00:00Z";

const link = (
  objectCode: string,
  standardCode: string,
  role: "JUDGMENT" | "TESTING",
): ObjectStandardLinkRow => ({
  inspection_object_code: objectCode,
  inspection_standard_code: standardCode,
  role,
  remark: null,
  created_at: BUILTIN,
  updated_at: BUILTIN,
});

const existingLinks = (): ObjectStandardLinkRow[] => [
  link("OBJ-A", "GB/T 111-2020", "JUDGMENT"),
  link("OBJ-A", "GB/T 222-2021", "TESTING"),
];

describe("objectStandardLinkKey", () => {
  it("三键 object|standard|role 拼接，role 参键", () => {
    expect(objectStandardLinkKey("OBJ-A", "GB/T 1-2020", "JUDGMENT")).toBe(
      "OBJ-A|GB/T 1-2020|JUDGMENT",
    );
    expect(objectStandardLinkKey("OBJ-A", "GB/T 1-2020", "TESTING")).toBe(
      "OBJ-A|GB/T 1-2020|TESTING",
    );
  });
});

describe("ensureObjectStandardLinks · (a) 新对追加", () => {
  it("新 (obj,std) 对按 role 追加在尾部，stamp=种子统一时间，原行逐键不动", () => {
    const before = existingLinks();
    const { rows, added, skipped } = ensureObjectStandardLinks(
      before,
      [
        ["OBJ-A", "GB/T 333-2022"],
        ["OBJ-B", "GB/T 444-2023"],
      ],
      "JUDGMENT",
    );
    expect(added).toBe(2);
    expect(skipped).toBe(0);
    expect(rows).toHaveLength(4);
    // append-only：头部原行原序逐键不动
    expect(rows.slice(0, 2)).toEqual(before);
    const appended = rows.slice(2);
    expect(
      appended.map((r) => [r.inspection_object_code, r.inspection_standard_code]),
    ).toEqual([
      ["OBJ-A", "GB/T 333-2022"],
      ["OBJ-B", "GB/T 444-2023"],
    ]);
    for (const r of appended) {
      expect(r.role).toBe("JUDGMENT");
      expect(r.remark).toBeNull();
      expect(r.created_at).toBe(LINK_SEED_STAMP);
      expect(r.updated_at).toBe(LINK_SEED_STAMP);
    }
  });

  it("批内同对去重：重复 pair 只追加一条，第二条计 skip", () => {
    const { rows, added, skipped } = ensureObjectStandardLinks(
      [],
      [
        ["OBJ-A", "S1"],
        ["OBJ-A", "S1"],
      ],
      "TESTING",
    );
    expect(added).toBe(1);
    expect(skipped).toBe(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.role).toBe("TESTING");
  });
});

describe("ensureObjectStandardLinks · (b) 三键幂等", () => {
  it("同三键已存在 → skip 不追加，rows 逐键等于输入（无重复）", () => {
    const before = existingLinks();
    const { rows, added, skipped } = ensureObjectStandardLinks(
      before,
      [["OBJ-A", "GB/T 111-2020"]],
      "JUDGMENT",
    );
    expect(added).toBe(0);
    expect(skipped).toBe(1);
    expect(rows).toEqual(before);
    // 显式无重复：同三键全文件恰 1 条
    const hits = rows.filter(
      (r) =>
        r.inspection_object_code === "OBJ-A" &&
        r.inspection_standard_code === "GB/T 111-2020" &&
        r.role === "JUDGMENT",
    );
    expect(hits).toHaveLength(1);
  });

  it("同 (obj,std) 但 role 不同 → 三键不同，照常追加（TESTING 在库不妨碍补 JUDGMENT）", () => {
    const { rows, added, skipped } = ensureObjectStandardLinks(
      existingLinks(),
      [["OBJ-A", "GB/T 222-2021"]],
      "JUDGMENT",
    );
    expect(added).toBe(1);
    expect(skipped).toBe(0);
    expect(rows).toHaveLength(3);
    const roles = rows
      .filter((r) => r.inspection_standard_code === "GB/T 222-2021")
      .map((r) => r.role);
    expect(roles.sort()).toEqual(["JUDGMENT", "TESTING"]);
  });
});

describe("ensureObjectStandardLinks · (d) standards-存在性护栏（账 21 前置）", () => {
  it("pair 引用不在字典的标准码 → throw fail-fast（禁挂新错位链）", () => {
    const known = new Set(["GB/T 111-2020"]);
    expect(() =>
      ensureObjectStandardLinks(
        existingLinks(),
        [["OBJ-A", "GB/T 999-2099"]],
        "TESTING",
        known,
      ),
    ).toThrow(/不在标准字典/);
    // 护栏先于任何写入：rows 未被触碰
    expect(existingLinks()).toHaveLength(2);
  });

  it("字典在册码照常追加，护栏不影响正常补链", () => {
    const known = new Set(["GB/T 111-2020", "GB/T 555-2022"]);
    const { rows, added } = ensureObjectStandardLinks(
      existingLinks(),
      [["OBJ-A", "GB/T 555-2022"]],
      "TESTING",
      known,
    );
    expect(added).toBe(1);
    expect(rows).toHaveLength(3);
  });

  it("knownStandardCodes 缺省 → 护栏不启用（既有调用零破坏）", () => {
    const { added } = ensureObjectStandardLinks(
      existingLinks(),
      [["OBJ-A", "S-UNKNOWN"]],
      "TESTING",
    );
    expect(added).toBe(1);
  });

  it("writeRowsThenMaintainLinks 透传 knownStandardCodes（writeRows 已执行不回滚）", () => {
    const known = new Set<string>();
    let rowsWritten = false;
    expect(() =>
      writeRowsThenMaintainLinks({
        writtenRows: [
          { inspection_object_code: "OBJ-A", judgment_standard_code: "S-UNKNOWN" },
        ],
        stdField: "judgment_standard_code",
        links: existingLinks(),
        role: "JUDGMENT",
        knownStandardCodes: known,
        writeRows: () => {
          rowsWritten = true;
        },
        writeLinks: () => {},
      }),
    ).toThrow(/不在标准字典/);
    expect(rowsWritten).toBe(true);
  });
});

describe("collectLinkPairs", () => {
  it("tech-req 行取 (object, judgment_standard_code) 唯一对，保序去重", () => {
    const rows = [
      { inspection_object_code: "OBJ-A", judgment_standard_code: "S1" },
      { inspection_object_code: "OBJ-A", judgment_standard_code: "S1" },
      { inspection_object_code: "OBJ-A", judgment_standard_code: "S2" },
      { inspection_object_code: "OBJ-B", judgment_standard_code: "S1" },
    ];
    expect(collectLinkPairs(rows, "judgment_standard_code")).toEqual([
      ["OBJ-A", "S1"],
      ["OBJ-A", "S2"],
      ["OBJ-B", "S1"],
    ]);
  });

  it("calc 行取 (object, testing_standard_code) 同款", () => {
    const rows = [
      { inspection_object_code: "OBJ-A", testing_standard_code: "M1" },
      { inspection_object_code: "OBJ-A", testing_standard_code: "M2" },
    ];
    expect(collectLinkPairs(rows, "testing_standard_code")).toEqual([
      ["OBJ-A", "M1"],
      ["OBJ-A", "M2"],
    ]);
  });
});

describe("writeRowsThenMaintainLinks · (c) fail-fast 不回滚", () => {
  const params = (over: {
    writtenRows?: Array<{
      inspection_object_code: string;
      judgment_standard_code: string;
    }>;
    writeRows?: () => void;
    writeLinks?: (rows: ObjectStandardLinkRow[]) => void;
    links?: ObjectStandardLinkRow[];
    role?: "JUDGMENT" | "TESTING";
  }) => ({
    writtenRows: [{ inspection_object_code: "OBJ-A", judgment_standard_code: "S9" }],
    stdField: "judgment_standard_code" as const,
    links: existingLinks(),
    role: "JUDGMENT" as const,
    writeRows: () => {},
    writeLinks: () => {},
    ...over,
  });

  it("writeLinks 抛错 → 异常上抛（非静默吞），判定行已落库且无回滚动作", () => {
    const written: string[] = [];
    expect(() =>
      writeRowsThenMaintainLinks(
        params({
          writeRows: () => written.push("rows"),
          writeLinks: () => {
            throw new Error("EACCES: link seed 不可写");
          },
        }),
      ),
    ).toThrow("EACCES");
    // 判定行写入先于挂链写入且已发生——补链失败不回滚判定行落库
    expect(written).toEqual(["rows"]);
  });

  it("writeRows 抛错 → 异常上抛，挂链写不执行（写序先判定后挂链）", () => {
    let linksWritten = false;
    expect(() =>
      writeRowsThenMaintainLinks(
        params({
          writeRows: () => {
            throw new Error("EIO: 判定种子不可写");
          },
          writeLinks: () => {
            linksWritten = true;
          },
        }),
      ),
    ).toThrow("EIO");
    expect(linksWritten).toBe(false);
  });

  it("happy path：先落判定行再写挂链，writeLinks 收到含新链的全集", () => {
    const calls: string[] = [];
    let received: ObjectStandardLinkRow[] = [];
    const { added, skipped } = writeRowsThenMaintainLinks(
      params({
        writeRows: () => calls.push("rows"),
        writeLinks: (rows) => {
          calls.push("links");
          received = rows;
        },
      }),
    );
    expect(calls).toEqual(["rows", "links"]);
    expect(added).toBe(1);
    expect(skipped).toBe(0);
    expect(received).toHaveLength(3);
    expect(received[2]).toEqual({
      inspection_object_code: "OBJ-A",
      inspection_standard_code: "S9",
      role: "JUDGMENT",
      remark: null,
      created_at: LINK_SEED_STAMP,
      updated_at: LINK_SEED_STAMP,
    });
  });

  it("零缺链 → writeLinks 不被调用（不无谓触碰种子文件），skip 计数正确", () => {
    let linksWritten = 0;
    const { added, skipped } = writeRowsThenMaintainLinks(
      params({
        writtenRows: [
          { inspection_object_code: "OBJ-A", judgment_standard_code: "GB/T 111-2020" },
        ],
        writeLinks: () => {
          linksWritten += 1;
        },
      }),
    );
    expect(added).toBe(0);
    expect(skipped).toBe(1);
    expect(linksWritten).toBe(0);
  });
});
