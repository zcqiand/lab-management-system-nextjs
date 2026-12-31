// ADR-0009 菜单快照缓存 — 镜像 springboot MenuSnapshotCache（方案 B）。
//
// 背景：saas 无 client_credentials、lab 库无 menus 表，唯一拿到「按用户角色
// 过滤的菜单」的时点是 SSO callback / refresh 瞬时持有 saas accessToken。
// 在那两个时点顺手调一次 saas /api/v1/me/menus，映射成契约 MenuNode 后
// 存入本缓存；GET /api/auth/menus 按 JWT sub 读，miss 回退 demo 菜单。
//
// 局限（单实例部署下可接受，与 springboot 同款）：进程内缓存多实例不共享；
// TTL 30min 后需 refresh 或重登重新填充；菜单变更生效时延 = min(refresh 周期, TTL)。

export interface ContractMenuNode {
  id: string;
  label: string;
  path?: string;
  icon?: string;
  children?: ContractMenuNode[];
}

/** saas EffectiveMenuNode（MenuRow + children 树，saas /me/menus 返回形状）。
 *  2026-09-13 对齐 saas 真实 payload：展示名是 title（不是 name），
 *  应用键是 clientId（2026-09-08 saas /apps/{code}→/clients/{clientId} 重命名随动），
 *  type 是 "menu"|"directory"（契约无此字段，适配时剥掉）。 */
interface SaasMenuNode {
  id: string;
  clientId?: string;
  parentId?: string | null;
  title: string;
  path?: string | null;
  icon?: string | null;
  type?: string;
  sortOrder?: number;
  children?: SaasMenuNode[];
}

interface MenuSnapshot {
  /** B 案双树：Record<appCode, 契约菜单树>（base 键 + en 孪生键同存）。 */
  menusByAppCode: Record<string, ContractMenuNode[]>;
  expiresAt: number;
}

const TTL_MS = 30 * 60 * 1000;

/** saas 侧 per-locale client 六语齐全（oauth_client seeds-i18n；lab-management 本体
 *  之外五孪生）。快照存储与 locale 选键共用此清单——新语言进家族须三处同批：
 *  saas client 注册、本清单、appCodeForLocale 映射。 */
export const PER_LOCALE_APP_CODES = [
  "lab-management-tw",
  "lab-management-en",
  "lab-management-ja",
  "lab-management-de",
  "lab-management-es",
] as const;

/**
 * B 案 per-locale client（2026-12-28 人批收尾批）：locale → 菜单 appCode 键映射。
 * 五语补全（2026-12-31，alice-ja 空菜单实付）：saas 侧 per-locale client 六语齐全
 * （lab-management-tw/en/ja/de/es），原映射只接了 en 腿 → ja/tw/de/es 用户全空菜单。
 * en/ja/de/es 族 → 对应孪生键；zh 族拆分：zh-TW → -tw，zh/zh-CN（默认）→ base 键；
 * 其余（含 null/空串/乱值）→ base 键。入参吃全标签（"zh-TW"/"ja-JP"），调用方
 * 勿再截首主子标签。分工：语言租户孪生行管「有没有」（saas 侧数据），Accept-Language
 * 头管「取哪份」（本仓选键）——两通道互补，任一侧缺失都是如实空，不跨键 fallback。
 */
export function appCodeForLocale(locale: string | null | undefined): string {
  const norm = locale?.trim().toLowerCase();
  if (!norm) return "lab-management";
  // zh 族拆分在前：zh-TW → -tw；zh/zh-CN/zh-HK 等其余 → base。
  if (norm === "zh-tw" || norm.startsWith("zh-tw-")) return "lab-management-tw";
  for (const key of ["en", "ja", "de", "es"] as const) {
    if (norm === key || norm.startsWith(`${key}-`)) return `lab-management-${key}`;
  }
  return "lab-management";
}

/**
 * globalThis 单例：next dev 下每路由 bundle 各持模块实例，模块级 Map 会让
 * login 写 A 实例、/api/auth/menus 读 B 实例 → 恒 miss → 503（T11 live 实证，
 * 与 membership-snapshot 同款修法）。
 */
