# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Run Commands

### Docker (full stack)
```bash
docker-compose up db redis -d
docker-compose up backend -d --build
docker-compose exec backend alembic upgrade head
docker-compose exec backend python create_admin_user.py
docker-compose exec backend python -m scripts.seed_v31_data
docker-compose up ui -d --build
```

### Frontend (velorize-ui/)
```bash
cd velorize-ui
npm run dev        # Dev server on :3000
npm run build      # Production build (must pass with 0 errors)
npm run lint       # ESLint
```

### Backend (velorize-backend/)
```bash
cd velorize-backend
uvicorn app.main:app --reload                        # Dev server on :8000
alembic upgrade head                                  # Run migrations
alembic revision --autogenerate -m "description"      # New migration
pytest                                                # Run tests
```

### Test Logins
`admin`/`admin123`, `sop_leader`/`sop123`, `viewer`/`viewer123`

## Architecture

**Stack:** FastAPI + SQLAlchemy 2.0 + PostgreSQL + Redis | Next.js 14 App Router + MUI + AG Grid 35 + Recharts + TypeScript

### Backend (`velorize-backend/app/`)
- **models/** — 21 SQLAlchemy models (integer PKs, not UUIDs)
- **schemas/** — Pydantic v2 schemas (Base/Create/Update/Response pattern). `computed.py` holds planning output schemas.
- **services/** — 16 business logic services. `BaseService` provides `get_parameter_int/float` for scoped planning parameters with `_preload_parameters()` batch caching.
- **utils.py** — Shared utilities: `monday_of(date)`, `generate_batch_code(db, rm_id, date)`
- **api/v1/endpoints/** — 16 endpoint modules registered in `api/v1/api.py`
- **api/v1/endpoints/planning.py** — Aggregates all planning computations (P1-P8: coverage, PO recs, forecast, margins, safety stock, AOP, dashboard, expiry)

### Frontend (`velorize-ui/src/`)
- **app/** — 23 routes (Next.js App Router, all `'use client'`)
- **components/common/** — Shared components: `PageHeader`, `StatCard`, `FormDialog`, `ConfirmDialog`, `StatusChip`, `LoadingSkeleton`
- **lib/api/apiClient.ts** — Axios client with JWT interceptor + automatic token refresh. All API modules exported here.
- **components/common/ErrorBoundary.tsx** — React error boundary wrapping the app in `layout.tsx`
- **types/planning.ts** — TypeScript interfaces for all planning/computed types

### Data Flow (Planning)
```
Forecast (statistical + working edits)
  → BOMExplosionService.explode() → RM gross/net requirements per week
  → CoverageService → days-of-supply per RM (FIFO day-stepping)
  → OrderRecommendationService → PO suggestions
  → SafetyStockService → SS = Z * sigma_daily * sqrt(lead_time)
```

### Key Services
| Service | Purpose |
|---------|---------|
| `bom_explosion_service.py` | Forecast x BOM → RM requirements. Merges `forecast_working` (edits) with `forecast` (statistical) by `(fg_id, week_start_date)` key. |
| `coverage_service.py` | FIFO day-stepping coverage. `compute_all()` for flat view, `compute_weekly()` for multi-week projection. |
| `inventory_consumption_service.py` | BOM-based FIFO deduction when sales are recorded. `check_availability()` + `consume_inventory()`. |
| `forecast_service.py` | SARIMA-based demand forecasting. |
| `safety_stock_service.py` | `SS = Z * sigma_daily * sqrt(lead_time_days)` with perishable cap. |

## Critical Rules

### Python/Backend
- **yield_factor:** `gross = qty_per_unit / yield_factor` (0.85 = 15% waste). Division, NOT multiplication.
- **Decimal sums:** Always use `sum(iterable, Decimal("0"))`. `sum([])` returns `int(0)`, not `Decimal("0")`, which crashes on `.quantize()`.
- **Forecast merge:** When layering editable data (`forecast_working`) over computed data (`forecast`), MERGE by `(fg_id, week_start_date)` key. Never replace the entire set.
- **Multi-week projections:** Must use per-week requirements from BOM explosion. Never repeat week 0's value for all weeks.
- **FIFO ordering:** `expiry_date ASC NULLS LAST` within `stock_category = 'Unrestricted'`.
- **shelf_life** is in months (`default_shelf_life_months`), not days.
- **GIT (Goods In Transit):** `SUM(ordered_qty - received_qty)` from PO lines with status `ordered`/`partial`.
- **Batch code:** auto-generated as `{RM_SHORT}-{YYYYMMDD}-{SEQ}`.
- **sale_date** is the actual day; **week_start_date** is the auto-computed Monday of that week.

### TypeScript/Frontend
- **Python Decimal = JSON string.** Always wrap with `Number()` before `.toFixed()`, `.toLocaleString()`, or numeric comparisons.
- **AG Grid v35:** Every file using `<AgGridReact>` MUST call `ModuleRegistry.registerModules([AllCommunityModule])` at module scope. Without it, the grid renders empty.
- **AG Grid callbacks:** `getRowStyle`, `getRowClass` — type `data` as `T | undefined` (header/footer rows have no data).
- **Independent API lookups:** Use `Promise.allSettled`, never `Promise.all`. One failing endpoint must not break others.
- **Storage locations** are denormalized as name strings on `inventory_batches.storage_location` for historical stability.

### Sales History Special Flows
- **Upsert:** POST returns 409 with `type: "duplicate"` if `(fg_id, sale_date)` already exists.
- **Insufficient stock:** POST returns 409 with `type: "insufficient_stock"` + shortage details. Requires admin/sop_leader approval.
- **Consumption approval** endpoints: `POST /{id}/approve-consumption`, `POST /{id}/reject-consumption`.

## Migrations
Seven migration files in `alembic/versions/` (chain: `1a9733c78095` → `392ac3c5e398` → `0001` → `0002` → `0003` → `0004` → `0005`):
- `1a9733c78095_initial_migration.py` — Original schema (legacy, kept for chain integrity)
- `392ac3c5e398_add_reorder_level_to_product.py` — Legacy addition (kept for chain integrity)
- `0001_v31_schema_rebuild.py` — Full V3.1 schema (14 core tables)
- `0002_add_forecast_working.py` — Forecast editing table
- `0003_schema_improvements.py` — Refinements
- `0004_storage_locations_and_consumption.py` — Storage locations, inventory transactions, consumption approvals + seeds 5 default locations
- `0005_add_performance_indexes.py` — Composite indexes for FIFO batches, sales history, and PO line items

## Changelog
**After every session that modifies code, create a new changelog file** in `docs/changelog/` named `YYYY-MM-DD_HHMMSS.md`. Group changes by backend/frontend/docs. Include file paths and what was done. Check existing changelogs before starting work to understand recent changes.

## Bug Tracker
**Read `docs/testing/bugs.md` FIRST before investigating any bug.** If the symptom matches a documented entry, apply the fix directly without re-investigating. Add new entries at the top of `docs/testing/bugs.md` after fixing any runtime error.

## Multi-Agent Workflow
This project uses Claude Code with sub-agents. When delegating:
- Use the Agent tool for independent parallel tasks (e.g., frontend + backend changes simultaneously)
- Each agent should read CLAUDE.md first for context — do NOT re-read entire files to understand the project
- Check `docs/changelog/` for recent changes before starting work
- Check `docs/testing/bugs.md` before debugging any issue
- After completing work, the main agent must create a changelog entry

## Commit Style
```
<type>(<scope>): <subject>
```
Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`
