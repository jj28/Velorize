#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Velorize — Local dev startup (macOS / Linux)
# Starts PostgreSQL, Redis, backend, and frontend.
#
# Usage:
#   ./start.sh              Start everything
#   ./start.sh --stop       Stop PostgreSQL and Redis services
#   ./start.sh --backend    Start backend only
#   ./start.sh --frontend   Start frontend only
#
# Prerequisites: Run ./setup.sh first
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/velorize-backend"
FRONTEND_DIR="$PROJECT_ROOT/velorize-ui"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'
CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${GREEN}[velorize]${NC} $*"; }
warn() { echo -e "${YELLOW}[velorize]${NC} $*"; }
err()  { echo -e "${RED}[velorize]${NC} $*" >&2; }

MODE="${1:-all}"

# ── Detect OS ──────────────────────────────────────────────────────────────
case "$(uname -s)" in
  Darwin*)  OS="macos" ;;
  Linux*)   OS="linux" ;;
  MINGW*|MSYS*|CYGWIN*) OS="windows-bash" ;;
  *)        OS="unknown" ;;
esac

# ── Find Python ────────────────────────────────────────────────────────────
VENV_ACTIVATE="$BACKEND_DIR/venv/bin/activate"
if [ -f "$BACKEND_DIR/venv/Scripts/activate" ]; then
  VENV_ACTIVATE="$BACKEND_DIR/venv/Scripts/activate"
fi

activate_venv() {
  if [ -f "$VENV_ACTIVATE" ]; then
    source "$VENV_ACTIVATE"
  else
    warn "No virtual environment found. Using system Python."
  fi
}

# ── Stop mode ──────────────────────────────────────────────────────────────
if [[ "$MODE" == "--stop" ]]; then
  log "Stopping services..."
  if [[ "$OS" == "macos" ]]; then
    brew services stop postgresql@14 2>/dev/null || brew services stop postgresql 2>/dev/null || true
    brew services stop redis 2>/dev/null || true
  elif [[ "$OS" == "linux" ]]; then
    sudo systemctl stop postgresql 2>/dev/null || true
    sudo systemctl stop redis 2>/dev/null || true
  fi
  log "Services stopped."
  exit 0
fi

# ── Pre-flight checks ─────────────────────────────────────────────────────
if [ ! -f "$BACKEND_DIR/.env" ]; then
  err "Backend .env not found. Run ./setup.sh first."
  exit 1
fi

# ── Start infrastructure ──────────────────────────────────────────────────
start_infra() {
  # PostgreSQL
  if ! pg_isready -q 2>/dev/null; then
    log "Starting PostgreSQL..."
    if [[ "$OS" == "macos" ]]; then
      brew services start postgresql@14 2>/dev/null || brew services start postgresql 2>/dev/null || true
    elif [[ "$OS" == "linux" ]]; then
      sudo systemctl start postgresql 2>/dev/null || true
    fi

    for i in $(seq 1 15); do
      if pg_isready -q 2>/dev/null; then break; fi
      sleep 1
    done

    if ! pg_isready -q 2>/dev/null; then
      err "PostgreSQL failed to start. Start it manually."
      exit 1
    fi
  fi
  log "PostgreSQL is running."

  # Redis
  if command -v redis-cli &>/dev/null; then
    if ! redis-cli ping &>/dev/null 2>&1; then
      log "Starting Redis..."
      if [[ "$OS" == "macos" ]]; then
        brew services start redis 2>/dev/null || true
      elif [[ "$OS" == "linux" ]]; then
        sudo systemctl start redis 2>/dev/null || true
      fi
      sleep 1
    fi
    if redis-cli ping &>/dev/null 2>&1; then
      log "Redis is running."
    else
      warn "Redis failed to start (optional — app works without it)."
    fi
  fi

  # Run any pending migrations
  activate_venv
  log "Checking for pending migrations..."
  cd "$BACKEND_DIR"
  alembic upgrade head 2>/dev/null || warn "Migration check failed (may already be current)"
  cd "$PROJECT_ROOT"
}

# ── Cleanup on exit ───────────────────────────────────────────────────────
BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  log "Shutting down..."
  [ -n "$BACKEND_PID" ]  && kill "$BACKEND_PID"  2>/dev/null || true
  [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
  wait 2>/dev/null || true
  log "Stopped. DB + Redis still running (use ./start.sh --stop to stop them)."
}
trap cleanup EXIT INT TERM

# ── Start backend ──────────────────────────────────────────────────────────
start_backend() {
  activate_venv
  log "Starting backend on http://localhost:8000 ..."
  cd "$BACKEND_DIR"
  PYTHONIOENCODING=utf-8 uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 &
  BACKEND_PID=$!
  cd "$PROJECT_ROOT"

  # Wait for health check
  for i in $(seq 1 20); do
    if curl -sf http://localhost:8000/health &>/dev/null; then break; fi
    sleep 1
  done
}

# ── Start frontend ─────────────────────────────────────────────────────────
start_frontend() {
  log "Starting frontend on http://localhost:3000 ..."
  cd "$FRONTEND_DIR"
  npm run dev &
  FRONTEND_PID=$!
  cd "$PROJECT_ROOT"
}

# ── Main ───────────────────────────────────────────────────────────────────
case "$MODE" in
  --backend)
    start_infra
    start_backend
    ;;
  --frontend)
    start_frontend
    ;;
  all|*)
    start_infra
    start_backend
    start_frontend
    ;;
esac

echo ""
echo -e "${GREEN}+======================================================+${NC}"
echo -e "${GREEN}|          Velorize is running!                          |${NC}"
echo -e "${GREEN}+======================================================+${NC}"
echo -e "${GREEN}|  Frontend  ->  http://localhost:3000                   |${NC}"
echo -e "${GREEN}|  Backend   ->  http://localhost:8000                   |${NC}"
echo -e "${GREEN}|  API Docs  ->  http://localhost:8000/docs              |${NC}"
echo -e "${GREEN}+------------------------------------------------------+${NC}"
echo -e "${GREEN}|  Login: admin / admin123                               |${NC}"
echo -e "${GREEN}|  Press Ctrl+C to stop                                  |${NC}"
echo -e "${GREEN}+======================================================+${NC}"
echo ""

wait
