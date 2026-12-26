# -*- coding: utf-8 -*-
"""
用途: TP-A 改前/改后静态清单巡检（只读对账，零 agy 额度）——沿第 15 章巡检链方法（ch019 前置实测臂）
输入: --wt worktree 绝对路径; --out 输出报告绝对路径
Output: 静态清单文本报告逐字落盘（API 路由/drizzle 表/测试件/audit 文件/seeds manifest/src/lib
        六类全清单+计数；seeds 段按键数核验法三步：先数键->再数件->后读数）
是否确定性: 是（同输入同输出；纯文件系统+正则读取，排序后输出，零网络零随机零 agy）
复用提示: 换 worktree 只改 --wt/--out 两参；巡检面扩展须同步 reconciliation-record.md 对账项口径
"""
import argparse
import json
import re
from pathlib import Path


def walk_route_files(api_dir: Path):
    """全量 route.ts 清单（相对路径排序）。"""
    return sorted(p.relative_to(api_dir).as_posix() for p in api_dir.rglob("route.ts"))


def pg_tables(schema_ts: Path):
    """src/db/schema.ts 的 pgTable 导出清单（导出名+DB 表名）+计数。"""
    text = schema_ts.read_text(encoding="utf-8")
    pairs = re.findall(r"export const (\w+)\s*=\s*pgTable\(\s*[\"']([\w.]+)[\"']", text)
    return pairs


def test_files(tests_dir: Path):
    all_ts = sorted(
        p.relative_to(tests_dir).as_posix()
        for p in tests_dir.rglob("*.test.ts*")
    )
    integration = sorted(p for p in all_ts if p.startswith("integration/"))
    return all_ts, integration


def audit_face(src_dir: Path):
    """src 下路径含 audit 或 compliance-report 的文件清单（TP-A 改动面锚定）。"""
    hits = []
    for p in src_dir.rglob("*"):
        if not p.is_file():
            continue
        rel = p.relative_to(src_dir).as_posix()
        low = rel.lower()
        if "audit" in low or "compliance-report" in low:
            hits.append(rel)
    return sorted(hits)


def seeds_face(seeds_dir: Path, scripts_dir: Path):
    """seeds 键数核验法三步：先数键(manifest tables 条目)->再数件(实件 json)->后读数(实件元素数 vs 声明 count)。"""
    lines = []
    manifest_path = seeds_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    tables = manifest.get("tables", [])
    lines.append("[seeds] 先数键: manifest.json 顶层键 = %s（%d 个）" % (list(manifest.keys()), len(manifest)))
    lines.append("[seeds] 先数键: manifest.tables 条目数 = %d" % len(tables))
    declared = {t["file"]: t for t in tables}

    actual_files = sorted(p.name for p in seeds_dir.glob("*.json") if p.name != "manifest.json")
    lines.append("[seeds] 再数件: src/seeds 实件 json（不含 manifest.json）= %d 件: %s" % (len(actual_files), actual_files))

    declared_files = sorted(declared.keys())
    lines.append("[seeds] 再数件: manifest 登记件 = %d 件: %s" % (len(declared_files), declared_files))
    missing = sorted(set(declared_files) - set(actual_files))
    extra = sorted(set(actual_files) - set(declared_files))
    lines.append("[seeds] 对齐: manifest 登记但无实件 = %s；实件但未登记 = %s" % (missing, extra))

    lines.append("[seeds] 后读数: 逐件实际元素数 vs manifest 声明 count")
    for f in actual_files:
        data = json.loads((seeds_dir / f).read_text(encoding="utf-8"))
        n = len(data) if isinstance(data, list) else -1
        decl = declared.get(f, {}).get("count", "(未登记)")
        mark = "OK" if n == decl else "MISMATCH"
        lines.append("[seeds]   %-24s 实际=%-6s 声明=%-6s %s" % (f, n, decl, mark))

    m = re.search(r"tenant_audit_log", (scripts_dir / "seed-db.mjs").read_text(encoding="utf-8"))
    lines.append("[seeds] scripts/seed-db.mjs 引用 tenant_audit_log = %s" % ("有(命中 %d 处以上)" % 1 if m else "无"))
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wt", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    wt = Path(args.wt).resolve()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)

    L = []
    L.append("=" * 72)
    L.append("TP-A 静态清单巡检（沿第 15 章巡检链方法；只读；零 agy）")
    L.append("worktree: %s" % wt)
    L.append("（HEAD 与 status 由 run_dynamic.py 的 git 态命令逐字记录，本脚本只管静态清单）")
    L.append("=" * 72)

    # A. API 路由
    api_dir = wt / "src" / "app" / "api"
    routes = walk_route_files(api_dir)
    tenants_sub = sorted(r for r in routes if r.startswith("v1/tenants/[tenantId]/"))
    L.append("")
    L.append("[A] API 路由清单+计数")
    L.append("[A] 全量 route.ts = %d 个" % len(routes))
    for r in routes:
        L.append("[A]   %s" % r)
    L.append("[A] 其中 tenants/[tenantId] 子树 = %d 个" % len(tenants_sub))
    for r in tenants_sub:
        L.append("[A]   %s" % r)

    # B. drizzle 表
    pairs = pg_tables(wt / "src" / "db" / "schema.ts")
    L.append("")
    L.append("[B] drizzle 表清单+计数（src/db/schema.ts pgTable 导出）= %d 张" % len(pairs))
    for name, table in pairs:
        L.append("[B]   %-22s -> %s" % (name, table))

    # C. 测试件
    all_ts, integration = test_files(wt / "tests")
    L.append("")
    L.append("[C] 测试件清单+计数")
    L.append("[C] tests/** 全量 = %d 件" % len(all_ts))
    for f in all_ts:
        L.append("[C]   %s" % f)
    L.append("[C] tests/integration = %d 件" % len(integration))
    for f in integration:
        L.append("[C]   %s" % f)

    # D. audit/api 文件清单
    hits = audit_face(wt / "src")
    L.append("")
    L.append("[D] src 下 audit / compliance-report 词面文件清单 = %d 件" % len(hits))
    for f in hits:
        L.append("[D]   %s" % f)

    # E. seeds（键数核验法）
    L.append("")
    L.extend(seeds_face(wt / "src" / "seeds", wt / "scripts"))

    # F. src/lib 文件清单
    lib_files = sorted(p.name for p in (wt / "src" / "lib").iterdir() if p.is_file())
    L.append("")
    L.append("[F] src/lib 文件清单 = %d 件: %s" % (len(lib_files), lib_files))

    text = "\n".join(L) + "\n"
    out.write_text(text, encoding="utf-8")
    print("written:", out, "lines:", len(L))


if __name__ == "__main__":
    main()
