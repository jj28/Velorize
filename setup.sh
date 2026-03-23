#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Velorize — Cross-platform setup script (macOS / Linux)
# Checks dependencies, installs packages, sets up DB, seeds data.
#
# Usage:
#   ./setup.sh              Full setup (install deps + DB + seed)
#   ./setup.sh --check      Only check dependencies, don't install
#   ./setup.sh --db-only    Only set up database (skip package installs)
#
# Prerequisites:
#   - Python 3.11+
#   - Node.js 18+ / npm
#   - PostgreSQL (any version 14-18)
#   - Redis (optional)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/velorize-backend"
FRONTEND_DIR="$PROJECT_ROOT/velorize-ui"

# ── Colors ──────────────────────────────────────────────────────────────────
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'
CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

log()     { echo -e "${GREEN}[setup]${NC} $*"; }
warn()    { echo -e "${YELLOW}[warn]${NC}  $*"; }
err()     { echo -e "${RED}[error]${NC} $*" >&2; }
section() { echo -e "\n${BOLD}${CYAN}── $* ──${NC}"; }
ok()      { echo -e "  ${GREEN}OK${NC}  $*"; }
skip()    { echo -e "  ${YELLOW}--${NC}  $* (already done)"; }
fail()    { echo -e "  ${RED}FAIL${NC}  $*"; }

MODE="${1:-full}"
ERRORS=0

# ─────────────────────────────────────────────────────────────────────────────
# Detect OS
# ─────────────────────────────────────────────────────────────────────────────
detect_os() {
  case "$(uname -s)" in
    Darwin*)  OS="macos" ;;
    Linux*)   OS="linux" ;;
    MINGW*|MSYS*|CYGWIN*) OS="windows-bash" ;;
    *)        OS="unknown" ;;
  esac
  log "Detected OS: $OS"
}

