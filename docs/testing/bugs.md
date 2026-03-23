# Velorize Bug Tracker

Running log of all bugs encountered and fixed. Add new entries at the top.

**IMPORTANT FOR CLAUDE:** Read this file FIRST before investigating or fixing any bug. If the symptom matches a prior entry, apply the documented fix directly without re-investigating.

---

## [2026-03-23] Missing RmCoverageCard Component — Build Failure

**Symptom:** `npm run build` fails with `Module not found: Can't resolve '@/components/coverage/RmCoverageCard'`.

**Root cause:** The coverage page imported `RmCoverageCard` but the component file was never created.

**Fix:** Created `velorize-ui/src/components/coverage/RmCoverageCard.tsx` — a card component displaying RM coverage status with metrics (SOH, daily usage, coverage days), trajectory indicator, and status footer.

---

## [2026-03-23] N+1 Query Performance — Coverage, BOM Explosion, AOP Margins

**Symptom:** Planning endpoints (`/api/v1/planning/coverage`, `/api/v1/planning/margins`) take 5-15 seconds to respond.

**Root cause:** Three critical services had N+1 query patterns:
1. `CoverageService.compute_all()` re-ran full BOM explosion per RM (N times)
2. `BOMExplosionService` did per-RM DB lookups for stock and in-transit quantities
3. `AOPMarginService` did per-BOM-line supplier cost lookups

**Fix — 4 files:**

- **`app/services/base.py`** — Added `_preload_parameters()` to batch-load all planning parameters in one query with dict cache
- **`app/services/bom_explosion_service.py`** — Added `_get_available_stock_batch()` and `_get_in_transit_batch()` using GROUP BY queries
- **`app/services/coverage_service.py`** — Rewrote `compute_all()` to do single BOM explosion + batch GIT/lead-time lookups
- **`app/services/aop_margin_service.py`** — Batch-fetch all BOM lines, RM details, and supplier costs upfront

**Result:** Planning endpoints respond in <300ms (was 5-15s).

---

## [2026-03-23] Duplicate API Layer — apiExtensions.ts

**Symptom:** Some dialog components (AddSupplierDialog, AddBOMDialog, etc.) used raw `fetch()` calls without auth headers, causing 401 errors.

**Root cause:** `src/utils/apiExtensions.ts` was a duplicate API layer using raw `fetch()` without JWT interceptor, conflicting with the canonical `src/lib/api/apiClient.ts` (Axios + JWT).

**Fix:** Deleted `apiExtensions.ts`, migrated all 8 dialog components to use `apiClient.ts` exports.

---

## [2026-02-11] Coverage Not Updating After Forecast Edit (2 bugs)

**Symptom:** After editing a product's forecast on the Forecast page, the Coverage dashboard still shows 0 requirement / 999 days for that product's raw materials, or stops showing requirements for other products.

**Root cause (2 layers):**

1. **`BOMExplosionService._get_latest_forecasts()`** used all-or-nothing — if ANY rows existed in `forecast_working`, it skipped ALL statistical forecasts for other FGs.

2. **`CoverageService.compute_weekly()`** called `_get_weekly_requirement(rm_id)` which used `explode(weeks=1)` (current week only), then applied that SINGLE requirement to all 3 projected weeks. If the current week's forecast was 0 but future weeks had 200, all weeks showed 0.

**Fix — 2 files:**

**`velorize-backend/app/services/bom_explosion_service.py`** — Merge working + statistical forecasts by key:
```python
working_keys = {(w.fg_id, w.week_start_date) for w in working}
merged = list(working)
for s in statistical:
    if (s.fg_id, s.week_start_date) not in working_keys:
        merged.append(s)
return merged
```

**`velorize-backend/app/services/coverage_service.py`** — `compute_weekly()` now does ONE `explode(weeks=N)` call and uses per-week requirements per RM via a lookup dict:
```python
all_reqs = bom_svc.explode(weeks=weeks)
req_lookup = defaultdict(Decimal)
for r in all_reqs:
    req_lookup[(r.rm_id, r.week_start_date)] += r.total_requirement
# Then per week:
weekly_req = req_lookup.get((rm.id, week_start), Decimal("0"))
```

**Rules:**
- When layering editable over computed data, MERGE by key — don't replace entirely.
- Multi-week projections must use per-week requirements, not repeat week 0.

---

## [2026-02-11] Coverage Dashboard Blank After Over-Consumption Approval

**Symptom:** After approving a sales entry with insufficient stock (over-consumption), the coverage dashboard goes completely blank — no KPI cards, no table, no data.

**Error:** `AttributeError: 'int' object has no attribute 'quantize'` at `coverage_service.py:197`

