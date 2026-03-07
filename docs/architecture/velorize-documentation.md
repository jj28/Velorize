# Velorize v3.1 — Technical Documentation

> S&OP Demand Planning Platform for Malaysian F&B SMEs (Poke Bowl Use Case)

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Data Model (15 Tables)](#2-data-model-15-tables)
3. [Planning Services (P1-P8)](#3-planning-services-p1-p8)
4. [API Endpoints](#4-api-endpoints)
5. [Frontend Architecture](#5-frontend-architecture)
6. [Seed Data Reference](#6-seed-data-reference)
7. [Key Formulas & Business Rules](#7-key-formulas--business-rules)
8. [Configuration & Planning Parameters](#8-configuration--planning-parameters)
9. [Infrastructure & Deployment](#9-infrastructure--deployment)
10. [Changelog](#10-changelog)

---

## 1. Architecture Overview

### Stack

| Layer | Technology |
|-------|-----------|
| Backend | FastAPI + SQLAlchemy 2.0 (async-compatible, sync session) |
| Database | PostgreSQL 15 |
| Cache | Redis 7 |
| Frontend | Next.js 14 (App Router) + MUI v5 + AG Grid Community |
| Auth | JWT (HS256) via OAuth2PasswordBearer |
| Migrations | Alembic |
| Containerization | Docker Compose (5 services) |

### Project Structure

```
velorize-backend/
  app/
    api/v1/endpoints/    # 15 router files
    core/                # config, deps, security
    db/                  # session, base
    models/              # 15 SQLAlchemy models
    schemas/             # 16 Pydantic schema files
    services/            # 12 service files (P1-P8 + base + profile + dashboard + safety_stock)
  alembic/versions/      # 3 migrations
  scripts/               # seed_v31_data.py
  create_admin_user.py   # demo user creation

velorize-ui/
  src/
    app/                 # 19 page routes (Next.js App Router)
    components/
      common/            # PageHeader, StatusChip, FormDialog, ConfirmDialog, StatCard, LoadingSkeleton
      layout/            # AppLayout, Sidebar
      auth/              # AuthGuard
    lib/api/             # apiClient.ts (axios + interceptors)
    store/               # authStore.ts (Zustand)
    styles/              # theme.ts (MUI theme)
    types/               # planning.ts (TypeScript interfaces)
```

### Service Dependency Graph

```
ForecastService (P1)
  └─> ForecastWorkingService (editable layer)
        └─> BOMExplosionService (P2)
              ├─> NetRequirementsService (P3)
              │     ├─> CoverageService (P4)
              │     │     └─> ProfileService
              │     └─> OrderRecommendationService (P5)
              ├─> ExpiryRiskService (P6)
              │     └─> ProfileService
              └─> AOPMarginService (P8)
VolatilityService (P7) — independent, reads sales_history + BOM
ProfileService — demand profile resolution (used by P4, P6)
BaseService — parameter resolution (inherited by all)
```

---

## 2. Data Model (15 Tables)

All models inherit from `Base` (`app/models/base.py`) which provides: `id` (Integer PK), `created_at` (DateTime), `updated_at` (DateTime).

### 2.1 Master Data

#### `finished_goods`

| Column | Type | Notes |
|--------|------|-------|
| fg_name | String(100) | NOT NULL |
| fg_sku | String(30) | UNIQUE, NOT NULL. Pattern: `FG-XXX-REG` |
| category | String(50) | Signature / Vegetarian / Seasonal |
| size | String(20) | Default: "Regular" |
| selling_price | Numeric(8,2) | In RM (Malaysian Ringgit) |
| is_active | Boolean | Default: True |

#### `raw_materials`

| Column | Type | Notes |
|--------|------|-------|
| rm_name | String(100) | NOT NULL |
| rm_sku | String(30) | UNIQUE. Pattern: `RM-XXX-001` |
| category | String(50) | Protein / Base / Topping / Sauce / Garnish / Packaging |
| sub_category | String(50) | Optional (e.g., Fish, Plant, Poultry) |
| unit_of_measure | String(20) | kg / liters / pcs |
| is_perishable | Boolean | Default: True |
| default_shelf_life_months | Integer | NULL = non-perishable, 0 = ultra-short |
| storage_type | String(30) | Chilled / Frozen / Dry / Ambient |
| is_active | Boolean | Default: True |

#### `suppliers`

| Column | Type | Notes |
|--------|------|-------|
| supplier_name | String(100) | NOT NULL |
| supplier_code | String(30) | UNIQUE. Pattern: `SUP-XXX` |
| contact_person | String(100) | |
| phone | String(30) | |
| email | String(100) | |
| payment_terms | String(50) | e.g., "Net 30" |
| delivery_days | String(50) | e.g., "Mon, Wed, Fri" |
| is_active | Boolean | Default: True |
| notes | Text | |

#### `rm_suppliers` (many-to-many with pricing)

| Column | Type | Notes |
|--------|------|-------|
| rm_id | FK -> raw_materials | |
| supplier_id | FK -> suppliers | |
| unit_cost | Numeric(10,2) | Price per UOM |
| lead_time_days | Integer | Supplier delivery lead time |
| min_order_qty | Numeric(10,2) | Default: 1.0 |
| order_increment | Numeric(10,2) | Rounding increment (NULL = no rounding) |
| is_preferred | Boolean | Default: False. Only ONE preferred per RM |
| effective_from | Date | Pricing start date |
| effective_to | Date | NULL = current pricing |
| notes | Text | |

**UNIQUE constraint:** `(rm_id, supplier_id, effective_from)`

#### `bom` (Bill of Materials)

| Column | Type | Notes |
|--------|------|-------|
| fg_id | FK -> finished_goods | |
| rm_id | FK -> raw_materials | |
| quantity_per_unit | Numeric(10,4) | Net usable qty per 1 FG unit |
| yield_factor | Numeric(5,2) | Default: 1.00. **0.85 = 15% waste** |
| is_optional | Boolean | Default: False |
| effective_from | Date | Recipe start date |
| effective_to | Date | NULL = current recipe |
| notes | Text | |

**Critical formula:** `gross_requirement = forecasted_qty x quantity_per_unit / yield_factor`

### 2.2 Transactional Data

#### `sales_history`

| Column | Type | Notes |
|--------|------|-------|
| fg_id | FK -> finished_goods | |
| sale_date | Date | Actual sale date (any day). Indexed. |
| week_start_date | Date | Auto-computed Monday of `sale_date`. Used by planning services. |
| quantity_sold | Integer | |
| event_id | FK -> demand_events | NULL if no event overlap |

**UNIQUE:** `(fg_id, sale_date)`

> **Phase 8 change:** `sale_date` added (previously only `week_start_date`). `week_start_date` is now auto-computed on insert (`sale_date - timedelta(days=sale_date.weekday())`). Allows daily sales entry instead of weekly-only.

#### `inventory_batches`

| Column | Type | Notes |
|--------|------|-------|
| batch_code | String(30) | UNIQUE. Pattern: `B-XXX-YYYYMMDD-NNN` |
| rm_id | FK -> raw_materials | |
| supplier_id | FK -> suppliers | NULL allowed |
| po_line_id | FK -> po_line_items | NULL if manual receipt |
| quantity_received | Numeric(10,3) | |
| quantity_remaining | Numeric(10,3) | Decremented by consumption |
| received_date | Date | |
| expiry_date | Date | NULL if non-perishable |
| batch_cost | Numeric(10,2) | Per-unit cost at receipt |
| stock_category | String(20) | Unrestricted / Quality Check / Blocked |
| storage_location | String(50) | Main Fridge / Dry Store / Freezer A |
| disposed_qty | Numeric(10,3) | Default: 0 |
| disposed_date | Date | |
| disposal_reason | String(100) | Expired / Damaged / Quality Fail / Contamination |

**FIFO rule:** Available = `stock_category = 'Unrestricted' AND (expiry_date IS NULL OR expiry_date > today)`. Consume earliest expiry first.

#### `purchase_orders`

| Column | Type | Notes |
|--------|------|-------|
| po_number | String(30) | UNIQUE. Pattern: `PO-YYYY-NNN` |
| supplier_id | FK -> suppliers | |
| order_date | Date | |
| expected_delivery | Date | |
| actual_delivery | Date | NULL until delivered |
| status | String(20) | draft / submitted / confirmed / delivered / cancelled |
| total_cost | Numeric(12,2) | |
| notes | Text | |

#### `po_line_items`

| Column | Type | Notes |
|--------|------|-------|
| po_id | FK -> purchase_orders | |
| rm_id | FK -> raw_materials | |
| ordered_qty | Numeric(10,3) | |
| unit_cost | Numeric(10,2) | |
| received_qty | Numeric(10,3) | NULL until received |
| line_status | String(20) | ordered / received / partial / cancelled |
| shortage_qty | Numeric(10,3) | NULL if no shortage *(Phase 8)* |
| shortage_reason | String(200) | Supplier issue / Transport damage / etc. *(Phase 8)* |
| shortage_notes | Text | Finance notes for credit/write-off *(Phase 8)* |

### 2.3 Planning Configuration

#### `forecast` (audit trail — append-only)

| Column | Type | Notes |
|--------|------|-------|
| fg_id | FK -> finished_goods | |
| week_start_date | Date | Monday of forecast week |
| forecasted_qty | Integer | |
| confidence_level | String(10) | High / Medium / Low |
| forecast_method | String(30) | moving_average / trend_adjusted / manual_override |
| is_manual_override | Boolean | Default: False |
| created_by | String(50) | "system" or username |
| notes | Text | |

**Versioning:** Latest per `(fg_id, week_start_date)` determined by `MAX(created_at)`.

#### `forecast_working` (editable layer)

| Column | Type | Notes |
|--------|------|-------|
| fg_id | FK -> finished_goods | Indexed |
| week_start_date | Date | Indexed |
| forecasted_qty | Integer | Current editable value |
| statistical_qty | Integer | Original from P1, preserved after edit |
| source | String(20) | statistical / manual_edit / import |
| last_edited_by | String(50) | |
| last_edited_at | DateTime | |
| notes | Text | |

**UNIQUE:** `(fg_id, week_start_date)` — exactly ONE row per product per week.

**Dual-forecast model:** `forecast` table is append-only audit trail. `forecast_working` is the editable planning layer. BOM explosion reads from `forecast_working` first, falls back to `forecast`.

#### `demand_events`

| Column | Type | Notes |
|--------|------|-------|
| event_name | String(100) | |
| event_type | String(30) | holiday / promotion / seasonal / closure / external |
| start_date | Date | |
| end_date | Date | |
| adjustment_factor | Numeric(5,2) | 1.20 = +20%, 0.70 = -30%, 0.00 = closed |
| affected_fg_id | FK -> finished_goods | NULL = all products |
| demand_profile_id | FK -> demand_profiles | Override daily profile |
| is_recurring | Boolean | Default: False |
| notes | Text | |

#### `demand_profiles`

| Column | Type | Notes |
|--------|------|-------|
| profile_code | String(30) | UNIQUE. e.g., "PRF-GLOBAL" |
| profile_name | String(100) | |
| mon_pct - sun_pct | Numeric(5,2) each | 7 day columns, **must sum to 100.00** |
| description | Text | |
| is_active | Boolean | Default: True |

**Resolution order:** Event-linked profile > PRF-GLOBAL > uniform 1/7.

#### `planning_parameters`

| Column | Type | Notes |
|--------|------|-------|
| param_key | String(50) | Parameter name |
| param_value | String(200) | Stored as string, cast by service |
| scope_type | String(20) | global / category / material / product |
| scope_id | String(50) | NULL if global |
| description | Text | |

**UNIQUE:** `(param_key, scope_type, scope_id)`
**Resolution order:** material-specific -> category-specific -> global -> default

#### `aop_targets` (Annual Operating Plan)

| Column | Type | Notes |
|--------|------|-------|
| fg_id | FK -> finished_goods | NULL = category-level target |
| category | String(50) | Used when fg_id is NULL |
| period_type | String(10) | monthly / quarterly / annual |
| period_start | Date | |
| period_end | Date | |
| target_qty | Integer | |
| target_revenue | Numeric(12,2) | |
| target_cogs | Numeric(12,2) | NULL = system-calculated |
| target_margin_pct | Numeric(5,2) | NULL = derived |
| fiscal_year | Integer | |
| notes | Text | |

### 2.4 System

#### `users`

| Column | Type | Notes |
|--------|------|-------|
| email | String | UNIQUE |
| username | String | UNIQUE |
| first_name | String | |
| last_name | String | |
| hashed_password | String | bcrypt |
| role | Enum | admin / sop_leader / viewer |
| is_active | Boolean | |
| is_verified | Boolean | |

---

## 3. Planning Services (P1-P8)

All services inherit from `BaseService` (`app/services/base.py`) which provides:
- `self.db: Session` — SQLAlchemy session
- `get_parameter(key, scope_type, scope_id, default)` — planning parameter resolution
- `get_parameter_float(...)` / `get_parameter_int(...)` — typed helpers

### P1: Forecast Generation

**File:** `app/services/forecast_service.py`
**Class:** `ForecastService`

#### `generate_forecast(fg_id, horizon_weeks=None)`

**Algorithm: Simple Moving Average + Event Adjustment**

1. Get `forecast_lookback_weeks` param (default: 4)
2. Query `sales_history` for last N weeks
3. `base_weekly = SUM(quantity_sold) / count_of_weeks`
4. For each horizon week:
   - Check `demand_events` where `start_date <= week_end AND end_date >= week_start`
   - If event matches (affects this FG or all FGs): `adjusted_qty = base_weekly x adjustment_factor`
   - `forecasted_qty = MAX(1, ROUND(adjusted_qty))`
5. **Confidence level:**
   - **High:** 8+ total weeks of history AND no event adjustment
   - **Medium:** 4-7 weeks of history OR event-adjusted
   - **Low:** <4 weeks of history
6. Insert new `Forecast` rows (versioned via `created_at`)

#### `generate_all_forecasts(horizon_weeks=None)`
Iterates all active `FinishedGood` records and calls `generate_forecast` for each.

### P1b: Working Forecast (Editable Layer)

**File:** `app/services/forecast_working_service.py`
**Class:** `ForecastWorkingService`

#### `get_working_forecast(fg_id=None, weeks=12)`
Returns `forecast_working` rows from current Monday onward, ordered by `(fg_id, week_start_date)`.

#### `bulk_update(items, edited_by="user")`
**Upsert logic:**
- If row exists for `(fg_id, week_start_date)`: update `forecasted_qty`, set `source='manual_edit'`
- If new: insert with `statistical_qty = forecasted_qty`, `source='manual_edit'`
- Sets `last_edited_by` and `last_edited_at`

#### `generate_and_overwrite(fg_id=None, horizon_weeks=12, generated_by="system")`
1. Run `ForecastService.generate_forecast()` — writes to `forecast` table (audit trail)
2. Upsert results into `forecast_working` with `source='statistical'`
3. Resets `notes` to NULL on statistical overwrite

### P2: BOM Explosion

**File:** `app/services/bom_explosion_service.py`
**Class:** `BOMExplosionService`

#### `explode(fg_id=None, weeks=None)` -> `List[RMRequirementItem]`

**Algorithm:**

1. Get latest forecasts (prefers `forecast_working`, falls back to `forecast` table via `MAX(created_at)` per fg/week)
2. Get current BOM lines (`effective_to IS NULL AND is_optional = FALSE`)
3. For each forecast x BOM line:
   ```
   gross = forecasted_qty x quantity_per_unit / yield_factor
   ```
4. Aggregate per `(rm_id, week_start_date)` across all FGs
5. **Safety buffer** (scope resolution: material -> category -> global):
   ```
   safety = gross x (safety_buffer_pct / 100)
   total_requirement = gross + safety
   ```
6. **Net requirement:**
   ```
   available_stock = SUM(quantity_remaining) WHERE stock_category='Unrestricted' AND not expired
   in_transit = SUM(ordered_qty - COALESCE(received_qty, 0)) WHERE PO status IN ('submitted', 'confirmed')
   net_requirement = MAX(0, total_requirement - available_stock - in_transit)
   ```

### P3: Net Requirements

**File:** `app/services/net_requirements_service.py`
**Class:** `NetRequirementsService`

#### `compute(rm_id=None, weeks=None)` -> `List[RMRequirementItem]`

Delegates to `BOMExplosionService.explode()` with optional `rm_id` filter. The BOM explosion service already computes net requirements (available stock and in-transit deducted).

### P4: Coverage & Status (FIFO Day-Stepping)

**File:** `app/services/coverage_service.py`
**Class:** `CoverageService`

#### `compute_coverage(rm_id)` -> `CoverageStatusItem`

**Algorithm: FIFO Day-Stepping**

1. Get Unrestricted batches ordered by `expiry_date ASC NULLS LAST, received_date ASC`
2. Get weekly requirement from `BOMExplosionService.explode(weeks=1)`
3. Get daily demand profile from `ProfileService.resolve_profile(current_date)`
4. **Day-by-day simulation (max 365 days):**
   ```
   for each day:
     day_demand = weekly_requirement x profile[weekday]
     for each batch (FIFO order):
       if batch expired on this date: set remaining = 0, skip
       consume = MIN(batch_remaining, remaining_demand)
       batch_remaining -= consume
       remaining_demand -= consume
     if remaining_demand > 0: STOP (stockout)
     else: coverage_days += 1
   ```
5. **Status classification (configurable per category):**
   - **CRITICAL:** `coverage_days <= coverage_critical_days` (default: 1)
   - **LOW:** `coverage_days <= coverage_low_days` (default: 3)
   - **OK:** above low threshold

6. Also returns: `lead_time_days` (from preferred supplier), `earliest_expiry` (first batch with expiry)

### P5: Order Recommendations

**File:** `app/services/order_recommendation_service.py`
**Class:** `OrderRecommendationService`

#### `recommend(rm_id=None, weeks=None)` -> `List[OrderRecommendationItem]`

**Algorithm:**

1. Get net requirements from `BOMExplosionService.explode()` — filter to `net_requirement > 0`
2. For each RM with positive net requirement:
   - Find preferred `RMSupplier` (`is_preferred=True, effective_to IS NULL`)
   - **Round up to order increment:**
     ```
     units = CEIL(net_requirement / order_increment)
     final_order_qty = units x order_increment
     ```
   - **Enforce minimum order quantity:**
     ```
     if final_order_qty < min_order_qty: final_order_qty = min_order_qty
     ```
   - **Calculate order-by date:**
     ```
     order_by_date = week_start_date - lead_time_days - order_lead_buffer_days
     ```
   - **Urgency classification:**
     - **URGENT:** `order_by_date <= today`
     - **PLAN:** `order_by_date <= today + 3 days`
     - **FUTURE:** beyond 3 days
   - `line_total = final_order_qty x unit_cost`

### P6: Expiry Risk Detection

**File:** `app/services/expiry_risk_service.py`
**Class:** `ExpiryRiskService`

#### `detect_risks(horizon_days=None)` -> `List[ExpiryAlertItem]`

**Algorithm:**

1. Get `expiry_alert_horizon_days` param (default: 30)
2. Query `inventory_batches` where `expiry_date <= today + horizon_days AND quantity_remaining > 0`
3. Get daily demand per RM from `BOMExplosionService.explode(weeks=1)`, divide by 7
4. For each at-risk batch:
   ```
   days_until_expiry = MAX(0, expiry_date - today)
   projected_usage = daily_demand x days_until_expiry
   waste_risk_qty = MAX(0, quantity_remaining - projected_usage)
   ```
5. **Recommended action:**
   - `days_until <= 0`: "DISPOSE - expired"
   - `days_until <= 2 AND waste_risk > 0`: "USE IMMEDIATELY - expiring within 2 days"
   - `waste_risk > 0`: "PRIORITIZE USAGE - risk of waste"
   - `waste_risk = 0`: "ON TRACK - will consume before expiry"

### P7: Demand Volatility

**File:** `app/services/volatility_service.py`
**Class:** `VolatilityService`

#### `compute_fg_volatility(fg_id=None, lookback_weeks=None)` -> `List[DemandVolatilityFGItem]`

**Algorithm:**

1. Get `volatility_lookback_weeks` param (default: 12), `volatility_cv_threshold` (default: 0.25)
2. For each active FG, get sales history for last N weeks
3. **Statistics:**
   ```
   avg = MEAN(weekly_quantities)
   stddev = STDEV(weekly_quantities)
   CV = stddev / avg   (Coefficient of Variation)
   ```
4. **Trend detection** (first-half vs second-half average):
   - `second_half > first_half x 1.05` -> "Increasing"
   - `second_half < first_half x 0.95` -> "Decreasing"
   - Otherwise -> "Stable"
5. **Flag:** `CV > cv_threshold` -> "HIGH", else "NORMAL"

#### `compute_rm_volatility(lookback_weeks=None)` -> `List[DemandVolatilityRMItem]`

Aggregates FG volatility through BOM:
```
weekly_rm_usage[week] += sales[fg][week] x qty_per_unit / yield_factor
```
Then computes CV on the aggregated RM weekly usage.

If HIGH: `recommended_buffer = MAX(current_buffer, CV x 100)`

### P8: AOP Variance & Product Margin

**File:** `app/services/aop_margin_service.py`
**Class:** `AOPMarginService`

#### `compute_product_margin(fg_id=None)` -> `List[ProductMarginItem]`

**Algorithm:**

```
For each active FG:
  For each BOM line (effective_to IS NULL, is_optional = FALSE):
    line_cost = (quantity_per_unit / yield_factor) x preferred_supplier_unit_cost
    unit_cogs += line_cost
    Track top_cost_driver (highest line_cost)
    Check cost_change_flag (any supplier effective_from in last 30 days)

  unit_margin = selling_price - unit_cogs
  margin_pct = (unit_margin / selling_price) x 100
```

#### `compute_aop_variance(fg_id=None, fiscal_year=2026)` -> `List[AOPVarianceItem]`

**Algorithm:**

```
For each AOP target in fiscal_year:
  forecast_qty = SUM(latest forecast per week in period)
  actual_qty = SUM(sales_history in period)  [only if period_start <= today]

  qty_variance = forecast_qty - target_qty
  qty_variance_pct = qty_variance / target_qty x 100

  forecast_revenue = forecast_qty x selling_price
  revenue_variance_pct = (forecast_revenue - target_revenue) / target_revenue x 100
```

**Status classification:**
- **On Track:** `qty_variance_pct >= -5%`
- **At Risk:** `-15% <= qty_variance_pct < -5%`
- **Behind:** `qty_variance_pct < -15%`

**YTD tracking:** Sums all targets from fiscal year start to current period, computes `ytd_attainment_pct = ytd_actual / ytd_target x 100`

### Profile Service

**File:** `app/services/profile_service.py`
**Class:** `ProfileService`

#### `resolve_profile(target_date, fg_id=None)` -> `Dict[int, Decimal]`

Returns `{0: mon_fraction, 1: tue_fraction, ..., 6: sun_fraction}` where values are percentages / 100.

**Resolution order:**
1. Find `demand_events` overlapping `target_date` with a `demand_profile_id` set. If event affects this FG (or all FGs), use that profile.
2. Fall back to `PRF-GLOBAL` profile.
3. Fall back to uniform `1/7` for each day.

---

## 4. API Endpoints

**Base URL:** `/api/v1`

### Authentication

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/login` | OAuth2 form login (returns JWT) |
| POST | `/auth/login/json` | JSON body login |
| POST | `/auth/register` | Create new user |
| POST | `/auth/refresh` | Refresh JWT token |

### Master Data CRUD

Each entity follows the same pattern: `GET /` (list), `GET /{id}`, `POST /`, `PUT /{id}`, `DELETE /{id}`

| Prefix | Entity | Tag |
|--------|--------|-----|
| `/finished-goods` | FinishedGood | Finished Goods |
| `/raw-materials` | RawMaterial | Raw Materials |
| `/suppliers` | Supplier | Suppliers |
| `/rm-suppliers` | RMSupplier | RM-Supplier Links |
| `/bom` | BOM | Bill of Materials |

### Transactional Data

| Prefix | Entity | Extra Operations |
|--------|--------|-----------------|
| `/sales-history` | SalesHistory | Bulk create, `POST /upload-csv` *(Phase 8)* |
| `/inventory` | InventoryBatch | Receive, adjust, dispose, `POST /{id}/move` *(Phase 8)* |
| `/purchase-orders` | PurchaseOrder | + `POST /{id}/submit`, `POST /{id}/confirm`, `POST /{id}/receive`, `POST /{id}/close` *(Phase 8)*, `PUT /{id}/lines/{line_id}/shortage` *(Phase 8)* |

### Planning Configuration

| Prefix | Entity |
|--------|--------|
| `/demand-events` | DemandEvent |
| `/demand-profiles` | DemandProfile |
| `/planning-parameters` | PlanningParameter |
| `/aop-targets` | AOPTarget |

### Planning & Computation Endpoints

| Method | Path | Service | Description |
|--------|------|---------|-------------|
| POST | `/planning/forecast/generate` | P1 | Generate statistical forecasts |
| GET | `/planning/forecast/working` | P1b | Get editable forecast grid data |
| PUT | `/planning/forecast/working/bulk` | P1b | Save AG Grid cell edits |
| POST | `/planning/forecast/working/generate-overwrite` | P1b | Generate + overwrite working forecasts |
| GET | `/planning/bom-explosion` | P2 | Explode forecasts -> RM requirements |
| GET | `/planning/net-requirements` | P3 | Net requirements (after stock/in-transit) |
| GET | `/planning/coverage` | P4 | FIFO coverage days per RM |
| GET | `/planning/order-recommendations` | P5 | PO suggestions by supplier |
| GET | `/planning/expiry-risks` | P6 | Batches at risk of expiry |
| GET | `/planning/volatility/fg` | P7 | FG-level demand volatility |
| GET | `/planning/volatility/rm` | P7 | RM-level demand volatility |
| GET | `/planning/margins` | P8 | Product margin analysis |
| GET | `/planning/aop-variance` | P8 | AOP target vs forecast variance |
| GET | `/planning/coverage/weekly` | P4 | 3-week rolling coverage projection *(Phase 8)* |
| GET | `/planning/dashboard-kpis` | Dashboard | YTD/MTD/MOM/YOY KPIs vs AOP *(Phase 8)* |
| GET | `/planning/daily-sales-trend` | Dashboard | Daily sales vs AOP target chart *(Phase 8)* |
| GET | `/planning/yoy-comparison` | Dashboard | Year-over-year sales comparison *(Phase 8)* |
| GET | `/planning/pareto-skus` | Dashboard | Top sellers + promotion suggestions *(Phase 8)* |
| GET | `/planning/safety-stock` | Safety Stock | Calculated SS per RM *(Phase 8)* |
| PUT | `/planning/safety-stock/save` | Safety Stock | Save SS overrides to planning_parameters *(Phase 8)* |

### Users

| Method | Path | Description |
|--------|------|-------------|
| GET | `/users/` | List all users (admin only) |
| GET | `/users/me` | Get current user |
| PUT | `/users/me` | Update current user profile/password |
| GET | `/users/{id}` | Get user by ID |
| POST | `/users/` | Create user (admin only) |
| PUT | `/users/{id}` | Update user (admin only) |
| DELETE | `/users/{id}` | Delete user (admin only) |

---

## 5. Frontend Architecture

### Pages (19 Routes)

| Route | Page | Category |
|-------|------|----------|
| `/login` | Login page | Auth |
| `/dashboard` | KPIs + Recharts charts (AOP, YOY, pareto) + quick links | Main |
| `/forecast` | AG Grid editable forecast matrix | Planning |
| `/coverage` | AG Grid 3-week rolling coverage with GIT *(Phase 8)* | Planning |
| `/po-recommendations` | Supplier-grouped PO cards | Planning |
| `/margins` | Product margin analysis + COGS breakdown | Planning |
| `/aop` | AOP tracker with variance table | Planning |
| `/expiration` | Expiry risk alerts | Planning |
| `/safety-stock` | Statistical safety stock review + editable overrides *(Phase 8)* | Planning |
| `/finished-goods` | FG master data CRUD | Master Data |
| `/raw-materials` | RM master data CRUD | Master Data |
| `/suppliers` | Supplier master data CRUD | Master Data |
| `/bom` | BOM recipe management with Net Qty + Gross Qty + UOM *(Phase 8)* | Master Data |
| `/inventory` | Inventory batch management + stock move *(Phase 8)* | Operations |
| `/purchase-orders` | PO lifecycle with per-line receive + shortage *(Phase 8)* | Operations |
| `/sales-history` | Daily sales entry + CSV upload *(Phase 8)* | Operations |
| `/users` | User management (admin only) | System |
| `/settings` | Profile, password, notifications | System |

### Sidebar Navigation Structure

```
Dashboard
Planning (collapsible)
  ├── Forecast
  ├── Coverage
  ├── PO Recommendations
  ├── Margins
  ├── AOP Tracker
  ├── Expiry Risks
  └── Safety Stock *(Phase 8)*
Master Data (collapsible)
  ├── Finished Goods
  ├── Raw Materials
  ├── Suppliers
  └── Bill of Materials
Operations (collapsible)
  ├── Inventory
  ├── Purchase Orders
  └── Sales History
System (collapsible)
  ├── Users (admin only)
  └── Settings
```

### Reusable Components (`src/components/common/`)

| Component | Purpose |
|-----------|---------|
| `PageHeader` | Title + subtitle + breadcrumbs + action area |
| `StatusChip` | Status -> color mapping (CRITICAL=red, LOW=amber, OK=green) |
| `FormDialog` | MUI Dialog wrapper with consistent styling |
| `ConfirmDialog` | Replace window.confirm() with MUI dialog |
| `StatCard` / `StatCardSkeleton` | KPI cards with loading states |
| `LoadingSkeleton` | Table/card skeleton loaders |

### Key Frontend Patterns

**AG Grid Forecast Editor (`/forecast`):**
- Rows = active finished goods, Columns = 12 weekly buckets (editable)
- Data transform: flat `ForecastWorkingRecord[]` pivoted to grid rows
- Cell editing: `onCellValueChanged` stores dirty cells in a Map
- Visual: statistical cells = white, user-edited = light blue (#EFF6FF)
- Save: `PUT /planning/forecast/working/bulk`
- Generate: `POST /planning/forecast/working/generate-overwrite`
- Unsaved changes: `beforeunload` prompt

**Auth Flow:**
- Zustand store (`authStore.ts`) manages JWT token + user state
- `AuthGuard` component wraps protected routes
- API client (`apiClient.ts`) uses axios interceptors for token injection and 401 redirect

**Sidebar:**
- Collapsible mini-drawer (64px collapsed, 280px expanded)
- State persisted in localStorage
- Role-based visibility (Users page: admin only)

---

## 6. Seed Data Reference

**Script:** `scripts/seed_v31_data.py`
**Usage:** `python -m scripts.seed_v31_data` (from `velorize-backend/`)
**Prerequisite:** Run `create_admin_user.py` first for demo users.

### 6.1 Finished Goods (5 products)

| SKU | Name | Category | Price (RM) |
|-----|------|----------|-----------|
| FG-SAL-REG | Salmon Poke Bowl | Signature | 22.90 |
| FG-TUN-REG | Tuna Poke Bowl | Signature | 24.90 |
| FG-TOF-REG | Tofu Poke Bowl | Vegetarian | 18.90 |
| FG-CHK-REG | Chicken Teriyaki Bowl | Signature | 19.90 |
| FG-CNY-REG | CNY Special Bowl | Seasonal | 28.90 |

### 6.2 Raw Materials (8 ingredients)

| SKU | Name | Category | UOM | Storage | Shelf Life |
|-----|------|----------|-----|---------|-----------|
| RM-SAL-001 | Norwegian Salmon Fillet | Protein (Fish) | kg | Chilled | 1 month |
| RM-TUN-001 | Yellowfin Tuna Loin | Protein (Fish) | kg | Frozen | 1 month |
| RM-TOF-001 | Firm Tofu Block | Protein (Plant) | kg | Chilled | 2 months |
| RM-CHK-001 | Chicken Breast | Protein (Poultry) | kg | Frozen | 6 months |
| RM-RIC-001 | Japanese Sushi Rice | Base | kg | Dry | Non-perishable |
| RM-AVO-001 | Hass Avocado | Topping | pcs | Chilled | Ultra-short (0) |
| RM-SOY-001 | Soy Sauce (Kikkoman) | Sauce | liters | Ambient | Non-perishable |
| RM-SES-001 | Sesame Seeds | Garnish | kg | Dry | Non-perishable |

### 6.3 Suppliers (3)

| Code | Name | Payment | Delivery |
|------|------|---------|----------|
| SUP-OCN | Ocean Fresh Seafood Sdn Bhd | Net 30 | Mon, Wed, Fri |
| SUP-GRN | Green Valley Produce | Net 14 | Daily |
| SUP-ADG | Asia Dry Goods Trading | Net 45 | Tue, Thu |

### 6.4 RM-Supplier Links (8 links)

| RM | Supplier | Unit Cost (RM) | Lead Time | MOQ | Increment |
|----|----------|---------------|-----------|-----|-----------|
| Salmon | Ocean Fresh | 48.00/kg | 2 days | 5 kg | 1 kg |
| Tuna | Ocean Fresh | 62.00/kg | 3 days | 3 kg | 1 kg |
| Chicken | Ocean Fresh | 14.00/kg | 2 days | 5 kg | 2.5 kg |
| Tofu | Green Valley | 6.50/kg | 1 day | 5 kg | - |
| Avocado | Green Valley | 4.50/pc | 1 day | 20 pcs | 10 pcs |
| Rice | Asia Dry Goods | 8.50/kg | 5 days | 25 kg | 25 kg |
| Soy Sauce | Asia Dry Goods | 12.00/L | 5 days | 6 L | 6 L |
| Sesame Seeds | Asia Dry Goods | 22.00/kg | 5 days | 2 kg | - |

### 6.5 BOM Recipes (25 lines)

**Salmon Poke Bowl (FG-SAL-REG):**
| RM | Qty/Unit | Yield | Gross/Unit |
|----|----------|-------|-----------|
| Salmon | 0.120 kg | 0.85 | 0.141 kg |
| Rice | 0.200 kg | 0.95 | 0.211 kg |
| Avocado | 0.500 pcs | 0.80 | 0.625 pcs |
| Soy Sauce | 0.015 L | 1.00 | 0.015 L |
| Sesame Seeds | 0.005 kg | 1.00 | 0.005 kg |

**Tuna Poke Bowl (FG-TUN-REG):**
| RM | Qty/Unit | Yield |
|----|----------|-------|
| Tuna | 0.130 kg | 0.85 |
| Rice | 0.200 kg | 0.95 |
| Avocado | 0.500 pcs | 0.80 |
| Soy Sauce | 0.015 L | 1.00 |
| Sesame Seeds | 0.005 kg | 1.00 |

**Tofu Poke Bowl (FG-TOF-REG):**
| RM | Qty/Unit | Yield |
|----|----------|-------|
| Tofu | 0.150 kg | 0.90 |
| Rice | 0.200 kg | 0.95 |
| Avocado | 0.500 pcs | 0.80 |
| Soy Sauce | 0.020 L | 1.00 |
| Sesame Seeds | 0.005 kg | 1.00 |

**Chicken Teriyaki (FG-CHK-REG):**
| RM | Qty/Unit | Yield |
|----|----------|-------|
| Chicken | 0.150 kg | 0.80 |
| Rice | 0.220 kg | 0.95 |
| Soy Sauce | 0.020 L | 1.00 |
| Sesame Seeds | 0.005 kg | 1.00 |

**CNY Special (FG-CNY-REG):**
| RM | Qty/Unit | Yield |
|----|----------|-------|
| Salmon | 0.080 kg | 0.85 |
| Tuna | 0.080 kg | 0.85 |
| Rice | 0.200 kg | 0.95 |
| Avocado | 0.500 pcs | 0.80 |
| Soy Sauce | 0.020 L | 1.00 |
| Sesame Seeds | 0.005 kg | 1.00 |

### 6.6 Demand Profiles (4)

| Code | Name | Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|------|------|-----|-----|-----|-----|-----|-----|-----|
| PRF-GLOBAL | Standard Week | 12% | 12% | 14% | 14% | 18% | 20% | 10% |
| PRF-HOLIDAY | Holiday Week | 14% | 14% | 14% | 14% | 16% | 16% | 12% |
| PRF-CNY | CNY Week | 8% | 10% | 12% | 15% | 20% | 25% | 10% |
| PRF-PROMO | Promotion Week | 10% | 10% | 12% | 14% | 18% | 22% | 14% |

### 6.7 Demand Events (7)

| Event | Type | Dates | Factor | Profile | Affects |
|-------|------|-------|--------|---------|---------|
| Chinese New Year 2026 | holiday | Feb 14-21 | 1.40 (+40%) | PRF-CNY | All |
| Valentine's Day 2026 | holiday | Feb 13-15 | 1.25 (+25%) | - | All |
| Hari Raya Aidilfitri 2026 | holiday | Mar 28 - Apr 3 | 0.60 (-40%) | PRF-HOLIDAY | All |
| Buy 1 Free 1 Promo | promotion | Mar 1-7 | 1.80 (+80%) | PRF-PROMO | Tofu only |
| Mid-Year Sale | promotion | Jun 15-21 | 1.30 (+30%) | PRF-PROMO | All |
| Shop Renovation Closure | closure | Sep 1-7 | 0.00 (closed) | - | All |
| Christmas 2026 | seasonal | Dec 20-27 | 1.20 (+20%) | PRF-HOLIDAY | All |

### 6.8 Sales History

- **26 weeks** of weekly data per product (130 total rows)
- Base weekly quantities: Salmon 85, Tuna 60, Tofu 45, Chicken 70, CNY Special 15
- Random noise: +/-15% (seeded with `random.seed(42)` for reproducibility)
- Event-adjusted weeks automatically calculated from overlapping demand events

### 6.9 Planning Parameters (11)

| Key | Value | Scope | Description |
|-----|-------|-------|-------------|
| forecast_lookback_weeks | 4 | global | Weeks of history for moving average |
| forecast_horizon_weeks | 8 | global | Weeks to forecast ahead |
| safety_buffer_pct | 10 | global | Default safety buffer % |
| safety_buffer_pct | 20 | category:Protein | Higher buffer for perishable proteins |
| safety_buffer_pct | 5 | category:Dry | Lower buffer for shelf-stable |
| coverage_critical_days | 1 | global | Days below = CRITICAL |
| coverage_low_days | 3 | global | Days below = LOW |
| volatility_cv_threshold | 0.25 | global | CV above = HIGH flag |
| volatility_lookback_weeks | 12 | global | Weeks for volatility calc |
| order_lead_buffer_days | 1 | global | Extra days for ordering |
| expiry_alert_horizon_days | 30 | global | Days ahead to scan expiry |

### 6.10 Purchase Orders (3)

| PO Number | Supplier | Status | Total (RM) |
|-----------|----------|--------|-----------|
| PO-2026-001 | Ocean Fresh | delivered | 1,200.00 |
| PO-2026-002 | Asia Dry Goods | confirmed | 637.50 |
| PO-2026-003 | Green Valley | submitted | 340.00 |

### 6.11 Inventory Batches (9)

Includes delivered PO stock, manual receipts, and one near-expiry batch (Salmon, 2 days out) for expiry risk testing.

### 6.12 AOP Targets

Quarterly targets for FY2026 (4 quarters x 5 products = 20 rows). Example: Salmon Poke = 1,100 units / RM 25,190.00 per quarter.

### 6.13 Demo Users (from `create_admin_user.py`)

| Username | Password | Role |
|----------|----------|------|
| admin | admin123 | admin |
| sop_leader | sop123 | sop_leader |
| viewer | viewer123 | viewer |

---

## 7. Key Formulas & Business Rules

### BOM Explosion (most critical formula)

```
gross_requirement = forecasted_qty x quantity_per_unit / yield_factor
```

**Example:** Salmon Poke Bowl, 85 units forecasted:
```
Salmon: 85 x 0.120 / 0.85 = 12.00 kg (gross)
Rice:   85 x 0.200 / 0.95 = 17.89 kg (gross)
Avocado:85 x 0.500 / 0.80 = 53.13 pcs (gross)
```

**yield_factor is DIVISION, NOT multiplication:**
- `0.85` means 15% waste: you need to order MORE to get the net usable amount
- `gross = net / yield` (division makes gross > net)
- `1.00` = no waste

### Safety Buffer Scope Resolution

```
1. Check scope_type='material', scope_id=str(rm_id)    -> if found, use it
2. Check scope_type='category', scope_id=rm.category    -> if found, use it
3. Check scope_type='global'                             -> if found, use it
4. Use default (hardcoded fallback in service)
```

Example: Salmon (Protein category)
- No material-specific buffer -> check Protein category -> found: 20% -> use 20%

### FIFO Consumption

Batches consumed in order of `expiry_date ASC NULLS LAST`. If a batch expires during the day-step simulation, its remaining quantity is zeroed out (counted as waste).

### Forecast Versioning (Dual-Model)

```
forecast table:         Append-only audit trail. Multiple rows per (fg, week).
                        Latest = MAX(created_at) per (fg_id, week_start_date).

forecast_working table: Exactly ONE row per (fg_id, week_start_date).
                        Directly editable by users. source tracks origin.

BOM explosion reads:    forecast_working FIRST. If empty, falls back to forecast.
```

### PO Status Workflow

```
draft -> submitted -> confirmed -> delivered
  |                      |
  └-> cancelled          └-> cancelled (before delivery)
```

Each transition is a separate API call: `POST /purchase-orders/{id}/submit|confirm|receive`

Receiving a PO creates `InventoryBatch` rows automatically.

---

## 8. Configuration & Planning Parameters

### Application Config (`app/core/config.py`)

| Setting | Default | Description |
|---------|---------|-------------|
| APP_NAME | "Velorize" | |
| API_V1_PREFIX | "/api/v1" | |
| DATABASE_URL | (required) | PostgreSQL connection string |
| REDIS_URL | redis://localhost:6379 | |
| SECRET_KEY | (required) | JWT signing key (min 32 chars) |
| ALGORITHM | HS256 | JWT algorithm |
| ACCESS_TOKEN_EXPIRE_MINUTES | 30 | |
| CORS_ORIGINS | ["http://localhost:3000"] | |

### Planning Parameters (Configurable at Runtime)

See [Section 6.9](#69-planning-parameters-11) for the full list. These are stored in the `planning_parameters` table and can be edited via the API at `/api/v1/planning-parameters`.

**Scope hierarchy:** material -> category -> global -> hardcoded default.

---

## 9. Infrastructure & Deployment

### Docker Compose Services

| Service | Image | Port | Healthcheck |
|---------|-------|------|-------------|
| db | postgres:15-alpine | 5432 | pg_isready |
| redis | redis:7-alpine | 6379 | redis-cli ping |
| backend | Python 3.11-slim + FastAPI | 8000 | curl /health |
| ui | Node 18-alpine + Next.js | 3000 | - |
| adminer | adminer:4.8.1 | 8080 | - |

### Environment Variables (Docker)

```yaml
DATABASE_URL: postgresql://velorize:password@db:5432/velorize_db
REDIS_URL: redis://redis:6379
SECRET_KEY: dev-secret-key-change-in-production-min-32-chars-long-enough
CORS_ORIGINS: '["http://localhost:3000","http://127.0.0.1:3000"]'
NEXT_PUBLIC_API_URL: http://localhost:8000
```

### Setup Steps

```bash
# 1. Start infrastructure
docker-compose up db redis -d

# 2. Build & start backend
docker-compose up backend -d --build

# 3. Run migrations (creates 15 tables)
docker-compose exec backend alembic upgrade head

# 4. Create demo users
docker-compose exec backend python create_admin_user.py

# 5. Seed sample data
docker-compose exec backend python -m scripts.seed_v31_data

# 6. Build & start frontend
docker-compose up ui -d --build

# 7. (Optional) Database admin
docker-compose up adminer -d
```

### Access URLs

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| API Docs (Swagger) | http://localhost:8000/docs |
| Health Check | http://localhost:8000/health |
| Adminer (DB) | http://localhost:8080 |

### Database Migrations

| Migration | File | Tables |
|-----------|------|--------|
| 0001 | `0001_v31_schema_rebuild.py` | 14 tables (all master data, transactional, planning config) |
| 0002 | `0002_add_forecast_working.py` | 1 table (forecast_working for editable layer) |
| 0003 | `0003_schema_improvements.py` | Adds shortage fields to po_line_items; adds sale_date to sales_history *(Phase 8)* |

### Key Files Reference

| Category | File | Description |
|----------|------|-------------|
| Entry point | `app/main.py` | FastAPI app initialization |
| Router registry | `app/api/v1/api.py` | All 15 routers mounted here |
| Models | `app/models/__init__.py` | Exports all 15 models |
| Schemas | `app/schemas/__init__.py` | Exports all schema classes |
| Computed schemas | `app/schemas/computed.py` | Response types for P1-P8 |
| Base service | `app/services/base.py` | Parameter resolution, shared by all services |
| Auth | `app/core/security.py` | Password hashing (bcrypt), JWT create/verify |
| Dependencies | `app/core/deps.py` | `get_db`, `get_current_active_user` |
| Frontend types | `src/types/planning.ts` | TypeScript interfaces for all backend responses |
| API client | `src/lib/api/apiClient.ts` | Axios client with all endpoint functions |
| Theme | `src/styles/theme.ts` | MUI theme + layout constants |

---

## 10. Changelog

Full enhancement history — what was requested, what changed, and why.

---

### Phase 1-3: V3.1 Backend Rebuild

**Request:** Complete backend rebuild based on `demand_planning_design_v3.md`. Replace old generic schema (products, customers, inventory, sales, marketing) with domain-specific S&OP schema for Malaysian F&B poke bowl business.

**What was built:**
- 14 SQLAlchemy models + 16 Pydantic schema files
- 10 service files implementing P1-P8 planning computations
- 13 CRUD endpoint files + 1 planning computation router
- Alembic migration `0001_v31_schema_rebuild.py`
- Seed script `scripts/seed_v31_data.py` with 5 poke bowls, 8 RMs, 3 suppliers, 26 weeks sales data

**Key decisions:**
- Flat BOM table (no header/component split) — simpler for poke bowl use case
- `yield_factor` as DIVISION (`gross = qty / yield`) so 0.85 = 15% waste, not multiplication
- `shelf_life` in months (`default_shelf_life_months`), not days
- `planning_parameters` with scope resolution for configurability (material → category → global)
- Services in Python (not SQL views) for FIFO day-stepping and iterative calculations

---

### Phase 4: Priority Dashboards (Frontend)

**Request:** Build the 5 highest-priority frontend dashboards for the S&OP daily cycle, plus infrastructure (types, API client, navigation).

**What was built:**
- TypeScript types (`src/types/planning.ts`)
- API client (`src/lib/api/apiClient.ts`) with all planning + CRUD endpoints
- Sidebar navigation reorganized into Planning / Master Data / Operations / System sections
- 5 dashboard pages: Coverage, PO Recommendations, Forecast, Margins, AOP
- Dashboard landing (`/dashboard`) with StatCards + quick links

---

### Phase 5: Missing CRUD Pages

**Request:** 4 sidebar links showed Next.js 404. Build the missing master data and operations pages.

**What was built:**
- `/finished-goods` — CRUD with category filter, selling price formatting
- `/raw-materials` — CRUD with storage type chips (Chilled/Frozen/Dry/Ambient), perishable badges
- `/purchase-orders` — Create PO with dynamic line items, status tabs, Submit → Confirm → Receive workflow
- `/sales-history` — product/date filters, add entry dialog

---

### Phase 6: Full Frontend Rebuild

**Request:** User tested Phase 4-5 UI and didn't like it. Full frontend rebuild with clean modern enterprise design. Also add Excel-like editable forecast grid (core S&OP feature missing).

**What was built:**

*Backend addition:*
- `forecast_working` table + model + schema + service — dual-forecast model (audit trail + editable layer)
- Alembic migration `0002_add_forecast_working.py`
- 3 new endpoints: GET working forecast, PUT bulk update, POST generate-overwrite
- BOM explosion updated to read from `forecast_working` first

*Frontend:*
- AG Grid Community installed (`ag-grid-community`, `ag-grid-react`)
- 6 common components in `src/components/common/`: PageHeader, StatusChip, FormDialog, LoadingSkeleton, ConfirmDialog, StatCard
- Collapsible mini-drawer sidebar (64px collapsed, 280px expanded) with localStorage persistence
- All pages rewritten with consistent patterns: auth guard + loading/error states + DataGrid/AG Grid + FormDialog + toast notifications
- Forecast page: AG Grid editable matrix, edited cells highlighted blue, dirty cells yellow, beforeunload prompt

---

### Phase 7: Docker Testing Setup

**Request:** Test the full stack via Docker Compose after all implementation.

**What was documented:**
- Step-by-step Docker setup: clean start → infrastructure → backend → migrations → users → seed → frontend
- URLs: localhost:3000 (UI), localhost:8000/docs (Swagger), localhost:8080 (Adminer)
- 18-point smoke test checklist covering all pages and workflows
- Troubleshooting guide for common issues

---

### Phase 8: Improvements + New Dashboard + Safety Stock

**Request:** After Docker testing, user identified 5 improvements, 2 bug fixes, 1 new analytics Dashboard, and 1 new Safety Stock review page.

#### Bug Fixes

1. **PO receive endpoint** — 4 field name mismatches in `purchase_orders.py`: `payload.lines` → `payload.line_items`, `line_req.line_id` → `line_req.po_line_id`, `line_req.received_qty` → `line_req.qty_received`, `line_item.quantity` → `line_item.ordered_qty`
2. **Sales history filter** — `SalesHistory.date` → `SalesHistory.sale_date` (field didn't exist on model)

#### Improvement 1: Purchase Orders — Per-Line Receiving + Shortage Tracking

**Request:** Allow per-line receiving instead of whole-PO receive. Track shortages for finance.

- Added `shortage_qty`, `shortage_reason`, `shortage_notes` to `po_line_items` (migration 0003)
- Added `POST /{po_id}/close` endpoint — sets status='closed', auto-calculates shortage per line
- Added `PUT /{po_id}/lines/{line_id}/shortage` — records shortage + reason + notes
- Frontend: row click opens PO detail dialog with per-line Receive + Record Shortage buttons

#### Improvement 2: Inventory — Auto Batch Code + Stock Movement

**Request:** Remove manual batch code entry (auto-generate it). Add ability to move stock between categories/locations.

- Auto-generated batch code: `{RM_SHORT}-{YYYYMMDD}-{SEQ}` (e.g., `SAL-20260201-001`)
- `POST /{id}/move` endpoint — in-place update (full qty, same location) or batch split (partial qty/different location)
- Frontend: removed batch_code from receive dialog, shows auto-generated code in success toast; added Move Stock dialog

#### Improvement 3: BOM — UOM Display

**Request:** Show unit of measure next to quantities, add gross quantity column.

- Frontend only: `rmUomMap` from loaded RM list
- "Net Qty" column: `{value} {uom}` (e.g., "0.1200 kg")
- "Gross Qty" column: `quantity_per_unit / yield_factor` with UOM

#### Improvement 4: Sales History — Daily Input + CSV Upload

**Request:** Change from weekly-only to daily sales input. Add CSV bulk upload.

- Added `sale_date` column to `sales_history` (migration 0003)
- Auto-computes `week_start_date` from `sale_date` (Monday of that week)
- New unique constraint: `(fg_id, sale_date)` replaces `(fg_id, week_start_date)`
- `POST /sales-history/upload-csv` — parses CSV (`fg_sku, sale_date, quantity_sold`), resolves fg_sku → fg_id, upserts
- Frontend: sale_date input (any date), Upload CSV button + dialog

#### Improvement 5: Coverage — 3-Week Rolling + GIT + Clickable KPIs

**Request:** Show rolling 3-week projection instead of just current. Include Goods in Transit. Make KPI cards filter the grid.

- Added `_get_git_qty(rm_id)` — SUM(ordered - received) from open PO lines
- Added `compute_weekly(weeks=3)` — 3-week projection per RM with carry-forward stock
- Extended `CoverageStatusItem` with `rm_sku`, `category`, `git_qty`, `coverage_after_git_days`
- New endpoint: `GET /planning/coverage/weekly?weeks=3`
- Frontend: switched to AG Grid with grouped column headers (3 column groups × 6 sub-columns), clickable KPI cards filter grid

#### New Feature 1: Dashboard with Analytics

**Request:** Full dashboard rewrite with AOP KPIs, sales trend chart, YOY comparison, and Pareto SKU analysis.

- New `dashboard_service.py` with 4 functions: KPIs, daily trend, YOY comparison, pareto SKUs
- 4 new planning endpoints: `dashboard-kpis`, `daily-sales-trend`, `yoy-comparison`, `pareto-skus`
- Dashboard rewrite: 6 quick stats + 4 AOP KPI cards + Recharts ComposedChart (sales trend) + Recharts LineChart (YOY) + Pareto section (historical, MTD, promotion suggestions)

#### New Feature 2: Safety Stock Review

**Request:** Add statistical safety stock calculation page with editable grid and save capability.

- Formula: `SS = Z × σ_daily × √(lead_time_days)` with perishable cap (`max_ss = avg_daily × shelf_life_days`)
- Z factor from `service_level_z` planning parameter (category scope → global)
- New `safety_stock_service.py`
- 2 new endpoints: `GET /planning/safety-stock`, `PUT /planning/safety-stock/save`
- New `/safety-stock` page: 4 StatCards + MUI DataGrid with editable Final SS column + Save/Reset buttons

---

*Generated: February 2026*
*Version: 3.1*
