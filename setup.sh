#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Velorize — one-time setup script
# Checks and installs all dependencies needed to run locally on macOS.
# Deletes itself on success.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/velorize-backend"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; BOLD='\033[1m'; NC='\033[0m'
log()     { echo -e "${GREEN}[setup]${NC} $*"; }
warn()    { echo -e "${YELLOW}[setup]${NC} $*"; }
err()     { echo -e "${RED}[setup]${NC} $*" >&2; }
section() { echo -e "\n${BOLD}── $* ──────────────────────────────────────────${NC}"; }
ok()      { echo -e "  ${GREEN}✓${NC} $*"; }
skip()    { echo -e "  ${YELLOW}↷${NC} $* (already installed)"; }

# ─────────────────────────────────────────────────────────────────────────────
section "Checking dependencies"

# ── 1. Homebrew ───────────────────────────────────────────────────────────────
if ! command -v brew &>/dev/null; then
  log "Installing Homebrew..."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

  # Add brew to PATH for Apple Silicon or Intel
  if [[ -f /opt/homebrew/bin/brew ]]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
    echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> "$HOME/.zprofile"
  elif [[ -f /usr/local/bin/brew ]]; then
    eval "$(/usr/local/bin/brew shellenv)"
  fi
  ok "Homebrew installed"
else
  skip "Homebrew"
fi

# Ensure brew is on PATH for the rest of this script
if [[ -f /opt/homebrew/bin/brew ]]; then
  eval "$(/opt/homebrew/bin/brew shellenv)"
fi

# ── 2. PostgreSQL ─────────────────────────────────────────────────────────────
if ! command -v psql &>/dev/null; then
  log "Installing PostgreSQL..."
  brew install postgresql@14
  brew link postgresql@14 --force
  ok "PostgreSQL installed"
else
  skip "PostgreSQL ($(psql --version | awk '{print $3}'))"
fi

# ── 3. Redis ──────────────────────────────────────────────────────────────────
if ! command -v redis-cli &>/dev/null; then
  log "Installing Redis..."
  brew install redis
  ok "Redis installed"
else
  skip "Redis ($(redis-cli --version | awk '{print $2}'))"
fi

# ── 4. Python ─────────────────────────────────────────────────────────────────
if ! command -v python3 &>/dev/null; then
  log "Installing Python..."
  brew install python@3.11
  ok "Python installed"
else
  skip "Python ($(python3 --version))"
fi

# ── 5. Python packages ────────────────────────────────────────────────────────
log "Installing Python dependencies..."
python3 -m pip install --upgrade pip --quiet
python3 -m pip install -r "$BACKEND_DIR/requirements.txt" --quiet
ok "Python packages installed"

# ── 6. Node.js / npm ──────────────────────────────────────────────────────────
if ! command -v npm &>/dev/null; then
  log "Installing Node.js..."
  brew install node
  ok "Node.js installed"
else
  skip "Node.js ($(node --version)), npm ($(npm --version))"
fi

# ── 7. Frontend npm packages ─────────────────────────────────────────────────
log "Installing frontend npm packages..."
cd "$PROJECT_ROOT/velorize-ui"
npm install --silent
ok "Frontend packages installed"

# ─────────────────────────────────────────────────────────────────────────────
section "Starting services"

# ── 8. Start PostgreSQL ───────────────────────────────────────────────────────
log "Starting PostgreSQL..."
brew services start postgresql@14 2>/dev/null || brew services start postgresql 2>/dev/null || true

log "Waiting for PostgreSQL..."
for i in $(seq 1 30); do
  if pg_isready -q 2>/dev/null; then break; fi
  if [ "$i" -eq 30 ]; then
    err "PostgreSQL did not start. Check: brew services list"
    exit 1
  fi
  sleep 1
done
ok "PostgreSQL is running"

# ── 9. Create DB user + database ─────────────────────────────────────────────
log "Setting up database..."
psql postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='velorize'" 2>/dev/null | grep -q 1 || \
  psql postgres -c "CREATE USER velorize WITH PASSWORD 'password';" &>/dev/null
psql postgres -tAc "SELECT 1 FROM pg_database WHERE datname='velorize_db'" 2>/dev/null | grep -q 1 || \
  psql postgres -c "CREATE DATABASE velorize_db OWNER velorize;" &>/dev/null
ok "Database 'velorize_db' ready"

# ── 10. Start Redis ───────────────────────────────────────────────────────────
log "Starting Redis..."
brew services start redis 2>/dev/null || true
sleep 1
if redis-cli ping &>/dev/null; then
  ok "Redis is running"
else
  err "Redis did not start. Check: brew services list"
  exit 1
fi

# ─────────────────────────────────────────────────────────────────────────────
section "Database setup"

# ── 11. Migrations ────────────────────────────────────────────────────────────
log "Running migrations..."
cd "$BACKEND_DIR"
alembic upgrade head
ok "Migrations applied"

# ── 12. Seed ──────────────────────────────────────────────────────────────────
USER_COUNT=$(psql -U velorize -d velorize_db -tAc "SELECT COUNT(*) FROM users;" 2>/dev/null || echo "0")
USER_COUNT=$(echo "$USER_COUNT" | tr -d '[:space:]')

if [ "$USER_COUNT" = "0" ]; then
  log "Seeding admin user and sample data..."
  python3 create_admin_user.py
  python3 -m scripts.seed_v31_data
  ok "Database seeded"
else
  skip "Seed (database already has data)"
fi

# ─────────────────────────────────────────────────────────────────────────────
section "Verification"

PASS=true

# Check psql connection
psql -U velorize -d velorize_db -c "SELECT 1;" &>/dev/null && ok "PostgreSQL connection" || { err "PostgreSQL connection failed"; PASS=false; }

# Check Redis
redis-cli ping | grep -q PONG && ok "Redis connection" || { err "Redis connection failed"; PASS=false; }

# Check Python imports
python3 -c "import fastapi, sqlalchemy, alembic, uvicorn" 2>/dev/null && ok "Python packages importable" || { err "Python package import failed"; PASS=false; }

# Check alembic
command -v alembic &>/dev/null && ok "alembic CLI available" || { err "alembic not found in PATH"; PASS=false; }

# Check uvicorn
command -v uvicorn &>/dev/null && ok "uvicorn CLI available" || { err "uvicorn not found in PATH"; PASS=false; }

if ! $PASS; then
  err "Some checks failed. Fix the issues above and re-run ./setup.sh"
  exit 1
fi

# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║        Setup complete! All checks passed.        ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  Run the app anytime with:  ./start.sh           ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════╝${NC}"
echo ""

# Self-delete
rm -- "$0"
log "setup.sh removed. You're all set."
