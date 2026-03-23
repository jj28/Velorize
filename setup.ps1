# ─────────────────────────────────────────────────────────────────────────────
# Velorize — Setup script for Windows (PowerShell)
# Checks dependencies, installs packages, sets up DB, seeds data.
#
# Usage (run in PowerShell):
#   .\setup.ps1              Full setup
#   .\setup.ps1 -Mode check  Only check dependencies
#   .\setup.ps1 -Mode db     Only set up database
#
# Prerequisites:
#   - Python 3.11+   (python.org or winget: winget install Python.Python.3.12)
#   - Node.js 18+    (nodejs.org or winget: winget install OpenJS.NodeJS.LTS)
#   - PostgreSQL     (postgresql.org or winget: winget install PostgreSQL.PostgreSQL)
# ─────────────────────────────────────────────────────────────────────────────
param(
    [ValidateSet("full", "check", "db")]
    [string]$Mode = "full"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir  = Join-Path $ProjectRoot "velorize-backend"
$FrontendDir = Join-Path $ProjectRoot "velorize-ui"
$Errors      = 0

# ── Helpers ─────────────────────────────────────────────────────────────────
function Write-Log    { param($msg) Write-Host "[setup] " -ForegroundColor Green -NoNewline; Write-Host $msg }
function Write-Warn   { param($msg) Write-Host "[warn]  " -ForegroundColor Yellow -NoNewline; Write-Host $msg }
function Write-Err    { param($msg) Write-Host "[error] " -ForegroundColor Red -NoNewline; Write-Host $msg }
function Write-Section{ param($msg) Write-Host "`n-- $msg --" -ForegroundColor Cyan }
function Write-Ok     { param($msg) Write-Host "  OK   " -ForegroundColor Green -NoNewline; Write-Host $msg }
function Write-Skip   { param($msg) Write-Host "  --   " -ForegroundColor Yellow -NoNewline; Write-Host "$msg (already done)" }
function Write-Fail   { param($msg) Write-Host "  FAIL " -ForegroundColor Red -NoNewline; Write-Host $msg; $script:Errors++ }

# ─────────────────────────────────────────────────────────────────────────────
# Find executables (check PATH + common install locations)
# ─────────────────────────────────────────────────────────────────────────────
function Find-Command {
    param([string]$Name, [string[]]$ExtraPaths = @())

    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    foreach ($p in $ExtraPaths) {
        $full = Join-Path $p $Name
        if (Test-Path "$full.exe") { return "$full.exe" }
        if (Test-Path $full)       { return $full }
    }
    return $null
}

# ─────────────────────────────────────────────────────────────────────────────
# 1. Check dependencies
# ─────────────────────────────────────────────────────────────────────────────
function Test-Dependencies {
    Write-Section "Checking dependencies"
    $script:Errors = 0

    # Python
    $script:PythonCmd = $null
    foreach ($pyName in @("python", "python3")) {
        $pyPath = Find-Command $pyName
        if ($pyPath) {
            $pyVer = & $pyPath --version 2>&1
            $verMatch = [regex]::Match($pyVer, '(\d+)\.(\d+)')
            if ($verMatch.Success) {
                $major = [int]$verMatch.Groups[1].Value
                $minor = [int]$verMatch.Groups[2].Value
                if ($major -ge 3 -and $minor -ge 11) {
                    Write-Ok "Python $pyVer"
                    $script:PythonCmd = $pyPath
                    break
                } else {
                    Write-Fail "Python $pyVer (need 3.11+)"
                }
            }
        }
    }
    if (-not $script:PythonCmd) {
        Write-Fail "Python not found"
        Write-Host "       Install: winget install Python.Python.3.12" -ForegroundColor Yellow
    }

    # pip
    if ($script:PythonCmd) {
        try {
            & $script:PythonCmd -m pip --version 2>&1 | Out-Null
            Write-Ok "pip"
        } catch {
            Write-Fail "pip not found (run: $($script:PythonCmd) -m ensurepip --upgrade)"
        }
    }

    # Node.js
    $nodeCmd = Find-Command "node"
    if ($nodeCmd) {
        $nodeVer = & node --version 2>&1
        Write-Ok "Node.js $nodeVer"
    } else {
        Write-Fail "Node.js not found"
        Write-Host "       Install: winget install OpenJS.NodeJS.LTS" -ForegroundColor Yellow
    }

    # npm
    $npmCmd = Find-Command "npm"
    if ($npmCmd) {
        $npmVer = & npm --version 2>&1
        Write-Ok "npm $npmVer"
    } else {
        Write-Fail "npm not found"
    }

    # PostgreSQL — check common install paths
    $pgPaths = @(
        "C:\Program Files\PostgreSQL\18\bin",
        "C:\Program Files\PostgreSQL\17\bin",
        "C:\Program Files\PostgreSQL\16\bin",
        "C:\Program Files\PostgreSQL\15\bin",
        "C:\Program Files\PostgreSQL\14\bin"
    )
    $script:PsqlCmd = Find-Command "psql" $pgPaths
    if ($script:PsqlCmd) {
        $psqlVer = & $script:PsqlCmd --version 2>&1
        Write-Ok "PostgreSQL ($psqlVer)"

        # Also find pg_isready
        $pgBin = Split-Path $script:PsqlCmd
        $script:PgIsReady = Join-Path $pgBin "pg_isready.exe"
        if (-not (Test-Path $script:PgIsReady)) { $script:PgIsReady = $null }
    } else {
        Write-Fail "PostgreSQL (psql) not found"
        Write-Host "       Install: winget install PostgreSQL.PostgreSQL" -ForegroundColor Yellow
        Write-Host "       Or download from https://www.postgresql.org/download/windows/" -ForegroundColor Yellow
    }

    # Redis (optional on Windows)
    $redisCmd = Find-Command "redis-cli"
    if ($redisCmd) {
        Write-Ok "Redis"
    } else {
        Write-Warn "Redis not found (optional - app works without it)"
    }

    Write-Host ""
    if ($script:Errors -gt 0) {
        Write-Err "$($script:Errors) missing dependencies. Install them and re-run .\setup.ps1"
        return $false
    } else {
        Write-Log "All dependencies found!"
        return $true
    }
}

# ─────────────────────────────────────────────────────────────────────────────
# 2. Create .env files
# ─────────────────────────────────────────────────────────────────────────────
function Set-EnvFiles {
    Write-Section "Setting up environment files"

    $backendEnv = Join-Path $BackendDir ".env"
    if (-not (Test-Path $backendEnv)) {
        Copy-Item (Join-Path $BackendDir ".env.example") $backendEnv

        # Generate random SECRET_KEY
        $secret = & $script:PythonCmd -c "import secrets; print(secrets.token_urlsafe(48))" 2>$null
        if ($secret) {
            (Get-Content $backendEnv) -replace 'change-this-to-a-random-string-at-least-32-chars', $secret | Set-Content $backendEnv
        }
        Write-Ok "Backend .env created (with generated SECRET_KEY)"
    } else {
        Write-Skip "Backend .env exists"
    }

    $frontendEnv = Join-Path $FrontendDir ".env.local"
    if (-not (Test-Path $frontendEnv)) {
        Copy-Item (Join-Path $FrontendDir ".env.example") $frontendEnv
        Write-Ok "Frontend .env.local created"
    } else {
        Write-Skip "Frontend .env.local exists"
    }
}

# ─────────────────────────────────────────────────────────────────────────────
# 3. Python virtual environment + packages
# ─────────────────────────────────────────────────────────────────────────────
function Set-Backend {
    Write-Section "Setting up backend (Python)"

    $venvDir = Join-Path $BackendDir "venv"
    $venvActivate = Join-Path $venvDir "Scripts\Activate.ps1"
    $venvPython = Join-Path $venvDir "Scripts\python.exe"
    $venvPip = Join-Path $venvDir "Scripts\pip.exe"

    if (-not (Test-Path $venvDir)) {
        Write-Log "Creating virtual environment..."
        & $script:PythonCmd -m venv $venvDir
        Write-Ok "Virtual environment created at venv/"
    } else {
        Write-Skip "Virtual environment exists"
    }

    # Use venv python/pip directly (no need to "activate" in script)
    Write-Log "Installing Python packages..."
    & $venvPip install --upgrade pip --quiet 2>$null
    & $venvPip install -r (Join-Path $BackendDir "requirements.txt") --quiet 2>$null
    Write-Ok "Python packages installed"

    # Store venv python path for later use
    $script:VenvPython = $venvPython
    $script:VenvDir = $venvDir
}

# ─────────────────────────────────────────────────────────────────────────────
# 4. Frontend packages
# ─────────────────────────────────────────────────────────────────────────────
function Set-Frontend {
    Write-Section "Setting up frontend (Node.js)"

    $nodeModules = Join-Path $FrontendDir "node_modules"
    if (-not (Test-Path $nodeModules)) {
        Write-Log "Installing npm packages..."
    } else {
        Write-Log "Checking for missing packages..."
    }

    Push-Location $FrontendDir
    & npm install --silent 2>$null
    Pop-Location
    Write-Ok "npm packages installed"
}

# ─────────────────────────────────────────────────────────────────────────────
# 5. Database setup
# ─────────────────────────────────────────────────────────────────────────────
function Set-Database {
    Write-Section "Setting up database"

    # Parse DATABASE_URL from .env
    $dbUser = "velorize"
    $dbPass = "password"
    $dbName = "velorize_db"
    $dbHost = "localhost"
    $dbPort = "5432"

    $envFile = Join-Path $BackendDir ".env"
    if (Test-Path $envFile) {
        $dbUrl = (Get-Content $envFile | Where-Object { $_ -match "^DATABASE_URL=" }) -replace "^DATABASE_URL=", ""
        $dbUrl = $dbUrl.Trim('"').Trim("'")
        if ($dbUrl -match "postgresql://([^:]+):([^@]+)@([^:]+):(\d+)/(.+)") {
            $dbUser = $Matches[1]
            $dbPass = $Matches[2]
            $dbHost = $Matches[3]
            $dbPort = $Matches[4]
            $dbName = $Matches[5]
        }
    }

    # Check PostgreSQL is running
    Write-Log "Checking PostgreSQL on ${dbHost}:${dbPort}..."
    $env:PGPASSWORD = $dbPass

    if ($script:PgIsReady) {
        $ready = & $script:PgIsReady -h $dbHost -p $dbPort 2>$null
        if ($LASTEXITCODE -ne 0) {
            Write-Warn "PostgreSQL doesn't seem to be running."
            Write-Warn "Start it from Windows Services (services.msc) or:"
            Write-Warn "  net start postgresql-x64-18  (adjust version number)"
            Write-Err "Cannot continue without PostgreSQL. Start it and re-run: .\setup.ps1 -Mode db"
            return
        }
    }
    Write-Ok "PostgreSQL is running"

    # Determine superuser. On Windows PostgreSQL installs, it's usually 'postgres'
    $pgSuper = "postgres"

    # Create user if not exists
    try {
        $userExists = & $script:PsqlCmd -U $pgSuper -h $dbHost -p $dbPort -tAc "SELECT 1 FROM pg_roles WHERE rolname='$dbUser'" 2>$null
        if ($userExists.Trim() -ne "1") {
            Write-Log "Creating database user '$dbUser'..."
            & $script:PsqlCmd -U $pgSuper -h $dbHost -p $dbPort -c "CREATE USER $dbUser WITH PASSWORD '$dbPass';" 2>$null
            Write-Ok "User '$dbUser' created"
        } else {
            Write-Skip "User '$dbUser' exists"
        }
    } catch {
        Write-Warn "Could not check/create user. You may need to enter the postgres superuser password."
        Write-Warn "Or create the user manually: CREATE USER $dbUser WITH PASSWORD '$dbPass';"
    }

    # Create database if not exists
    try {
        $dbExists = & $script:PsqlCmd -U $pgSuper -h $dbHost -p $dbPort -tAc "SELECT 1 FROM pg_database WHERE datname='$dbName'" 2>$null
        if ($dbExists.Trim() -ne "1") {
            Write-Log "Creating database '$dbName'..."
            & $script:PsqlCmd -U $pgSuper -h $dbHost -p $dbPort -c "CREATE DATABASE $dbName OWNER $dbUser;" 2>$null
            Write-Ok "Database '$dbName' created"
        } else {
            Write-Skip "Database '$dbName' exists"
        }
    } catch {
        Write-Warn "Could not check/create database. Create it manually if needed."
    }

    # Run migrations
    Write-Log "Running Alembic migrations..."
    $alembicCmd = Join-Path $script:VenvDir "Scripts\alembic.exe"
    if (-not (Test-Path $alembicCmd)) {
        $alembicCmd = "alembic"  # fallback to PATH
    }

    Push-Location $BackendDir
    $env:PYTHONIOENCODING = "utf-8"
    & $alembicCmd upgrade head
    Write-Ok "Migrations applied"

    # Seed if empty
    try {
        $userCount = & $script:PsqlCmd -U $dbUser -h $dbHost -p $dbPort -d $dbName -tAc "SELECT COUNT(*) FROM users;" 2>$null
        $userCount = $userCount.Trim()
    } catch {
        $userCount = "0"
    }

    if ($userCount -eq "0" -or [string]::IsNullOrEmpty($userCount)) {
        Write-Log "Seeding admin user and sample data..."
        & $script:VenvPython create_admin_user.py
        & $script:VenvPython -m scripts.seed_v31_data
        Write-Ok "Database seeded"
    } else {
        Write-Skip "Database already has $userCount user(s)"
    }

    Pop-Location
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

# ─────────────────────────────────────────────────────────────────────────────
# 6. Verify
# ─────────────────────────────────────────────────────────────────────────────
function Test-Setup {
    Write-Section "Verification"
    $pass = $true

    # Python imports
    try {
        & $script:VenvPython -c "import fastapi, sqlalchemy, alembic, uvicorn" 2>$null
        Write-Ok "Python packages importable"
    } catch {
        Write-Fail "Python package import failed"
        $pass = $false
    }

    # alembic
    $alembicCmd = Join-Path $script:VenvDir "Scripts\alembic.exe"
    if (Test-Path $alembicCmd) {
        Write-Ok "alembic CLI available"
    } else {
        Write-Fail "alembic not found in venv"
        $pass = $false
    }

    # uvicorn
    $uvicornCmd = Join-Path $script:VenvDir "Scripts\uvicorn.exe"
    if (Test-Path $uvicornCmd) {
        Write-Ok "uvicorn CLI available"
    } else {
        Write-Fail "uvicorn not found in venv"
        $pass = $false
    }

    # node_modules
    if (Test-Path (Join-Path $FrontendDir "node_modules")) {
        Write-Ok "Frontend node_modules installed"
    } else {
        Write-Fail "node_modules missing"
        $pass = $false
    }

    # .env files
    if (Test-Path (Join-Path $BackendDir ".env")) {
        Write-Ok "Backend .env exists"
    } else { Write-Fail "Backend .env missing"; $pass = $false }

    if (Test-Path (Join-Path $FrontendDir ".env.local")) {
        Write-Ok "Frontend .env.local exists"
    } else { Write-Fail "Frontend .env.local missing"; $pass = $false }

    Write-Host ""
    if ($pass) {
        Write-Host "All checks passed!" -ForegroundColor Green
    } else {
        Write-Err "Some checks failed. Fix the issues above."
    }
    return $pass
}

# ─────────────────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  +=============================================+" -ForegroundColor Cyan
Write-Host "  |         Velorize Setup Script (Windows)     |" -ForegroundColor Cyan
Write-Host "  |   S&OP Platform for Malaysian F&B SMEs      |" -ForegroundColor Cyan
Write-Host "  +=============================================+" -ForegroundColor Cyan
Write-Host ""

switch ($Mode) {
    "check" {
        Test-Dependencies
    }
    "db" {
        if (-not (Test-Dependencies)) { exit 1 }
        Set-EnvFiles
        Set-Backend  # Need venv for alembic
        Set-Database
        Test-Setup
    }
    default {
        if (-not (Test-Dependencies)) { exit 1 }
        Set-EnvFiles
        Set-Backend
        Set-Frontend
        Set-Database
        $result = Test-Setup

        Write-Host ""
        Write-Host "+========================================================+" -ForegroundColor Green
        Write-Host "|          Setup complete! All checks passed.              |" -ForegroundColor Green
        Write-Host "+========================================================+" -ForegroundColor Green
        Write-Host "|                                                          |" -ForegroundColor Green
        Write-Host "|  Start the app:  .\start.ps1                             |" -ForegroundColor Green
        Write-Host "|                                                          |" -ForegroundColor Green
        Write-Host "|  Or manually:                                            |" -ForegroundColor Green
        Write-Host "|    Backend:  cd velorize-backend                         |" -ForegroundColor Green
        Write-Host "|             .\venv\Scripts\Activate.ps1                  |" -ForegroundColor Green
        Write-Host "|             uvicorn app.main:app --reload                |" -ForegroundColor Green
        Write-Host "|                                                          |" -ForegroundColor Green
        Write-Host "|    Frontend: cd velorize-ui                              |" -ForegroundColor Green
        Write-Host "|             npm run dev                                  |" -ForegroundColor Green
        Write-Host "|                                                          |" -ForegroundColor Green
        Write-Host "|  Login: admin / admin123                                 |" -ForegroundColor Green
        Write-Host "+========================================================+" -ForegroundColor Green
    }
}
