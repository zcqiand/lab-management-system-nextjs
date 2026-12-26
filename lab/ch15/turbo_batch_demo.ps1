# =====================================================================
# ch015 案 B 脚本草稿：Turbo 侧内容批处理演示驱动（turbo_batch_demo.ps1）
# 用途：把「人工逐文件改动+写单测+登记 README」的批量内容加工任务，收敛为
#       一条 headless Turbo 命令 + 三看判收 + 额度/会话对账（ch015 案 B）。
#       真跑须编排层裁决后进行（全书批准 ch015 真跑 1-2 次，本稿按恰好 1 次封顶设计）。
# 输入：-RepoRoot（隔离副本根，须先 robocopy 全拷 + F98 验物三行通过）
#       -PromptFile（提示词件，跑前人工备好；建议落 ch15-lab\prompts\prompt-batch.txt）
# Output：run-out\<stamp>\ 下 stdout.txt / stderr.txt / meta.txt（exit+耗时+三看）
#         + usage-pre.txt / usage-post.txt / conversations-post.txt
# 是否确定性：非确定（LLM agent 行为有输出不确定性，落点由 agent 自选）——
#         本脚本只保证「跑法+采集+判收口径」确定
# 复用提示：临时脚本（_work 区不入库）。额度消费约 -7pp 级（ch011 判例：165s/-7pp/
#         会话+1）；默认侧被拦跑也 -1pp（ch012 E2）。真跑前三查：
#         ①编排层已裁决动用批准额度 ②副本 F98 验物三行过 ③提示词备好且任务无
#         仓外依赖（ch011 P1 教训：tests/setup.ts 兄弟仓相对导入致标准测试路径必红）。
# 纪律：本稿为前置阶段 1 草稿——【禁执行】。三看判收铁律内置：exit 不反映拦截
#       （ch012 E2 定性：exit 0 + stdout 空 + stderr 单行=被拦，额度照扣会话照建），
#       必须 exit+stdout+stderr 三看。
# =====================================================================
param(
    [Parameter(Mandatory=$true)][string]$RepoRoot,
    [Parameter(Mandatory=$true)][string]$PromptFile,
    [int]$TimeoutSec = 600
)
$ErrorActionPreference = 'Continue'
$agy = 'C:\Users\Administrator\AppData\Local\agy\bin\agy.exe'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$outDir = Join-Path $PSScriptRoot "run-out\$stamp"
New-Item -ItemType Directory -Force $outDir | Out-Null

if (-not (Test-Path (Join-Path $RepoRoot '.git'))) {
    Write-Host "ABORT: $RepoRoot 无 .git——须先全拷副本并过 F98 验物三行"; exit 2
}
if (-not (Test-Path $PromptFile)) {
    Write-Host "ABORT: 提示词件不存在 $PromptFile"; exit 2
}

# 1) 跑前额度读数（零额度族）
& $agy usage 1> (Join-Path $outDir 'usage-pre.txt') 2> $null

# 2) Turbo 真跑（恰好 1 次，无重试；PowerShell 原生无 MSYS 斜杠改写，免 MSYS2_ARG_CONV_EXCL）
$prompt = Get-Content $PromptFile -Raw -Encoding utf8
$sw = [System.Diagnostics.Stopwatch]::StartNew()
Push-Location $RepoRoot
& $agy -p $prompt --dangerously-skip-permissions --print-timeout "$($TimeoutSec)s" `
    1> (Join-Path $outDir 'stdout.txt') 2> (Join-Path $outDir 'stderr.txt')
$exit = $LASTEXITCODE
Pop-Location
$sw.Stop()

# 3) 三看判收采集（exit / stdout 字节 / stderr 字节；判定=人工+阶段 2 读数，脚本只采数）
$outBytes = (Get-Item (Join-Path $outDir 'stdout.txt')).Length
$errBytes = (Get-Item (Join-Path $outDir 'stderr.txt')).Length
$interceptSuspect = ($outBytes -eq 0 -and $errBytes -gt 0)   # ch012 E2 被拦形态
@("exit=$exit",
  "elapsed_s=$([math]::Round($sw.Elapsed.TotalSeconds,1))",
  "stdout_bytes=$outBytes",
  "stderr_bytes=$errBytes",
  "intercept_suspect=$interceptSuspect",
  "NOTE: exit 不反映拦截，三看后人工定读数") |
  Set-Content -Encoding utf8 (Join-Path $outDir 'meta.txt')

# 4) 跑后额度+会话对账（零额度族；单跑额度位移=pre/post 两件人工对读）
& $agy usage 1> (Join-Path $outDir 'usage-post.txt') 2> $null
& $agy conversations list --limit 3 1> (Join-Path $outDir 'conversations-post.txt') 2> $null

Write-Host "run done -> $outDir\meta.txt（先读 meta 三看，再对读 usage-pre/post 定 pp 位移）"
