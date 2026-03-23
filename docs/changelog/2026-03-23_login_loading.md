# 2026-03-23 — Login Loading Transition, Dashboard Skeleton & Coverage Page

## Frontend

### `velorize-ui/src/app/login/page.tsx`
- Added `LoginTransitionOverlay` component that shows after successful authentication
- Displays animated step-by-step progress: Authenticating → Verifying credentials → Loading workspace → Preparing dashboard
- Each step shows a checkmark when complete, spinner when active, with a progress bar
- Replaces the blank screen that appeared between login success and dashboard render

### `velorize-ui/src/app/dashboard/page.tsx`
- Replaced `if (!user) return null` (blank screen) with a full dashboard loading skeleton
- Skeleton includes: header, animated progress bar with "Loading dashboard data..." label, 6 stat card placeholders, 4 KPI card placeholders, and 2 chart placeholders
- Loading state persists until user is hydrated AND initial data (quick stats, KPIs, trends) begins resolving
- Added `Skeleton`, `LinearProgress`, `Fade` MUI imports

### `velorize-ui/src/app/coverage/page.tsx` (NEW)
- Created the missing `/coverage` route (flat coverage status view)
- Uses `planningApi.getCoverage()` to show current stock-on-hand coverage per raw material
- Features: stat cards (total/critical/low/ok), status filter chips, category dropdown, coverage health bar, AG Grid table with colored coverage days and status chips
- Supports CSV export, pagination, sorting, filtering
- Distinct from `/coverage-matrix` which shows multi-week W0-W2 trajectory projections

### `velorize-ui/src/app/dashboard/page.tsx`
- Fixed quick link path from `/coverage` to `/coverage-matrix` for the Coverage card