const _g = globalThis as unknown as { __menuSnapshotStore?: Map<string, MenuSnapshot> };
const store = (_g.__menuSnapshotStore ??= new Map<string, MenuSnapshot>());

/** 写入/覆盖某用户的菜单快照（userId 为 JWT sub，按 appCode 双树存）。空参静默忽略。 */
export function putMenuSnapshot(
  userId: string | null | undefined,
  menusByAppCode: Record<string, ContractMenuNode[]> | null,
): void {
  if (!userId || !menusByAppCode) return;
  store.set(userId, { menusByAppCode, expiresAt: Date.now() + TTL_MS });
}

/** 读某用户的未过期快照按 appCode 取树；miss/过期/键缺失返回 null（调用方走自愈）。 */
export function getMenuSnapshot(
  userId: string | null | undefined,
  appCode: string = "lab-management",
): ContractMenuNode[] | null {
  if (!userId) return null;
  const snap = store.get(userId);
  if (!snap || snap.expiresAt < Date.now()) return null;
  return snap.menusByAppCode[appCode] ?? null;
}

/** 测试用：清空缓存。 */
export function __resetMenuSnapshotCache(): void {
  store.clear();
}

/**
 * 拉取并缓存某用户的 saas 菜单快照。失败（saas 5xx/网络/4xx）只 console.warn
 * 不抛 — 菜单不可用不应阻塞登录主流程（与 springboot cacheMenus 同语义）。
 *
 * 2026-08-28 saas MeService 真实现起，/me/menus 响应形状是
 * {@link Record}<appCode, EffectiveMenuNode[]>（shared 契约
 * saas-identity-platform-shared/tsp/routes/me.tsp getMyMenus 返
 * Record<EffectiveMenuNode[]>）—— 一次返该用户所有 app 下的菜单，本仓按 appCode
 * 取自己的子树再映射。早期错误版本把整个响应当 flat 数组 cast，tree.map 抛
 * `i.map is not a function`（对象无 .map），catch 吞掉 → 快照永远空 →
 * /api/auth/menus 503 MENUS_UNAVAILABLE。 springboot / aspnetcode 同款契约
 * 2026-08-28 同步改了，本仓漏改。
 */
export async function cacheMenuSnapshot(
  userId: string | null | undefined,
  saasAccessToken: string,
  saasBaseUrl: string,
  appCode = "lab-management",
): Promise<void> {
  if (!userId || !saasAccessToken) return;
  try {
    const url = `${saasBaseUrl.replace(/\/$/, "")}/api/v1/me/menus?appCode=${encodeURIComponent(appCode)}`;
    const resp = await fetch(url, {
      headers: { accept: "application/json", authorization: `Bearer ${saasAccessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      console.warn(`[menu-snapshot] saas /me/menus ${resp.status} for user ${userId}`);
      return;
    }
    const body = (await resp.json()) as Record<string, SaasMenuNode[] | undefined>;
    // B 案六键存储（2026-12-31 五语补全）：base + 五个 per-locale 孪生键都落库；
    // saas 侧缺失的键如实存空数组（不跨键 fallback——语言租户用户没有 base 菜单
    // 是合法形态，键缺失 null 才是 miss）。
    const menusByAppCode: Record<string, ContractMenuNode[]> = {};
    for (const key of new Set([appCode, ...PER_LOCALE_APP_CODES])) {
      menusByAppCode[key] = (body[key] ?? []).map(mapSaasMenu);
    }
    putMenuSnapshot(userId, menusByAppCode);
  } catch (err) {
    console.warn(
      `[menu-snapshot] fetch failed for user ${userId}: ${(err as Error).message}`,
    );
  }
}

/** saas EffectiveMenuNode → 契约 MenuNode（title→label，剥掉 clientId/parentId/type/sortOrder
 *  等本地不消费字段）。 */
function mapSaasMenu(node: SaasMenuNode): ContractMenuNode {
  const children = node.children ?? [];
  const out: ContractMenuNode = { id: node.id, label: node.title };
  if (node.path) out.path = node.path;
  if (node.icon) out.icon = node.icon;
  if (children.length > 0) out.children = children.map(mapSaasMenu);
  return out;
}
