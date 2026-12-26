# =====================================================================
# ch015 案 A 脚本草稿：agy 零额度命令族聚合巡检链（patrol_chain.ps1）
# 用途：把「每日人工逐条敲 version/usage/conversations/models/agents 并抄录读数」
#       的重复性任务，收敛为一条命令的巡检报告生成器（ch015 正文演示主案候选）。
# 输入：无必填参数（可选 -OutRoot 覆盖输出根，默认=脚本同目录 patrol-out\）
# Output：patrol-out\<yyyyMMdd-HHmmss>\ 下 7 个逐字件 + summary.txt
#         （七项 exit code + 行数 + usage 关键行逐字 + conversations 尾行对账）
# 是否确定性：确定（同机同版同输入→同输出；usage/conversations 数值随时间变化属
#         数据本身更新，不影响链路确定性）
# 复用提示：临时脚本（_work 区不入库，不晋升）。阶段 2 真跑与 ch015 正文演示可复用；
#         agy 版本升级后无需改动即可复跑；改巡检项只需改 $checks 表。
# 纪律：本稿为前置阶段 1 草稿——【禁执行】（连零额度命令也不跑，统一留阶段 2 一次跑全链）。
#       agy 全路径硬编码（C:\Users\Administrator\AppData\Local\agy\bin\agy.exe）。
#       巡检清单全部为零额度族（出处：ch12-pretest-checklist.md E0——25+ 笔
#       help/version/usage/conversations 调用后 usage 读数 68% 零位移实证）。
#       PowerShell 原生执行无 MSYS 斜杠改写问题（F97 口径：跨 shell 文件操作走
#       PowerShell 原生）；本件含中文注释，PS 5.1 若按 ANSI 误读乱码，先转 UTF-8 BOM。
# =====================================================================
param(
    [string]$OutRoot = (Join-Path $PSScriptRoot 'patrol-out')
)
$ErrorActionPreference = 'Continue'
$agy = 'C:\Users\Administrator\AppData\Local\agy\bin\agy.exe'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$outDir = Join-Path $OutRoot $stamp
New-Item -ItemType Directory -Force $outDir | Out-Null

# 巡检清单：全部零额度族（ch12 E0 实证/判定逐项见台账命令卡候选池 1-16）
# changelog 输出长度不定 → 落全件，摘要只计行数（不截断原件，保逐字件纪律）
$checks = [ordered]@{
    'version'       = @('--version')
    'usage-text'    = @('usage')
    'usage-json'    = @('usage', '--json')   # 词面判定件：ch12 仅判定未实证，跑后核实形态
    'conversations' = @('conversations', 'list', '--limit', '5', '--sort', 'size')
    'models'        = @('models')
    'agents'        = @('agents')
    'changelog'     = @('changelog')
}

$summary = New-Object System.Collections.Generic.List[string]
$summary.Add("agy patrol run @ $stamp")
$summary.Add("agy path: $agy")

foreach ($name in $checks.Keys) {
    $argv = $checks[$name]
    $txt = Join-Path $outDir "$name.txt"
    $err = Join-Path $outDir "$name.err.txt"
    & $agy @argv 1> $txt 2> $err
    $code = $LASTEXITCODE
    $lines = (Get-Content $txt | Measure-Object -Line).Lines
    $summary.Add("[$name] exit=$code lines=$lines args=$($argv -join ' ')")
}

# 关键读数抽提：usage 百分比/窗口行 + conversations 尾行（对账会话库条数与盘占）
$usageText = Get-Content (Join-Path $outDir 'usage-text.txt')
$summary.Add('usage-verbatim: ' + (($usageText | Where-Object { $_ -match 'Limit|Remaining|%' }) -join ' | '))
$convTail = Get-Content (Join-Path $outDir 'conversations.txt') | Select-Object -Last 1
$summary.Add('conversations-tail: ' + $convTail)

$summary | Set-Content -Encoding utf8 (Join-Path $outDir 'summary.txt')
Write-Host "patrol done -> $outDir\summary.txt"
