[CmdletBinding()]
param([switch]$BrowserOnly, [ValidateSet('chromium','firefox','webkit')][string]$BrowserProject)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$project = 'expensesplitter-test-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)
$keyPath = Join-Path ([IO.Path]::GetTempPath()) ('expensesplitter-test-mysql-' + [Guid]::NewGuid().ToString('N') + '.pem')
$container = $null
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $rng.GetBytes($bytes); $rootPassword = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    $rng.GetBytes($bytes); $password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    $rng.GetBytes($bytes); $jwtSecret = -join ($bytes | ForEach-Object { $_.ToString('x2') })
} finally { $rng.Dispose() }

$env:TEST_DB_ROOT_PASSWORD = $rootPassword
$env:TEST_DB_PASSWORD = $password
$env:TEST_DB_NAME = 'expensesplitter_test_verification'
$env:TEST_DB_USER = 'expensesplitter_test'
$env:TEST_DB_HOST = '127.0.0.1'
$testMysqlPort = if ($env:EXPENSESPLITTER_TEST_DB_PORT -match '^\d{4,5}$') { $env:EXPENSESPLITTER_TEST_DB_PORT } else { '3310' }
$env:TEST_DB_HOST_PORT = $testMysqlPort
$env:TEST_DB_PORT = $testMysqlPort
$env:AUTH_INTEGRATION = '1'
$env:AUTH_RATE_LIMIT = '10'
$env:E2E_API_PORT = if ($env:EXPENSESPLITTER_E2E_API_PORT -match '^\d{4,5}$') { $env:EXPENSESPLITTER_E2E_API_PORT } else { '5001' }
$env:E2E_WEB_PORT = if ($env:EXPENSESPLITTER_E2E_WEB_PORT -match '^\d{4,5}$') { $env:EXPENSESPLITTER_E2E_WEB_PORT } else { '5174' }
$env:E2E_API_URL = "http://127.0.0.1:$($env:E2E_API_PORT)"
$env:DB_HOST = $env:TEST_DB_HOST
$env:DB_PORT = $env:TEST_DB_PORT
$env:DB_NAME = $env:TEST_DB_NAME
$env:DB_USER = $env:TEST_DB_USER
$env:DB_PASSWORD = $env:TEST_DB_PASSWORD
$env:NODE_ENV = 'test'
$env:JWT_SECRET = $jwtSecret
$compose = @('-p', $project, '-f', (Join-Path $repo 'docker-compose.test.yml'))
$started = $false

try {
    & docker compose @compose up --detach --wait --wait-timeout 120
    if ($LASTEXITCODE -ne 0) { throw 'The isolated MySQL test service failed to start.' }
    $started = $true
    $container = (& docker compose @compose ps -q mysql-test).Trim()
    if (-not $container) { throw 'Could not identify the isolated MySQL test container.' }
    & node (Join-Path $repo 'scripts/configure-test-mysql.mjs') $container
    if ($LASTEXITCODE -ne 0) { throw 'Could not configure the isolated test server for rollback trigger verification.' }
    & docker exec $container cat /var/lib/mysql/public_key.pem | Set-Content -LiteralPath $keyPath -Encoding ascii
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $keyPath)) { throw 'Could not obtain the disposable MySQL server public key.' }
    $env:DB_SERVER_PUBLIC_KEY = $keyPath
    & node (Join-Path $repo 'backend/src/config/migrate.js')
    if ($LASTEXITCODE -ne 0) { throw 'Migrations failed against the isolated test database.' }
    if (-not $BrowserOnly) {
        & npm run test:integration
        if ($LASTEXITCODE -ne 0) { throw 'Isolated database integration checks failed.' }
    }
    $env:AUTH_RATE_LIMIT = '60'
    if ($BrowserProject) { & npm run test:e2e -- --project=$BrowserProject }
    else { & npm run test:e2e }
    if ($LASTEXITCODE -ne 0) { throw 'Playwright browser verification failed against the isolated test database.' }
    Write-Output 'Isolated MySQL migration, integration, and browser verification passed.'
} finally {
    if ($started) {
        & docker compose @compose down
        if ($LASTEXITCODE -ne 0) { Write-Warning 'Could not stop the temporary isolated test service.' }
    }
    foreach ($name in @('TEST_DB_ROOT_PASSWORD','TEST_DB_PASSWORD','TEST_DB_NAME','TEST_DB_USER','TEST_DB_HOST','TEST_DB_HOST_PORT','TEST_DB_PORT','AUTH_INTEGRATION','DB_HOST','DB_PORT','DB_NAME','DB_USER','DB_PASSWORD','MYSQL_PWD','NODE_ENV','JWT_SECRET','DB_SERVER_PUBLIC_KEY','AUTH_RATE_LIMIT','E2E_API_PORT','E2E_WEB_PORT','E2E_API_URL')) {
        Remove-Item -LiteralPath "Env:\$name" -ErrorAction SilentlyContinue
    }
    if (Test-Path -LiteralPath $keyPath) { Remove-Item -LiteralPath $keyPath -Force }
    [Array]::Clear($bytes, 0, $bytes.Length)
    $password = $null
    $rootPassword = $null
    $jwtSecret = $null
}
