# ─────────────────────────────────────────────────────────────────────────────
# Velorize — Local dev startup (Windows PowerShell)
# Starts backend and frontend dev servers.
#
# Usage:
#   .\start.ps1              Start everything
#   .\start.ps1 -Mode backend  Start backend only
#   .\start.ps1 -Mode frontend Start frontend only
#
# Prerequisites: Run .\setup.ps1 first. PostgreSQL must be running.
# ─────────────────────────────────────────────────────────────────────────────
param(
    [ValidateSet("all", "backend", "frontend")]
    [string]$Mode = "all"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir  = Join-Path $ProjectRoot "velorize-backend"
$FrontendDir = Join-Path $ProjectRoot "velorize-ui"

function Write-Log  { param($msg) Write-Host "[velorize] " -ForegroundColor Green -NoNewline; Write-Host $msg }
function Write-Warn { param($msg) Write-Host "[velorize] " -ForegroundColor Yellow -NoNewline; Write-Host $msg }
function Write-Err  { param($msg) Write-Host "[velorize] " -ForegroundColor Red -NoNewline; Write-Host $msg }

# ── Pre-flight checks ────────────────────────────────────────────────────
$backendEnv = Join-Path $BackendDir ".env"
if (-not (Test-Path $backendEnv)) {
    Write-Err "Backend .env not found. Run .\setup.ps1 first."
    exit 1
}

$venvPython  = Join-Path $BackendDir "venv\Scripts\python.exe"
$venvUvicorn = Join-Path $BackendDir "venv\Scripts\uvicorn.exe"
$venvAlembic = Join-Path $BackendDir "venv\Scripts\alembic.exe"

if (-not (Test-Path $venvPython)) {
    Write-Err "Virtual environment not found. Run .\setup.ps1 first."
    exit 1
}

# ── Check PostgreSQL is running ──────────────────────────────────────────
$pgPaths = @(
    "C:\Program Files\PostgreSQL\18\bin",
    "C:\Program Files\PostgreSQL\17\bin",
    "C:\Program Files\PostgreSQL\16\bin",
    "C:\Program Files\PostgreSQL\15\bin",
    "C:\Program Files\PostgreSQL\14\bin"
)
$pgIsReady = $null
foreach ($p in $pgPaths) {
    $candidate = Join-Path $p "pg_isready.exe"
    if (Test-Path $candidate) { $pgIsReady = $candidate; break }
}
if (-not $pgIsReady) {
    $pgIsReady = Get-Command "pg_isready" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
}

if ($pgIsReady) {
    & $pgIsReady -q 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "PostgreSQL is not running!"
        Write-Warn "Start it from Windows Services (services.msc) or run:"
        Write-Warn "  net start postgresql-x64-18"
        Write-Err "Cannot start without PostgreSQL."
        exit 1
    }
    Write-Log "PostgreSQL is running."
} else {
    Write-Warn "Cannot check PostgreSQL status (pg_isready not found). Proceeding anyway..."
}

# ── Run pending migrations ───────────────────────────────────────────────
if ($Mode -ne "frontend") {
    Write-Log "Checking for pending migrations..."
    Push-Location $BackendDir
    $env:PYTHONIOENCODING = "utf-8"
    try {
        & $venvAlembic upgrade head 2>$null
    } catch {
        Write-Warn "Migration check failed (may already be current)"
    }
    Pop-Location
}

# ── Start backend ────────────────────────────────────────────────────────
$backendJob = $null
if ($Mode -eq "all" -or $Mode -eq "backend") {
    Write-Log "Starting backend on http://localhost:8000 ..."
    $backendJob = Start-Job -ScriptBlock {
        param($uvicorn, $dir)
        Set-Location $dir
        $env:PYTHONIOENCODING = "utf-8"
        & $uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
    } -ArgumentList $venvUvicorn, $BackendDir

    # Wait for backend to be ready
    Write-Log "Waiting for backend..."
    for ($i = 0; $i -lt 20; $i++) {
        try {
            $response = Invoke-WebRequest -Uri "http://localhost:8000/health" -UseBasicParsing -TimeoutSec 2 -ErrorAction SilentlyContinue
            if ($response.StatusCode -eq 200) { break }
        } catch {}
        Start-Sleep -Seconds 1
    }
    Write-Log "Backend is ready."
}

# ── Start frontend ───────────────────────────────────────────────────────
$frontendJob = $null
if ($Mode -eq "all" -or $Mode -eq "frontend") {
    Write-Log "Starting frontend on http://localhost:3000 ..."
    $frontendJob = Start-Job -ScriptBlock {
        param($dir)
        Set-Location $dir
        & npm run dev
    } -ArgumentList $FrontendDir
}

# ── Banner ───────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "+======================================================+" -ForegroundColor Green
Write-Host "|          Velorize is running!                          |" -ForegroundColor Green
Write-Host "+======================================================+" -ForegroundColor Green
Write-Host "|  Frontend  ->  http://localhost:3000                   |" -ForegroundColor Green
Write-Host "|  Backend   ->  http://localhost:8000                   |" -ForegroundColor Green
Write-Host "|  API Docs  ->  http://localhost:8000/docs              |" -ForegroundColor Green
Write-Host "+------------------------------------------------------+" -ForegroundColor Green
Write-Host "|  Login: admin / admin123                               |" -ForegroundColor Green
Write-Host "|  Press Ctrl+C to stop                                  |" -ForegroundColor Green
Write-Host "+======================================================+" -ForegroundColor Green
Write-Host ""

# ── Stream output and wait ───────────────────────────────────────────────
try {
    while ($true) {
        if ($backendJob) {
            $output = Receive-Job $backendJob 2>&1
            if ($output) { $output | ForEach-Object { Write-Host "[backend] $_" -ForegroundColor Cyan } }
            if ($backendJob.State -eq "Failed") {
                Write-Err "Backend crashed. Check the error above."
                Receive-Job $backendJob 2>&1 | ForEach-Object { Write-Host $_ -ForegroundColor Red }
            }
        }
        if ($frontendJob) {
            $output = Receive-Job $frontendJob 2>&1
            if ($output) { $output | ForEach-Object { Write-Host "[frontend] $_" -ForegroundColor Magenta } }
            if ($frontendJob.State -eq "Failed") {
                Write-Err "Frontend crashed. Check the error above."
                Receive-Job $frontendJob 2>&1 | ForEach-Object { Write-Host $_ -ForegroundColor Red }
            }
        }
        Start-Sleep -Milliseconds 500
    }
} finally {
    Write-Log "Shutting down..."
    if ($backendJob)  { Stop-Job $backendJob  -ErrorAction SilentlyContinue; Remove-Job $backendJob  -Force -ErrorAction SilentlyContinue }
    if ($frontendJob) { Stop-Job $frontendJob -ErrorAction SilentlyContinue; Remove-Job $frontendJob -Force -ErrorAction SilentlyContinue }
    Write-Log "Stopped. PostgreSQL is still running (stop via services.msc)."
}
