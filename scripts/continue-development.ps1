[CmdletBinding()]
param(
    [ValidateRange(1, 100)][int]$MaxSessions = 10,
    [ValidateRange(1, 10)][int]$MaxRetries = 2,
    [ValidateRange(1, 240)][int]$SessionMinutes = 30,
    [ValidateRange(0, 3600)][int]$SessionTimeoutSeconds = 0,
    [string]$CodexPath,
    [string]$Model,
    [switch]$Resume,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$lockPath = Join-Path $PSScriptRoot '.continue-development.lock'
$logDir = Join-Path $repo 'logs\continue-development'
$progressPath = Join-Path $repo 'docs\PROGRESS.md'
$instructionPath = Join-Path $repo 'AGENTS.md'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null

try {
    $lock = [System.IO.File]::Open($lockPath, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
} catch {
    throw "Another continuation runner holds $lockPath; stopping."
}

function Get-ProgressFingerprint {
    $progress = Get-Content -LiteralPath $progressPath -Raw
    $status = (& git -C $repo status --short 2>&1 | Out-String)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes($progress + "`n" + $status)
        return ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '').ToLowerInvariant()
    } finally { $sha.Dispose() }
}

function ConvertTo-WindowsArgument([string]$Value) {
    if ($Value -notmatch '[\s"]') { return $Value }
    return '"' + ($Value -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"'
}

try {
    if (-not (Test-Path -LiteralPath $instructionPath) -or -not (Test-Path -LiteralPath $progressPath)) { throw 'AGENTS.md and docs/PROGRESS.md are required.' }
    $branch = (& git -C $repo branch --show-current).Trim()
    if ($branch -ne 'feat/backend-foundation') { throw "Expected branch feat/backend-foundation; found '$branch'." }
    if ($CodexPath) { $codex = Get-Command $CodexPath -ErrorAction Stop }
    else { $codex = Get-Command codex -ErrorAction Stop }
    $lastFingerprint = Get-ProgressFingerprint
    $noProgress = 0
    $log = Join-Path $logDir (Get-Date -Format 'yyyyMMdd-HHmmss-fff')
    New-Item -ItemType Directory -Path $log -Force | Out-Null
    "Started $(Get-Date -Format o); branch=$branch; maxSessions=$MaxSessions; maxRetries=$MaxRetries" | Set-Content (Join-Path $log 'runner.log')

    for ($session = 1; $session -le $MaxSessions; $session++) {
        $progress = Get-Content -LiteralPath $progressPath -Raw
        if ($progress -match '(?im)^\s*(?:##\s*)?(?:all milestones complete|project complete|development complete)\s*$') {
            Add-Content (Join-Path $log 'runner.log') 'Completion marker found; stopping.'; break
        }
        $prompt = @"
Continue this repository's development using the current AGENTS.md and docs/PROGRESS.md as authoritative instructions. Read both before implementation. Resume the next pending milestone, preserve unrelated working-tree changes, and update docs/PROGRESS.md with verified work and blockers. Run relevant existing checks. Never push, open a PR, bypass permissions, reset/clean/recreate databases, or perform destructive operations. Stop and report if approval, secrets, external access, or an irreversible action is required. If no safe next step exists, stop and explain.
"@
        $attempt = 0; $succeeded = $false; $timedOut = $false
        while (-not $succeeded -and $attempt -le $MaxRetries) {
            $attempt++
            $out = Join-Path $log ("session-{0:D2}-attempt-{1}.log" -f $session, $attempt)
            $exitCodeFile = Join-Path $log ("session-{0:D2}-attempt-{1}.exit" -f $session, $attempt)
            if ($Resume) {
                if ($DryRun) { throw 'DryRun cannot resume an existing session because its prior permissions may differ.' }
                $args = @('exec', '--approve-for-me', '--config', 'approvals_reviewer="auto_review"', 'resume', '--last', '--json')
                $Resume = $false
            } elseif ($DryRun) { $args = @('exec', '--cd', $repo, '--sandbox', 'read-only', '--config', 'approvals_reviewer="auto_review"', '--json') }
            else { $args = @('exec', '--cd', $repo, '--approve-for-me', '--config', 'approvals_reviewer="auto_review"', '--json') }
            if ($Model) { $args += @('--model', $Model) }
            if ($DryRun) { $args += 'Read AGENTS.md and docs/PROGRESS.md. Report the next pending milestone and proposed files only. Do not modify files or run commands that change state.' }
            else { $args += $prompt }
            "Session $session attempt $attempt started $(Get-Date -Format o)" | Add-Content (Join-Path $log 'runner.log')
            $stderr = [IO.Path]::ChangeExtension($out, '.stderr.log')
            $quotedArgs = @($args | ForEach-Object { ConvertTo-WindowsArgument ([string]$_) })
            $launcher = $codex.Source
            if ([IO.Path]::GetExtension($launcher) -eq '.ps1') {
                $codexJs = Join-Path (Split-Path $launcher -Parent) 'node_modules\@openai\codex\bin\codex.js'
                if (-not (Test-Path -LiteralPath $codexJs)) { throw "Codex entry point not found: $codexJs" }
            }
            else { $codexJs = $launcher }
            $nodeRunner = Join-Path $PSScriptRoot 'invoke-codex-session.mjs'
            $quotedArgs = @((ConvertTo-WindowsArgument $nodeRunner), (ConvertTo-WindowsArgument $codexJs)) + $quotedArgs
            $launcher = (Get-Command node.exe -ErrorAction Stop).Source
            $env:CODEX_SESSION_EXIT_FILE = $exitCodeFile
            $process = Start-Process -FilePath $launcher -ArgumentList ($quotedArgs -join ' ') -WorkingDirectory $repo -PassThru -NoNewWindow -RedirectStandardOutput $out -RedirectStandardError $stderr
            $timeoutMilliseconds = if ($SessionTimeoutSeconds -gt 0) { $SessionTimeoutSeconds * 1000 } else { $SessionMinutes * 60000 }
            if (-not $process.WaitForExit($timeoutMilliseconds)) {
                Add-Content (Join-Path $log 'runner.log') "Session $session exceeded the configured timeout; terminating Codex process."
                & taskkill.exe /PID $process.Id /T /F 2>&1 | Out-Null
                $process.WaitForExit()
                Remove-Item -LiteralPath $exitCodeFile -Force -ErrorAction SilentlyContinue
                $timedOut = $true
                break
            }
            Remove-Item -LiteralPath 'Env:\CODEX_SESSION_EXIT_FILE' -ErrorAction SilentlyContinue
            $code = 1
            if (Test-Path -LiteralPath $exitCodeFile) {
                $reportedCode = 0
                if ([int]::TryParse((Get-Content -LiteralPath $exitCodeFile -Raw), [ref]$reportedCode)) { $code = $reportedCode }
                Remove-Item -LiteralPath $exitCodeFile -Force
            }
            if ($DryRun -and $code -ne 0 -and (Test-Path -LiteralPath $out)) {
                $turnCompleted = $false; $turnFailed = $false; $commandFailed = $false
                foreach ($line in (Get-Content -LiteralPath $out)) {
                    try { $event = $line | ConvertFrom-Json -ErrorAction Stop } catch { continue }
                    if ($event.type -eq 'turn.completed') { $turnCompleted = $true }
                    if ($event.type -eq 'turn.failed') { $turnFailed = $true }
                    if ($event.type -eq 'item.completed' -and $event.item.type -eq 'command_execution' -and $null -ne $event.item.exit_code -and $event.item.exit_code -ne 0) { $commandFailed = $true }
                }
                if ($turnCompleted -and -not $turnFailed -and -not $commandFailed) {
                    Add-Content (Join-Path $log 'runner.log') 'Codex reported a completed read-only dry run; normalizing its nonzero wrapper exit.'
                    $code = 0
                }
            }
            "Session $session attempt $attempt exit=$code" | Add-Content (Join-Path $log 'runner.log')
            if ($code -eq 0) { $succeeded = $true } elseif ($DryRun) { break } elseif ($attempt -le $MaxRetries) { Start-Sleep -Seconds ([Math]::Min(30, 2 * $attempt)) }
        }
        if ($timedOut) { Add-Content (Join-Path $log 'runner.log') 'Session timeout reached; stopping safely.'; break }
        if (-not $succeeded) { Add-Content (Join-Path $log 'runner.log') 'Retry limit reached; stopping.'; break }
        $current = Get-ProgressFingerprint
        if ($current -eq $lastFingerprint) { $noProgress++ } else { $noProgress = 0; $lastFingerprint = $current }
        if ($noProgress -ge 2) { Add-Content (Join-Path $log 'runner.log') 'Two sessions made no progress; stopping.'; break }
        if ($DryRun) { Add-Content (Join-Path $log 'runner.log') 'Dry run completed; stopping after read-only inspection.'; break }
    }
} finally {
    Remove-Item -LiteralPath 'Env:\CODEX_SESSION_EXIT_FILE' -ErrorAction SilentlyContinue
    if ($null -ne $lock) { $lock.Dispose() }
}