# ─────────────────────────────────────────────────────────────────────────────
# Check a command exists
# ─────────────────────────────────────────────────────────────────────────────
require() {
  local cmd="$1"
  local name="${2:-$1}"
  local install_hint="${3:-}"

  if command -v "$cmd" &>/dev/null; then
    local version
    case "$cmd" in
      python3|python) version="$($cmd --version 2>&1 | head -1)" ;;
      node)           version="node $($cmd --version)" ;;
      npm)            version="npm $($cmd --version)" ;;
      psql)           version="$($cmd --version 2>&1 | head -1)" ;;
      redis-cli)      version="redis $($cmd --version 2>&1 | awk '{print $2}')" ;;
      *)              version="found" ;;
    esac
    ok "$name ($version)"
    return 0
  else
    fail "$name not found"
    [ -n "$install_hint" ] && echo -e "       ${YELLOW}Install: $install_hint${NC}"
    ERRORS=$((ERRORS + 1))
    return 1
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# 1. Check all dependencies
# ─────────────────────────────────────────────────────────────────────────────
check_dependencies() {
  section "Checking dependencies"
  ERRORS=0

  # Python
  if command -v python3 &>/dev/null; then
    PYTHON_CMD="python3"
  elif command -v python &>/dev/null; then
    PYTHON_CMD="python"
  else
    PYTHON_CMD=""
  fi

  if [ -n "$PYTHON_CMD" ]; then
    local pyver
    pyver=$($PYTHON_CMD -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
    local pymajor pyminor
    pymajor=$($PYTHON_CMD -c "import sys; print(sys.version_info.major)")
    pyminor=$($PYTHON_CMD -c "import sys; print(sys.version_info.minor)")

    if [ "$pymajor" -ge 3 ] && [ "$pyminor" -ge 11 ]; then
      ok "Python $pyver"
    else
      fail "Python $pyver (need 3.11+)"
      ERRORS=$((ERRORS + 1))
    fi
  else
    fail "Python not found"
    echo -e "       ${YELLOW}Install: https://www.python.org/downloads/${NC}"
    ERRORS=$((ERRORS + 1))
  fi

  # Node.js
  require "node" "Node.js" "https://nodejs.org (v18+)"
  require "npm"  "npm"

  # PostgreSQL
  require "psql" "PostgreSQL" "https://www.postgresql.org/download/"

  # Redis (optional)
  if command -v redis-cli &>/dev/null; then
    ok "Redis ($(redis-cli --version 2>&1 | awk '{print $2}'))"
  else
    warn "Redis not found (optional — app works without it)"
  fi

  # pip
  if [ -n "$PYTHON_CMD" ]; then
    $PYTHON_CMD -m pip --version &>/dev/null && ok "pip" || {
      fail "pip not found"
      echo -e "       ${YELLOW}Install: $PYTHON_CMD -m ensurepip --upgrade${NC}"
      ERRORS=$((ERRORS + 1))
    }
  fi

  echo ""
  if [ "$ERRORS" -gt 0 ]; then
    err "$ERRORS missing dependencies. Install them and re-run ./setup.sh"
    return 1
  else
    log "All dependencies found!"
    return 0
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# 2. Create .env files from templates
# ─────────────────────────────────────────────────────────────────────────────
setup_env_files() {
  section "Setting up environment files"

  if [ ! -f "$BACKEND_DIR/.env" ]; then
    cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
    # Generate a random secret key
    local secret
    secret=$($PYTHON_CMD -c "import secrets; print(secrets.token_urlsafe(48))" 2>/dev/null || echo "dev-secret-key-change-in-production-min-32-chars-long-enough")
    if [[ "$OS" == "macos" ]]; then
      sed -i '' "s|change-this-to-a-random-string-at-least-32-chars|$secret|" "$BACKEND_DIR/.env"
    else
      sed -i "s|change-this-to-a-random-string-at-least-32-chars|$secret|" "$BACKEND_DIR/.env"
    fi
    ok "Backend .env created (with generated SECRET_KEY)"
  else
    skip "Backend .env exists"
  fi

  if [ ! -f "$FRONTEND_DIR/.env.local" ]; then
    cp "$FRONTEND_DIR/.env.example" "$FRONTEND_DIR/.env.local"
    ok "Frontend .env.local created"
  else
    skip "Frontend .env.local exists"
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# 3. Create Python virtual environment + install packages
# ─────────────────────────────────────────────────────────────────────────────
setup_backend() {
  section "Setting up backend (Python)"

  local VENV_DIR="$BACKEND_DIR/venv"

  if [ ! -d "$VENV_DIR" ]; then
    log "Creating virtual environment..."
    $PYTHON_CMD -m venv "$VENV_DIR"
    ok "Virtual environment created at venv/"
  else
    skip "Virtual environment exists"
  fi

  # Activate venv
  if [ -f "$VENV_DIR/bin/activate" ]; then
    source "$VENV_DIR/bin/activate"
  elif [ -f "$VENV_DIR/Scripts/activate" ]; then
    source "$VENV_DIR/Scripts/activate"
  fi

  log "Installing Python packages..."
  pip install --upgrade pip --quiet 2>/dev/null
  pip install -r "$BACKEND_DIR/requirements.txt" --quiet 2>/dev/null
  ok "Python packages installed"
}

# ─────────────────────────────────────────────────────────────────────────────
# 4. Install frontend packages
# ─────────────────────────────────────────────────────────────────────────────
setup_frontend() {
  section "Setting up frontend (Node.js)"

  if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    log "Installing npm packages..."
    cd "$FRONTEND_DIR"
    npm install --silent 2>/dev/null
    cd "$PROJECT_ROOT"
    ok "npm packages installed"
  else
    log "Checking for missing packages..."
    cd "$FRONTEND_DIR"
    npm install --silent 2>/dev/null
    cd "$PROJECT_ROOT"
    ok "npm packages up to date"
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# 5. Set up database
# ─────────────────────────────────────────────────────────────────────────────
setup_database() {
  section "Setting up database"

  # Read DATABASE_URL from .env to extract connection details
  local DB_USER="velorize"
  local DB_PASS="password"
  local DB_NAME="velorize_db"
  local DB_HOST="localhost"
  local DB_PORT="5432"

  if [ -f "$BACKEND_DIR/.env" ]; then
    local db_url
    db_url=$(grep -E "^DATABASE_URL=" "$BACKEND_DIR/.env" | cut -d= -f2- | tr -d '"' | tr -d "'")
    if [ -n "$db_url" ]; then
      # Parse: postgresql://user:pass@host:port/dbname
      DB_USER=$(echo "$db_url" | sed -n 's|.*://\([^:]*\):.*|\1|p')
      DB_PASS=$(echo "$db_url" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
      DB_HOST=$(echo "$db_url" | sed -n 's|.*@\([^:]*\):.*|\1|p')
      DB_PORT=$(echo "$db_url" | sed -n 's|.*:\([0-9]*\)/.*|\1|p')
      DB_NAME=$(echo "$db_url" | sed -n 's|.*/\(.*\)|\1|p')
    fi
  fi

  # Check PostgreSQL is running
  log "Checking PostgreSQL connection..."
  if ! pg_isready -h "$DB_HOST" -p "$DB_PORT" -q 2>/dev/null; then
    # Try to start it
    if [[ "$OS" == "macos" ]]; then
      log "Starting PostgreSQL via Homebrew..."
      brew services start postgresql@14 2>/dev/null || brew services start postgresql 2>/dev/null || true
    elif [[ "$OS" == "linux" ]]; then
      log "Starting PostgreSQL via systemd..."
      sudo systemctl start postgresql 2>/dev/null || true
    fi

    # Wait for it
    for i in $(seq 1 15); do
      if pg_isready -h "$DB_HOST" -p "$DB_PORT" -q 2>/dev/null; then break; fi
      sleep 1
    done

    if ! pg_isready -h "$DB_HOST" -p "$DB_PORT" -q 2>/dev/null; then
      err "PostgreSQL is not running on $DB_HOST:$DB_PORT"
      err "Please start PostgreSQL manually and re-run: ./setup.sh --db-only"
      return 1
    fi
  fi
  ok "PostgreSQL is running on $DB_HOST:$DB_PORT"

  # Determine the superuser for creating roles/DBs
  local PG_SUPER="postgres"
  # On macOS Homebrew, the superuser is often the current OS user
  if [[ "$OS" == "macos" ]]; then
    PG_SUPER="$(whoami)"
  fi

  # Create user if not exists
  local user_exists
  user_exists=$(psql -U "$PG_SUPER" -h "$DB_HOST" -p "$DB_PORT" -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" 2>/dev/null || echo "")
  if [ "$user_exists" != "1" ]; then
    log "Creating database user '$DB_USER'..."
    psql -U "$PG_SUPER" -h "$DB_HOST" -p "$DB_PORT" -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASS';" 2>/dev/null
    ok "User '$DB_USER' created"
  else
    skip "User '$DB_USER' exists"
  fi

  # Create database if not exists
  local db_exists
  db_exists=$(psql -U "$PG_SUPER" -h "$DB_HOST" -p "$DB_PORT" -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" 2>/dev/null || echo "")
  if [ "$db_exists" != "1" ]; then
    log "Creating database '$DB_NAME'..."
    psql -U "$PG_SUPER" -h "$DB_HOST" -p "$DB_PORT" -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;" 2>/dev/null
    ok "Database '$DB_NAME' created"
  else
    skip "Database '$DB_NAME' exists"
  fi

  # Grant privileges
  psql -U "$PG_SUPER" -h "$DB_HOST" -p "$DB_PORT" -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;" &>/dev/null || true

  # Activate venv if not already active
  if [ -f "$BACKEND_DIR/venv/bin/activate" ]; then
    source "$BACKEND_DIR/venv/bin/activate"
  elif [ -f "$BACKEND_DIR/venv/Scripts/activate" ]; then
    source "$BACKEND_DIR/venv/Scripts/activate"
  fi

  # Run migrations
  log "Running Alembic migrations..."
  cd "$BACKEND_DIR"
  PYTHONIOENCODING=utf-8 alembic upgrade head
  ok "Migrations applied"

  # Seed if empty
  local user_count
  user_count=$(PGPASSWORD="$DB_PASS" psql -U "$DB_USER" -h "$DB_HOST" -p "$DB_PORT" -d "$DB_NAME" -tAc "SELECT COUNT(*) FROM users;" 2>/dev/null || echo "0")
  user_count=$(echo "$user_count" | tr -d '[:space:]')

  if [ "$user_count" = "0" ] || [ -z "$user_count" ]; then
    log "Seeding admin user and sample data..."
    PYTHONIOENCODING=utf-8 $PYTHON_CMD create_admin_user.py
    PYTHONIOENCODING=utf-8 $PYTHON_CMD -m scripts.seed_v31_data
    ok "Database seeded"
  else
    skip "Database already has $user_count user(s)"
  fi

  cd "$PROJECT_ROOT"
}

# ─────────────────────────────────────────────────────────────────────────────
# 6. Verify everything
# ─────────────────────────────────────────────────────────────────────────────
verify() {
  section "Verification"
  local pass=true

  # Activate venv
  if [ -f "$BACKEND_DIR/venv/bin/activate" ]; then
    source "$BACKEND_DIR/venv/bin/activate"
  elif [ -f "$BACKEND_DIR/venv/Scripts/activate" ]; then
    source "$BACKEND_DIR/venv/Scripts/activate"
  fi

  # Python imports
  $PYTHON_CMD -c "import fastapi, sqlalchemy, alembic, uvicorn" 2>/dev/null \
    && ok "Python packages importable" \
    || { fail "Python package import failed"; pass=false; }

  # Alembic CLI
  command -v alembic &>/dev/null \
    && ok "alembic CLI available" \
    || { fail "alembic not in PATH"; pass=false; }

  # uvicorn CLI
  command -v uvicorn &>/dev/null \
    && ok "uvicorn CLI available" \
    || { fail "uvicorn not in PATH"; pass=false; }

  # Node modules
  [ -d "$FRONTEND_DIR/node_modules" ] \
    && ok "Frontend node_modules installed" \
    || { fail "node_modules missing — run: cd velorize-ui && npm install"; pass=false; }

  # Backend .env
  [ -f "$BACKEND_DIR/.env" ] \
    && ok "Backend .env exists" \
    || { fail "Backend .env missing — run: cp velorize-backend/.env.example velorize-backend/.env"; pass=false; }

  # Frontend .env.local
  [ -f "$FRONTEND_DIR/.env.local" ] \
    && ok "Frontend .env.local exists" \
    || { fail "Frontend .env.local missing"; pass=false; }

  # DB connection
  if [ -f "$BACKEND_DIR/.env" ]; then
    local db_url
    db_url=$(grep -E "^DATABASE_URL=" "$BACKEND_DIR/.env" | cut -d= -f2- | tr -d '"' | tr -d "'")
    local db_user db_pass db_host db_port db_name
    db_user=$(echo "$db_url" | sed -n 's|.*://\([^:]*\):.*|\1|p')
    db_pass=$(echo "$db_url" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
    db_host=$(echo "$db_url" | sed -n 's|.*@\([^:]*\):.*|\1|p')
    db_port=$(echo "$db_url" | sed -n 's|.*:\([0-9]*\)/.*|\1|p')
    db_name=$(echo "$db_url" | sed -n 's|.*/\(.*\)|\1|p')

    PGPASSWORD="$db_pass" psql -U "$db_user" -h "$db_host" -p "$db_port" -d "$db_name" -c "SELECT 1;" &>/dev/null \
      && ok "Database connection" \
      || { fail "Database connection failed"; pass=false; }
  fi

  echo ""
  if $pass; then
    echo -e "${GREEN}All checks passed!${NC}"
  else
    err "Some checks failed. Fix the issues above."
    return 1
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────────────────
echo -e "${BOLD}${CYAN}"
echo "  ╔═══════════════════════════════════════════╗"
echo "  ║         Velorize Setup Script             ║"
echo "  ║   S&OP Platform for Malaysian F&B SMEs    ║"
echo "  ╚═══════════════════════════════════════════╝"
echo -e "${NC}"

detect_os

case "$MODE" in
  --check)
    check_dependencies
    ;;
  --db-only)
    check_dependencies || exit 1
    setup_env_files
    setup_database
    verify
    ;;
  full|*)
    check_dependencies || exit 1
    setup_env_files
    setup_backend
    setup_frontend
    setup_database
    verify

    echo ""
    echo -e "${GREEN}╔══════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║          Setup complete! All checks passed.          ║${NC}"
    echo -e "${GREEN}╠══════════════════════════════════════════════════════╣${NC}"
    echo -e "${GREEN}║                                                      ║${NC}"
    echo -e "${GREEN}║  Start the app:  ./start.sh                          ║${NC}"
    echo -e "${GREEN}║                                                      ║${NC}"
    echo -e "${GREEN}║  Or manually:                                        ║${NC}"
    echo -e "${GREEN}║    Backend:  cd velorize-backend                     ║${NC}"
    echo -e "${GREEN}║             source venv/bin/activate                 ║${NC}"
    echo -e "${GREEN}║             uvicorn app.main:app --reload            ║${NC}"
    echo -e "${GREEN}║                                                      ║${NC}"
    echo -e "${GREEN}║    Frontend: cd velorize-ui                          ║${NC}"
    echo -e "${GREEN}║             npm run dev                              ║${NC}"
    echo -e "${GREEN}║                                                      ║${NC}"
    echo -e "${GREEN}║  Login: admin / admin123                             ║${NC}"
    echo -e "${GREEN}╚══════════════════════════════════════════════════════╝${NC}"
    ;;
esac
