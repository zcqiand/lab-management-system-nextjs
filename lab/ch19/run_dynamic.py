# -*- coding: utf-8 -*-
"""
用途: TP-A 改前/改后动态命令巡检（只读对账，零 agy 额度）——沿第 15 章巡检链方法（ch019 前置实测臂）
      每命令全量记录：时刻(起止)/退出码/输出全文/输出行数，禁摘录禁估算；命令失败照实留痕。
输入: --wt worktree 绝对路径; --outdir 输出目录绝对路径; --label before|after（日志文件前缀）
Output: <outdir>/<label>-<序号>-<命令名>.log 若干 + <label>-index.log 命令索引
是否确定性: 半（命令输出取决于环境态；记录机制本身确定性——同命令同环境同输出）
复用提示: 换 worktree 只改 --wt/--outdir/--label；命令清单改动须同步 reconciliation-record.md 口径
"""
import argparse
import subprocess
import time
from datetime import datetime
from pathlib import Path


def run_and_log(cmd, cwd, outdir, label, name, index, index_lines):
    log_path = outdir / ("%s-%02d-%s.log" % (label, index, name))
    t0 = time.time()
    ts_start = datetime.now().isoformat(timespec="seconds")
    try:
        proc = subprocess.run(
            cmd, cwd=str(cwd), shell=True,
            capture_output=True, timeout=900,
        )
        exit_code = proc.returncode
        raw = proc.stdout + (b"\n--stderr--\n" if proc.stderr else b"") + proc.stderr
    except subprocess.TimeoutExpired as e:
        exit_code = "TIMEOUT"
        raw = (e.stdout or b"") + (e.output or b"")
        raw += b"\n[run_dynamic] timeout after 900s\n".encode()
        if e.stderr:
            raw += b"\n--stderr--\n" + e.stderr
    ts_end = datetime.now().isoformat(timespec="seconds")
    text = raw.decode("utf-8", errors="replace")
    n_lines = len(text.splitlines())

    body = []
    body.append("# command : %s" % cmd)
    body.append("# cwd     : %s" % cwd)
    body.append("# start   : %s" % ts_start)
    body.append("# end     : %s" % ts_end)
    body.append("# duration: %.1fs" % (time.time() - t0))
    body.append("# exit_code: %s" % exit_code)
    body.append("# output_lines: %d" % n_lines)
    body.append("# ===== FULL OUTPUT (verbatim below) =====")
    body.append(text)
    log_path.write_text("\n".join(body) + "\n", encoding="utf-8")
    index_lines.append("%02d %-14s exit=%-7s lines=%-6d log=%s" % (index, name, exit_code, n_lines, log_path.name))
    print("done:", name, "exit=", exit_code, "lines=", n_lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wt", required=True)
    ap.add_argument("--outdir", required=True)
    ap.add_argument("--label", required=True)
    args = ap.parse_args()
    wt = Path(args.wt).resolve()
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)

    index_lines = ["# run_dynamic index | label=%s | wt=%s" % (args.label, wt),
                   "# 巡检链：git 态 3 命令 + typecheck + vitest（零 agy）"]

    seq = [
        ("git-head", 'git rev-parse HEAD'),
        ("git-status", 'git status --porcelain=v1'),
        ("git-log", 'git log --oneline -5'),
        ("typecheck", 'npm run typecheck'),
        ("vitest", 'npm run test'),
    ]
    for i, (name, cmd) in enumerate(seq, 1):
        run_and_log(cmd, wt, outdir, args.label, name, i, index_lines)

    (outdir / ("%s-index.log" % args.label)).write_text("\n".join(index_lines) + "\n", encoding="utf-8")
    print("index written")


if __name__ == "__main__":
    main()