**Root cause:** When all inventory batches are consumed (`quantity_remaining = 0`), `_get_available_batches()` returns an empty list. `sum([])` returns `int(0)` (Python default), not `Decimal("0")`. Later, `running_stock.quantize(Decimal("0.001"))` crashes because `int` has no `.quantize()` method. This makes `/planning/coverage/weekly` return 500, and since the frontend uses `Promise.all` for both coverage endpoints, the entire page fails silently.

**Fix — 1 file:**

**`velorize-backend/app/services/coverage_service.py`** — Provide `Decimal("0")` as `sum()` start value:
```python
# Line 50 (compute_coverage):
total_available = sum((b.quantity_remaining for b in batches), Decimal("0"))

# Line 153 (compute_weekly):
total_stock = sum((b.quantity_remaining for b in batches), Decimal("0"))
```

**Rule:** Always use `sum(iterable, Decimal("0"))` when summing Decimal fields that may be empty. `sum([])` returns `int(0)`, not `Decimal("0")`.

---

## [2026-02-11] Coverage Tab — AG Grid Table Completely Disappeared

**Symptom:** Coverage page shows KPI cards and filter chips but the AG Grid table is completely invisible — no headers, no rows, nothing.

**Root cause:** AG Grid v35 (`^35.0.1`) requires explicit module registration via `ModuleRegistry.registerModules([AllCommunityModule])`. The `forecast/page.tsx` had this call but `coverage/page.tsx` did not. Without module registration, AG Grid renders an empty container.

**Fix — 1 file:**

**`velorize-ui/src/app/coverage/page.tsx`** — Add module registration (matching `forecast/page.tsx` pattern):
```typescript
import { AllCommunityModule, ModuleRegistry } from 'ag-grid-community';
ModuleRegistry.registerModules([AllCommunityModule]);
```

**Rule:** Every file that uses `<AgGridReact>` must call `ModuleRegistry.registerModules([AllCommunityModule])` at module scope. Check this first when AG Grid renders empty.

---

## [2026-02-11] Storage Location Dropdown Blank — Inventory + PO Pages

**Symptom:** Storage Location dropdown is empty in:
- Inventory → Receive Batch dialog
- Inventory → Move Stock dialog
- Purchase Orders → Receive Line Item dialog

Also: Inventory Raw Material dropdown is blank (secondary effect).

**Root cause (2 layers):**
1. `storageLocationsApi.list()` returns 500 because `storage_locations` table doesn't exist until migration `0004` is applied
2. In `inventory/page.tsx`, `loadLookups` used `Promise.all([rawMaterialsApi.list(), storageLocationsApi.list()])` — when storage locations 500s, the whole `Promise.all` rejects, silently leaving `rmList` also unset

**Fix — 3 files:**

**`velorize-ui/src/app/inventory/page.tsx`** — `Promise.all` → `Promise.allSettled` (raw materials loads independently even if storage locations fails):
```typescript
const [rmResult, locResult] = await Promise.allSettled([...]);
if (rmResult.status === 'fulfilled') setRmList(rmResult.value);
if (locResult.status === 'fulfilled') setStorageLocations(locResult.value);
```

**`velorize-ui/src/app/inventory/page.tsx`** + **`velorize-ui/src/app/purchase-orders/page.tsx`** — Hardcoded `DEFAULT_STORAGE_LOCATIONS` fallback so dropdown always has options even before migration is run:
```typescript
const DEFAULT_STORAGE_LOCATIONS = ['Dry Store', 'Cold Room', 'Freezer', 'Ambient Shelf', 'Staging Area'];

// In Select dropdown:
{(storageLocations.length > 0 ? storageLocations.map((l) => l.name) : DEFAULT_STORAGE_LOCATIONS)
  .map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
```

**Environment fix (also required for full functionality):** `docker-compose exec backend alembic upgrade head`

**Rule:** Never bundle independent lookup fetches in `Promise.all`. Use `Promise.allSettled`. Always provide a hardcoded fallback for dropdowns backed by new API endpoints that may not exist yet.

---

## [2026-02-10] Dashboard — Promotion Suggestions `margin_pct` TypeError

**Error:** `TypeError: (intermediate value).toFixed is not a function` at `dashboard/page.tsx:549`

**Root cause:** `PromotionSuggestion.margin_pct` is a Python `Decimal`, which serializes as a **string** in JSON. The `?? 0` null-coalescing fallback doesn't trigger because the value exists (it's a non-empty string). Strings don't have `.toFixed()`.

**Fix:** Wrapped with `Number()` in all three usages:
```tsx
// Before
(item.margin_pct ?? 0).toFixed(0)
(item.margin_pct ?? 0) >= 40

// After
Number(item.margin_pct ?? 0).toFixed(0)
Number(item.margin_pct ?? 0) >= 40
```

