[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('expensesplitter-runner-mock-' + [Guid]::NewGuid().ToString('N'))
$entry = Join-Path $fixture 'node_modules\@openai\codex\bin\codex.js'
$mockCommand = Join-Path $fixture 'codex.ps1'
$state = Join-Path $fixture 'counter.txt'
New-Item -ItemType Directory -Path (Split-Path $entry -Parent) -Force | Out-Null
Set-Content -LiteralPath $mockCommand -Value '# mock command locator' -Encoding ascii
@'
import fs from 'node:fs';
const mode = process.env.ES_RUNNER_MOCK_MODE;
const counterPath = process.env.ES_RUNNER_MOCK_COUNTER;
const count = fs.existsSync(counterPath) ? Number(fs.readFileSync(counterPath, 'utf8')) + 1 : 1;
fs.writeFileSync(counterPath, String(count));
if (mode === 'retry' && count === 1) process.exit(7);
if (mode === 'timeout') setTimeout(() => process.exit(0), 60000);
else process.exit(0);
'@ | Set-Content -LiteralPath $entry -Encoding ascii
$env:ES_RUNNER_MOCK_COUNTER = $state

try {
    $env:ES_RUNNER_MOCK_MODE = 'retry'
    & (Join-Path $PSScriptRoot 'continue-development.ps1') -CodexPath $mockCommand -MaxSessions 1 -MaxRetries 1 -SessionMinutes 1
    if (-not $?) { throw 'Runner retry fixture failed.' }
    $retryLog = Get-ChildItem (Join-Path $repo 'logs\continue-development') -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    $retryText = Get-Content (Join-Path $retryLog.FullName 'runner.log') -Raw
    $mockCount = if (Test-Path -LiteralPath $state) { Get-Content -LiteralPath $state -Raw } else { 'missing' }
    if ($retryText -notmatch 'attempt 1 exit=7' -or $retryText -notmatch 'attempt 2 exit=0' -or $mockCount -ne '2') { throw "Runner did not retry the deterministic first failure (mock calls=$mockCount)." }

    Remove-Item -LiteralPath $state -Force -ErrorAction SilentlyContinue
    $env:ES_RUNNER_MOCK_MODE = 'timeout'
    & (Join-Path $PSScriptRoot 'continue-development.ps1') -CodexPath $mockCommand -MaxSessions 2 -SessionTimeoutSeconds 1
    $timeoutLog = Get-ChildItem (Join-Path $repo 'logs\continue-development') -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    $timeoutText = Get-Content (Join-Path $timeoutLog.FullName 'runner.log') -Raw
    if ($timeoutText -notmatch 'timeout reached; stopping safely') { throw 'Runner did not stop safely after the deterministic timeout.' }

    Remove-Item -LiteralPath $state -Force -ErrorAction SilentlyContinue
    $env:ES_RUNNER_MOCK_MODE = 'no-progress'
    & (Join-Path $PSScriptRoot 'continue-development.ps1') -CodexPath $mockCommand -MaxSessions 5 -MaxRetries 1 -SessionMinutes 1
    $progressLog = Get-ChildItem (Join-Path $repo 'logs\continue-development') -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    $progressText = Get-Content (Join-Path $progressLog.FullName 'runner.log') -Raw
    if ($progressText -notmatch 'Two sessions made no progress; stopping\.' -or $progressText -notmatch 'Session 2 attempt 1 exit=0') { throw 'Runner did not detect two sessions without progress.' }
    Write-Output 'Runner retry, timeout termination, and no-progress stop verified using deterministic local mock processes.'
} finally {
    Remove-Item -LiteralPath 'Env:\ES_RUNNER_MOCK_MODE' -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath 'Env:\ES_RUNNER_MOCK_COUNTER' -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $fixture) { Remove-Item -LiteralPath $fixture -Recurse -Force }
}
