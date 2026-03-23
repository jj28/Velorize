---
name: Backend Services Quick Reference
description: All 16 backend services with file paths, responsibilities, and key methods — use as lookup instead of reading files
type: reference
---

## Service Layer (`velorize-backend/app/services/`)

| # | Service | File | Key Methods | Notes |
|---|---------|------|-------------|-------|
| 0 | BaseService | `base.py` | `get_parameter()`, `get_parameter_int()`, `get_parameter_float()`, `_preload_parameters()` | Inherited by all services. Parameter cache eliminates redundant DB queries. |
| 1 | ForecastService | `forecast_service.py` | `generate_forecasts()` | P1: SARIMA-based demand forecasting. Uses `monday_of()` from `app.utils`. |
| 2 | ForecastWorkingService | `forecast_working_service.py` | `get_working_forecast()`, `bulk_update()`, `generate_and_overwrite()` | P1b: Editable forecast layer. Merges with statistical by `(fg_id, week_start_date)` key. |
| 3 | BOMExplosionService | `bom_explosion_service.py` | `explode(weeks=N)` | P2: Forecast x BOM -> RM requirements. Batch-fetches stock and GIT. |
| 4 | NetRequirementsService | `net_requirements_service.py` | `compute()` | P3: net = gross + safety - available - in_transit. |
| 5 | CoverageService | `coverage_service.py` | `compute_all()`, `compute_weekly()` | P4: FIFO day-stepping. `compute_all()` does single BOM explosion + batch lookups. |
| 6 | OrderRecommendationService | `order_recommendation_service.py` | `generate()` | P5: PO suggestions with MOQ rounding, preferred supplier lookup. |
| 7 | ExpiryRiskService | `expiry_risk_service.py` | `detect()` | P6: Batch expiry detection + waste risk calculation. |
| 8 | VolatilityService | `volatility_service.py` | `compute_fg()`, `compute_rm()` | P7: CV, StdDev, trend analysis at FG + RM level. |
| 9 | AOPMarginService | `aop_margin_service.py` | `compute_product_margin()`, `compute_aop_variance()` | P8: COGS from BOM x supplier costs. Batch-fetches all data upfront. |
| 10 | DashboardService | `dashboard_service.py` | `get_kpis()`, `get_daily_trend()`, `get_pareto()` | Aggregates across all domains for dashboard. |
| 11 | SafetyStockService | `safety_stock_service.py` | `compute()`, `save_overrides()` | SS = Z x sigma_daily x sqrt(lead_time_days), with perishable cap. |
| 12 | ProfileService | `profile_service.py` | `resolve()` | Demand profile resolution (daily distribution). Used by P4 and P6. |
| 13 | InventoryConsumptionService | `inventory_consumption_service.py` | `check_availability()`, `consume_inventory()` | BOM-based FIFO deduction when sales are recorded. |

## API Endpoints (`velorize-backend/app/api/v1/endpoints/`)

16 endpoint modules registered in `api/v1/api.py`:
`auth`, `users`, `finished_goods`, `raw_materials`, `suppliers`, `rm_suppliers`, `bom`, `storage_locations`, `sales_history`, `inventory_batches`, `purchase_orders`, `demand_events`, `demand_profiles`, `planning_parameters`, `aop_targets`, `planning`

The `planning.py` endpoint is the aggregator — it instantiates services P1-P8 and exposes 25 endpoints.

## Shared Utilities (`velorize-backend/app/utils.py`)

- `monday_of(d: date) -> date` — Returns Monday of the week containing date d
- `generate_batch_code(db, rm_id, received_date) -> str` — Auto-generates `{RM_SHORT}-{YYYYMMDD}-{SEQ}`
