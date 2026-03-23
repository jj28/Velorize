---
name: Velorize Project Overview
description: S&OP platform for Malaysian F&B SMEs — architecture decisions, refactor history, current state
type: project
---

## What is Velorize
Full-stack S&OP demand planning platform for Malaysian F&B SMEs.
Manages forecasting, inventory (FIFO with expiry), BOM explosion, coverage analysis, purchase order recommendations, AOP margins, and safety stock.

## Stack
- **Backend:** FastAPI + SQLAlchemy 2.0 (sync) + PostgreSQL + Pydantic v2 + Alembic
- **Frontend:** Next.js 14 App Router + MUI v5 + AG Grid 35 + Recharts + TypeScript + Zustand
- **Auth:** JWT (HS256) via OAuth2PasswordBearer, bcrypt password hashing

## Planning Data Flow (P1-P8)
All planning logic flows through services in this order:
```
P1: ForecastService (SARIMA) + ForecastWorkingService (editable layer)
P2: BOMExplosionService — forecast x BOM -> RM requirements per week
P3: NetRequirementsService — gross - available - in_transit
P4: CoverageService — FIFO day-stepping coverage analysis
P5: OrderRecommendationService — PO suggestions with MOQ rounding
P6: ExpiryRiskService — batch expiry detection
P7: VolatilityService — CV, StdDev at FG + RM level
P8: AOPMarginService — product margins + AOP variance
```

## Key Architecture Decisions
- Integer PKs (not UUIDs) on all models
- `BaseService` provides parameter caching via `_preload_parameters()` — loads ALL planning parameters in 1 query
- Shared utilities in `app/utils.py`: `monday_of(date)`, `generate_batch_code(db, rm_id, date)`
- Frontend uses single API client (`lib/api/apiClient.ts`) with Axios + JWT interceptor + token refresh
- ErrorBoundary wraps the app in `layout.tsx`
- AG Grid v35 requires `ModuleRegistry.registerModules([AllCommunityModule])` at module scope in every file using it

## Refactor History

### 2026-03-23 — Major Performance & Cleanup Refactor
- Fixed N+1 queries in coverage_service (was re-running full BOM explosion per RM), bom_explosion_service, aop_margin_service
- Added parameter caching to BaseService
- Extracted shared utilities to `app/utils.py` (was duplicated in 6 files)
- Removed 9 unused Python packages (numpy, pandas, scipy, statsmodels, scikit-learn, redis, celery, boto3, aiofiles)
- Removed dead auth endpoints (verify_email, forgot_password, reset_password) and dead security functions
- Deleted duplicate frontend modules: `apiExtensions.ts`, `models.ts`, `AddCustomerDialog.tsx`
- Added ErrorBoundary, token refresh interceptor, RmCoverageCard component
- Added composite DB indexes (migration 0005)
- Created `.env.example` files, changelog system, updated all documentation

## Database
- 7 migrations in chain: `1a9733c78095` -> `392ac3c5e398` -> `0001` -> `0002` -> `0003` -> `0004` -> `0005`
- 21 SQLAlchemy models across 5 domains (Master Data, Transactional, Planning Config, Inventory Ops, System)
- Legacy migrations (first 2) kept for chain integrity — do NOT delete them

## Dev Environment Setup
1. PostgreSQL running locally or via Docker
2. Copy `velorize-backend/.env.example` to `.env`, edit `DATABASE_URL`
3. `alembic upgrade head` + `python create_admin_user.py` + `python -m scripts.seed_v31_data`
4. Copy `velorize-ui/.env.example` to `.env.local`
5. Backend: `uvicorn app.main:app --reload` on :8000
6. Frontend: `npm run dev` on :3000
7. Test logins: admin/admin123, sop_leader/sop123, viewer/viewer123
