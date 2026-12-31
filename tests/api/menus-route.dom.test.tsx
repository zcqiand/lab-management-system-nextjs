// ADR-0009 fnTest — GET /api/auth/menus route：saas 快照缓存 → miss 503。
//
// 数据链三段（与 lab-springboot AuthService.menus 同语义）：
//   1. Bearer JWT sub 命中快照缓存 → 返回快照（SSO callback / 密码登录时 cacheMenuSnapshot 写入）
//   2. miss（无 token / 无 sub / 过期 / 未缓存）→ 503 MENUS_UNAVAILABLE
//      （2026-08-27 起 demo 兜底删除：假树不再下发，前端回退静态菜单）
// 直接调 route handler（auth.dom.test.tsx 同款模式）；menu-snapshot 缓存单测
// 覆盖 TTL 与映射。

import { describe, beforeEach, expect, vi, afterEach } from "vitest";
import { fnTest } from "../fn";

import { GET as menusGET } from "@/app/api/auth/menus/route";
import {
  putMenuSnapshot,
  getMenuSnapshot,
  appCodeForLocale,
  __resetMenuSnapshotCache,
  cacheMenuSnapshot,
  type ContractMenuNode,
} from "@/lib/auth/menu-snapshot";

/** 造一个 payload 段为 {sub} 的伪 JWT（route 只解不验签，签名段任意）。 */
function fakeJwt(sub: string): string {
  const b64url = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${b64url({ alg: "none" })}.${b64url({ sub })}.${b64url({ sig: 0 })}`;
}

function reqWithBearer(token: string | null): Request {
  return new Request("http://localhost/api/auth/menus", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

/** 带 Accept-Language 头的请求（null = 不带该头）。 */
function reqWithBearerLang(token: string, acceptLanguage: string | null): Request {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (acceptLanguage !== null) headers["accept-language"] = acceptLanguage;
  return new Request("http://localhost/api/auth/menus", { headers });
}

beforeEach(() => {
  __resetMenuSnapshotCache();
});

describe("ADR-0009 /api/auth/menus 快照链", () => {
  fnTest(["M01.F04.I04"], "快照命中：Bearer sub 有快照 → 返回快照树", async () => {
    const snap: ContractMenuNode[] = [
      {
        id: "g1",
        label: "saas 分组",
        children: [{ id: "leaf", label: "saas 页面", path: "/p" }],
      },
    ];
    // B 案双树 store：Record<appCode, tree>（2026-12-28 收尾批）
    putMenuSnapshot("user-1", { "lab-management": snap });

    const res = await menusGET(reqWithBearer(fakeJwt("user-1")));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ContractMenuNode[];
    expect(body).toEqual(snap);
  });

  fnTest(
    ["M01.F04.I04"],
    "快照 miss：无 token / sub 无快照 → 401（ADR-0019 删 demo 兜底）",
    async () => {
      // ADR-0019：删「无 Bearer = USER-A 走自愈」反模式。无 Bearer 必须 401,不再走自愈。
      // 真路径要 login 后拿 token 才能调 /menus,miss 时 503 走原逻辑。
      const res1 = await menusGET(reqWithBearer(null));
      expect(res1.status).toBe(401);
      expect(((await res1.json()) as { code: string }).code).toBe("UNAUTHORIZED");

      // 有 token 但该 sub 从未缓存 → 503
      const res2 = await menusGET(reqWithBearer(fakeJwt("stranger")));
      expect(res2.status).toBe(503);

      // 非三段 token（不是 JWT）→ sub 解不出 → 401 (Bearer 缺失语义)
      const res3 = await menusGET(reqWithBearer("not-a-jwt"));
      expect(res3.status).toBe(401);
    },
  );

  fnTest(
    ["M01.F04.I01"],
    "动态菜单下发：route 文件 @entry M01.F04.I01 锚点存在",
    async () => {
      // I01 是「菜单下发」API 端点本身；功能树要求源码挂锚点，避免锚点丢失
      // 后 L5 误报已上线却无入口。
      const fs = await import("node:fs");
      const path = await import("node:path");
      const src = fs.readFileSync(
        path.resolve(process.cwd(), "src/app/api/auth/menus/route.ts"),
        "utf8",
      );
      expect(src).toMatch(/@entry M01\.F04\.I01/);
      expect(src).toMatch(/export async function GET/);
    },
  );
});

describe("menu-snapshot 缓存单测", () => {
  fnTest(
    ["M01.F04.I04"],
    "getMenuSnapshot：未写入/空 userId → null；按 appCode 键读取",
    () => {
      expect(getMenuSnapshot("nobody")).toBeNull();
      expect(getMenuSnapshot(null)).toBeNull();

      const tree: ContractMenuNode[] = [{ id: "a", label: "A" }];
      const enTree: ContractMenuNode[] = [{ id: "b", label: "B" }];
      putMenuSnapshot("u9", { "lab-management": tree, "lab-management-en": enTree });
      expect(getMenuSnapshot("u9")).toEqual(tree); // 缺省键 = lab-management
      expect(getMenuSnapshot("u9", "lab-management")).toEqual(tree);
      expect(getMenuSnapshot("u9", "lab-management-en")).toEqual(enTree);
      // store 里不存在的键 → null（不跨键 fallback）
      expect(getMenuSnapshot("u9", "lab-management-ja")).toBeNull();

      // 空参静默忽略（cacheMenuSnapshot 防御分支的同款输入）
      putMenuSnapshot(null, { "lab-management": tree });
      putMenuSnapshot("u9", null);
      expect(getMenuSnapshot("u9")).toEqual(tree); // null Record 不覆盖已有快照
    },
  );
});

// ---------------------------------------------------------------------------
// cacheMenuSnapshot：saas /api/v1/me/menus 响应形状为 Record<appCode, EffectiveMenuNode[]>
// （shared 契约 tsp/routes/me.tsp:24，2026-08-28 真实现上线）。
// 必须按 appCode 取子树再做 SaasMenuNode → ContractMenuNode 映射。
// 之前 as SaasMenuNode[] flat cast 是错的——i.map is not a function。
describe("cacheMenuSnapshot：saas /me/menus Record<appCode, EffectiveMenuNode[]> 解析", () => {
  const origFetch = globalThis.fetch;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    __resetMenuSnapshotCache();
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  function mockSaas(body: unknown, status = 200): ReturnType<typeof vi.fn> {
    fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  }

  fnTest(
    ["M01.F04.I04"],
    "Record 形状：appCode 命中 → 写入子树 + 完成 title→label 映射 + 跨 app 数据不污染",
    async () => {
      // saas 真实 payload 形状（2026-09-08 clientId 重命名后）：展示名 title，type menu|directory
      mockSaas({
        "lab-management": [
          {
            id: "g1",
            clientId: "lab-management",
            title: "分组1",
            type: "directory",
            path: null,
            icon: null,
            sortOrder: 15,
            children: [
              {
                id: "p1",
                clientId: "lab-management",
                title: "页面1",
                type: "menu",
                path: "p1",
                icon: "Icon1",
                sortOrder: 1,
              },
            ],
          },
          {
            id: "p2",
            clientId: "lab-management",
            title: "页面2",
            type: "menu",
            path: "p2",
            sortOrder: 2,
          },
        ],
        // 跨 app 数据（i18n 种子真实存在的另一应用，带菜单行才测得出泄漏），
        // 绝不能进 lab-management 快照——2026-12-28 人裁 erp/crm 剔除后改锚六语应用
        "lab-management-en": [
          {
            id: "lmen-1",
            clientId: "lab-management-en",
            title: "Dashboard",
            type: "menu",
          },
        ],
      });

      await cacheMenuSnapshot("user-x", "tok", "http://saas", "lab-management");

      expect(getMenuSnapshot("user-x", "lab-management")).toEqual([
        {
          id: "g1",
          label: "分组1",
          children: [{ id: "p1", label: "页面1", path: "p1", icon: "Icon1" }],
        },
        { id: "p2", label: "页面2", path: "p2" },
      ]);

      // B 案双键存储：响应里同现的 en 孪生键也落库（映射后），base 键不吞它
      expect(getMenuSnapshot("user-x", "lab-management-en")).toEqual([
        { id: "lmen-1", label: "Dashboard" },
      ]);

      // URL 带 appCode query 参数 + Bearer header
      const [calledUrl, calledInit] = fetchMock.mock.calls[0]!;
      expect(String(calledUrl)).toContain("/api/v1/me/menus?appCode=lab-management");
      expect((calledInit as RequestInit).headers).toMatchObject({
        authorization: "Bearer tok",
      });
    },
  );

  fnTest(
    ["M01.F04.I04"],
    "Record 形状：appCode 不在响应里 → 写空快照（saas 无本 app 菜单的合法形态）",
    async () => {
      mockSaas({
        "lab-management-en": [
          {
            id: "lmen-1",
            clientId: "lab-management-en",
            title: "Dashboard",
            type: "menu",
          },
        ],
      });

      await cacheMenuSnapshot("user-y", "tok", "http://saas", "lab-management");

      expect(getMenuSnapshot("user-y", "lab-management")).toEqual([]); // 空数组 ≠ null，仍是合法快照
    },
  );

  fnTest(["M01.F04.I04"], "Record 形状：响应是空对象 → 写空快照", async () => {
    mockSaas({});

    await cacheMenuSnapshot("user-z", "tok", "http://saas", "lab-management");

    expect(getMenuSnapshot("user-z", "lab-management")).toEqual([]);
  });

  fnTest(["M01.F04.I04"], "5xx → 不写快照 + warn（登录主流程不阻塞）", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockSaas({ code: "INTERNAL", message: "boom" }, 503);

    await cacheMenuSnapshot("user-w", "tok", "http://saas", "lab-management");

    expect(getMenuSnapshot("user-w", "lab-management")).toBeNull();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("[menu-snapshot] saas /me/menus 503"),
    );
  });

  fnTest(["M01.F04.I04"], "网络异常 → 不写快照 + warn", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await cacheMenuSnapshot("user-v", "tok", "http://saas", "lab-management");

    expect(getMenuSnapshot("user-v", "lab-management")).toBeNull();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("fetch failed for user user-v"),
    );
  });

  fnTest(["M01.F04.I04"], "userId/token 空 → 静默不写不发请求", async () => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await cacheMenuSnapshot(null, "tok", "http://saas");
    await cacheMenuSnapshot("u", "", "http://saas");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(getMenuSnapshot(null)).toBeNull();
    expect(getMenuSnapshot("u")).toBeNull();
  });

  fnTest(
    ["M01.F04.I04"],
    "双键存储：响应两 app 同现 → 两键都落库（B 案孪生行管有没有，头管取哪份）",
    async () => {
      mockSaas({
        "lab-management": [
          {
            id: "z1",
            clientId: "lab-management",
            title: "仪表盘",
            type: "menu",
            path: "dashboard",
          },
        ],
        "lab-management-en": [
          {
            id: "e1",
            clientId: "lab-management-en",
            title: "Dashboard",
            type: "menu",
            path: "dashboard",
          },
        ],
      });

      await cacheMenuSnapshot("user-dual", "tok", "http://saas");

      expect(getMenuSnapshot("user-dual", "lab-management")).toEqual([
        { id: "z1", label: "仪表盘", path: "dashboard" },
      ]);
      expect(getMenuSnapshot("user-dual", "lab-management-en")).toEqual([
        { id: "e1", label: "Dashboard", path: "dashboard" },
      ]);
    },
  );

  fnTest(
    ["M01.F04.I04"],
    "双键存储：en 孪生键缺失 → 存空数组，不 fallback 到 base 键",
    async () => {
      // en 用户（语言租户）在 saas 侧没有 base app 菜单是合法形态——en 键如实存 []，
      // 读侧按 appCode 取键，缺键 null 才触发自愈，[] 是「有快照但空」。
      mockSaas({
        "lab-management": [
          { id: "z1", clientId: "lab-management", title: "仪表盘", type: "menu" },
        ],
      });

      await cacheMenuSnapshot("user-nofb", "tok", "http://saas");

      expect(getMenuSnapshot("user-nofb", "lab-management-en")).toEqual([]);
      expect(getMenuSnapshot("user-nofb", "lab-management")).toEqual([
        { id: "z1", label: "仪表盘" },
      ]);
    },
  );

  // 六键存储（2026-12-31 五语补全）：ja/tw/de/es 孪生键与 base/en 同批落库；
  // saas 侧缺失的键如实存 []，不跨键 fallback。
  fnTest(
    ["M01.F04.I04"],
    "六键存储：saas 只回 -ja 树 → -ja 可读，其余孪生键如实空数组",
    async () => {
      mockSaas({
        "lab-management-ja": [
          {
            id: "j1",
            clientId: "lab-management-ja",
            title: "ダッシュボード",
            type: "menu",
          },
        ],
      });

      await cacheMenuSnapshot("user-ja", "tok", "http://saas");

      expect(getMenuSnapshot("user-ja", "lab-management-ja")).toEqual([
        { id: "j1", label: "ダッシュボード" },
      ]);
      expect(getMenuSnapshot("user-ja", "lab-management-tw")).toEqual([]);
      expect(getMenuSnapshot("user-ja", "lab-management-de")).toEqual([]);
      expect(getMenuSnapshot("user-ja", "lab-management-es")).toEqual([]);
      expect(getMenuSnapshot("user-ja", "lab-management-en")).toEqual([]);
      expect(getMenuSnapshot("user-ja", "lab-management")).toEqual([]);
    },
  );
});

// ---------------------------------------------------------------------------
// B 案 per-locale client（2026-12-28 人批收尾批）：locale → appCode 键映射。
// en/en-US 等英语族 → lab-management-en；其余（含缺失/乱值）→ base 键。
describe("appCodeForLocale：locale → appCode 键映射（B 案）", () => {
  fnTest(["M01.F04.I04"], "en 族（含大小写/空白/子标签）→ lab-management-en", () => {
    expect(appCodeForLocale("en")).toBe("lab-management-en");
    expect(appCodeForLocale("en-US")).toBe("lab-management-en");
    expect(appCodeForLocale("en-GB")).toBe("lab-management-en");
    expect(appCodeForLocale("  EN-us ")).toBe("lab-management-en");
  });

  fnTest(["M01.F04.I04"], "null/undefined/空串/乱值/非 en → lab-management", () => {
    expect(appCodeForLocale(null)).toBe("lab-management");
    expect(appCodeForLocale(undefined)).toBe("lab-management");
    expect(appCodeForLocale("")).toBe("lab-management");
    expect(appCodeForLocale("zh-CN")).toBe("lab-management");
    expect(appCodeForLocale("garbage!!")).toBe("lab-management");
  });

  // 五语映射补全（2026-12-31 alice-ja 空菜单实付）：saas 侧 2026-12-28 起
  // per-locale client 六语齐全（lab-management-tw/en/ja/de/es），映射只接了 en 腿
  // → ja/tw/de/es 用户全空菜单。zh 族特殊：zh-CN（默认）→ base，zh-TW → -tw。
  fnTest(["M01.F04.I04"], "ja/de/es 族（含子标签）→ 对应 per-locale 键", () => {
    expect(appCodeForLocale("ja")).toBe("lab-management-ja");
    expect(appCodeForLocale("ja-JP")).toBe("lab-management-ja");
    expect(appCodeForLocale("  JA-jp ")).toBe("lab-management-ja");
    expect(appCodeForLocale("de")).toBe("lab-management-de");
    expect(appCodeForLocale("de-DE")).toBe("lab-management-de");
    expect(appCodeForLocale("es")).toBe("lab-management-es");
    expect(appCodeForLocale("es-ES")).toBe("lab-management-es");
  });

  fnTest(["M01.F04.I04"], "zh-TW → lab-management-tw；zh/zh-CN 仍 base", () => {
    expect(appCodeForLocale("zh-TW")).toBe("lab-management-tw");
    expect(appCodeForLocale("zh-tw")).toBe("lab-management-tw");
    expect(appCodeForLocale("zh")).toBe("lab-management");
    expect(appCodeForLocale("zh-CN")).toBe("lab-management");
    expect(appCodeForLocale("zh-HK")).toBe("lab-management");
  });
});

// ---------------------------------------------------------------------------
// route 层：Accept-Language 首主子标签（逗号切首段、按 - 截）→ appCodeForLocale。
// 响应形状不变（仍是该 appCode 的树数组）。
describe("/api/auth/menus Accept-Language 挑键（B 案 per-locale client）", () => {
  const zhTree: ContractMenuNode[] = [
    {
      id: "g1",
      label: "仪表盘",
      children: [{ id: "l1", label: "接样管理", path: "receipts" }],
    },
  ];
  const enTree: ContractMenuNode[] = [
    {
      id: "g1",
      label: "Dashboard",
      children: [{ id: "l1", label: "Sample Receipts", path: "receipts" }],
    },
  ];

  function seedBoth(userId: string): void {
    putMenuSnapshot(userId, { "lab-management": zhTree, "lab-management-en": enTree });
  }

  fnTest(
    ["M01.F04.I04"],
    "Accept-Language en-US → lab-management-en 树（Dashboard）",
    async () => {
      seedBoth("user-lang1");
      const res = await menusGET(
        reqWithBearerLang(fakeJwt("user-lang1"), "en-US,en;q=0.9"),
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(enTree);
    },
  );

  fnTest(
    ["M01.F04.I04"],
    "无 Accept-Language 头 → 默认 lab-management 树（仪表盘）",
    async () => {
      seedBoth("user-lang2");
      const res = await menusGET(reqWithBearerLang(fakeJwt("user-lang2"), null));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(zhTree);
    },
  );

  fnTest(["M01.F04.I04"], "Accept-Language 乱值 → 回退默认树（仪表盘）", async () => {
    seedBoth("user-lang3");
    const res = await menusGET(
      reqWithBearerLang(fakeJwt("user-lang3"), "xx-YY,garbage!!;q=0.1"),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(zhTree);
  });

  // 五语补全（2026-12-31）：AL 全标签透传（zh-TW 不能被首主子标签截成 zh）。
  fnTest(["M01.F04.I04"], "Accept-Language zh-TW → lab-management-tw 树", async () => {
    const twTree: ContractMenuNode[] = [
      {
        id: "g1",
        label: "儀表板",
        children: [{ id: "l1", label: "接樣管理", path: "receipts" }],
      },
    ];
    const jaTree: ContractMenuNode[] = [{ id: "g1", label: "ダッシュボード" }];
    putMenuSnapshot("user-lang4", {
      "lab-management": zhTree,
      "lab-management-tw": twTree,
      "lab-management-ja": jaTree,
    });
    const resTw = await menusGET(
      reqWithBearerLang(fakeJwt("user-lang4"), "zh-TW,zh;q=0.9"),
    );
    expect(resTw.status).toBe(200);
    expect(await resTw.json()).toEqual(twTree);

    const resJa = await menusGET(
      reqWithBearerLang(fakeJwt("user-lang4"), "ja-JP,ja;q=0.9"),
    );
    expect(resJa.status).toBe(200);
    expect(await resJa.json()).toEqual(jaTree);
  });
});