**File:** `velorize-ui/src/app/dashboard/page.tsx` (Promotion Suggestions table)

---

## [2026-02-10] Dashboard — KPI Cards `attainment.toFixed is not a function`

**Error:** `TypeError: attainment.toFixed is not a function` and `TypeError: undefined is not an object (evaluating 'd.actual.toLocaleString')`

**Root cause (2 issues):**
1. **Wrong field names** — Frontend `DashboardKPIItem` interface had `actual`, `variance`, `variance_pct` but backend returns `value`, `change_pct`, `direction`. Fields didn't exist so `.toLocaleString()` crashed.
2. **Decimal as string** — Backend `DashboardKPIItem` uses Python `Decimal` which serializes as strings. `.toFixed()` doesn't exist on strings.

**Fix — 2 files:**

`src/types/planning.ts` — Corrected interface to match backend:
```typescript
// Before (wrong)
export interface DashboardKPIItem {
  actual: number;    target: number;
  attainment_pct: number;  variance: number;  variance_pct: number;
}
// After (correct)
export interface DashboardKPIItem {
  label: string;  value: number;
  target?: number;  attainment_pct?: number;
  change_pct?: number;  direction?: string;
}
```

`src/app/dashboard/page.tsx` — Used `Number()` on all KPI values, split rendering for YTD/MTD (show target + attainment badge) vs MOM/YOY (show value + change % arrow):
```tsx
const val = Number(d.value) || 0;
const target = Number(d.target) || 0;
const attainment = Number(d.attainment_pct) || 0;
const changePct = Number(d.change_pct) || 0;
```

**Root lesson:** All Python `Decimal` fields serialize as strings in JSON. Always wrap with `Number()` before calling `.toFixed()`, `.toLocaleString()`, or comparison operators.

---

## [2026-02-10] AG Grid `getRowStyle` — `data` typed as non-nullable

**Error:** TypeScript build error:
```
Type '(params: { data: FlatRow; }) => ...' is not assignable to type
'(params: RowClassParams<FlatRow, any>) => RowStyle | undefined'.
Property 'data' incompatible: 'FlatRow | undefined' not assignable to 'FlatRow'
```

**Root cause:** AG Grid's internal `RowClassParams<T>` types `data` as `T | undefined` since header/footer rows have no data. Typing the callback parameter as `{ data: FlatRow }` (non-nullable) caused a mismatch.

**Fix:**
```tsx
// Before
const getRowStyle = (params: { data: FlatRow }) => { ... }

// After
const getRowStyle = useCallback((params: { data: FlatRow | undefined }) => { ... }, []);
```

**File:** `velorize-ui/src/app/coverage/page.tsx`

**Rule:** AG Grid `getRowStyle`, `getRowClass` and similar row callbacks — always type `data` as `T | undefined`.

---

## [Phase 8] PO Receive Endpoint — 4 Field Mismatches

**Error:** Runtime 422 Unprocessable Entity / AttributeError when calling receive endpoint.

**Root cause:** Field names in `purchase_orders.py` receive handler didn't match the Pydantic schema.

**Fix:**
```python
# Before → After
payload.lines       → payload.line_items
line_req.line_id    → line_req.po_line_id
line_req.received_qty → line_req.qty_received
line_item.quantity  → line_item.ordered_qty
```

**File:** `velorize-backend/app/api/v1/endpoints/purchase_orders.py`

---

## [Phase 8] Sales History Filter — `SalesHistory.date` AttributeError

**Error:** `AttributeError: type object 'SalesHistory' has no attribute 'date'` when filtering sales history.

**Root cause:** Filter code used `SalesHistory.date` but the model column is named `sale_date` (or `week_start_date` in original schema).

**Fix:**
```python
# Before
SalesHistory.date >= start_date
# After
SalesHistory.sale_date >= start_date
```

**File:** `velorize-backend/app/api/v1/endpoints/sales_history.py`

---

## [Phase 8] Seed Script — UniqueViolation on Re-run

**Error:** `psycopg2.errors.UniqueViolation: duplicate key value violates unique constraint "ix_finished_goods_fg_sku"` when running seed script a second time.

**Cause:** Seed script uses `INSERT` not `INSERT OR IGNORE / ON CONFLICT DO NOTHING`. Running it twice on a populated DB fails.

**Workaround:** Not a bug to fix — data already exists. Skip re-seeding if DB is populated. The seed script is designed for first-run only.

**Prevention:** When testing Docker from scratch: `docker-compose down -v` before `docker-compose up` to wipe volumes.
