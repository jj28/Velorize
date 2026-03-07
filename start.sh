#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Velorize — fully local dev startup (no Docker)
# Requires: PostgreSQL + Redis installed via Homebrew
#
# Usage:
#   ./start.sh          → start everything
#   ./start.sh --stop   → stop PostgreSQL and Redis
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/velorize-backend"
FRONTEND_DIR="$PROJECT_ROOT/velorize-ui"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
log()  { echo -e "${GREEN}[velorize]${NC} $*"; }
warn() { echo -e "${YELLOW}[velorize]${NC} $*"; }
err()  { echo -e "${RED}[velorize]${NC} $*" >&2; }

# ── stop ─────────────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--stop" ]]; then
  log "Stopping PostgreSQL and Redis..."
  brew services stop postgresql@14 2>/dev/null || brew services stop postgresql 2>/dev/null || true
  brew services stop redis 2>/dev/null || true
  log "Done."
  exit 0
fi

# ── guards ────────────────────────────────────────────────────────────────────
if ! command -v brew &>/dev/null; then
  err "Homebrew not found. Install it from https://brew.sh"
  exit 1
fi

if ! command -v psql &>/dev/null; then
  err "PostgreSQL not found. Run: brew install postgresql@14"
  exit 1
fi

if ! command -v redis-cli &>/dev/null; then
  err "Redis not found. Run: brew install redis"
  exit 1
fi

if ! command -v uvicorn &>/dev/null; then
  err "uvicorn not found. Run: pip install -r velorize-backend/requirements.txt"
  exit 1
fi

if ! command -v npm &>/dev/null; then
  err "npm not found. Install Node.js from https://nodejs.org"
  exit 1
fi

# ── 1. start PostgreSQL ───────────────────────────────────────────────────────
log "Starting PostgreSQL..."
brew services start postgresql@14 2>/dev/null || brew services start postgresql 2>/dev/null || true

log "Waiting for PostgreSQL to be ready..."
for i in $(seq 1 20); do
  if pg_isready -q; then break; fi
  sleep 1
done

# create DB + user if they don't exist
psql postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='velorize'" | grep -q 1 || \
  psql postgres -c "CREATE USER velorize WITH PASSWORD 'password';"
psql postgres -tAc "SELECT 1 FROM pg_database WHERE datname='velorize_db'" | grep -q 1 || \
  psql postgres -c "CREATE DATABASE velorize_db OWNER velorize;"
log "PostgreSQL is ready."

# ── 2. start Redis ────────────────────────────────────────────────────────────
log "Starting Redis..."
brew services start redis 2>/dev/null || true
log "Redis is ready."

# ── 3. migrations ─────────────────────────────────────────────────────────────
log "Running migrations..."
cd "$BACKEND_DIR"
alembic upgrade head

# ── 4. seed if empty ──────────────────────────────────────────────────────────
USER_COUNT=$(psql -U velorize -d velorize_db -tAc "SELECT COUNT(*) FROM users;" 2>/dev/null || echo "0")
USER_COUNT=$(echo "$USER_COUNT" | tr -d '[:space:]')

if [ "$USER_COUNT" = "0" ]; then
  log "Seeding admin user and sample data..."
  python create_admin_user.py
  python -m scripts.seed_v31_data
else
  warn "Database already has data — skipping seed."
fi

# ── cleanup on exit ───────────────────────────────────────────────────────────
BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  log "Shutting down backend and frontend..."
  [ -n "$BACKEND_PID" ]  && kill "$BACKEND_PID"  2>/dev/null || true
  [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
  wait 2>/dev/null || true
  log "Stopped. PostgreSQL + Redis are still running (use ./start.sh --stop to stop them)."
}
trap cleanup EXIT INT TERM

# ── 5. backend ────────────────────────────────────────────────────────────────
log "Starting backend on http://localhost:8000 ..."
cd "$BACKEND_DIR"
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

for i in $(seq 1 20); do
  if curl -sf http://localhost:8000/health &>/dev/null; then break; fi
  sleep 1
done

# ── 6. frontend ───────────────────────────────────────────────────────────────
log "Starting frontend on http://localhost:3000 ..."
cd "$FRONTEND_DIR"
npm run dev &
FRONTEND_PID=$!

# ── ready ─────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║          Velorize is running!                    ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  Frontend  →  http://localhost:3000              ║${NC}"
echo -e "${GREEN}║  Backend   →  http://localhost:8000              ║${NC}"
echo -e "${GREEN}║  API Docs  →  http://localhost:8000/docs         ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  Login: admin / admin123                         ║${NC}"
echo -e "${GREEN}║  Press Ctrl+C to stop                            ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════╝${NC}"
echo ""

wait
