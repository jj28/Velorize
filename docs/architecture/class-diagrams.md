# Velorize Class Diagrams

> Model, service, and schema class diagrams for the Velorize S&OP platform.

---

## 1. Base Model

```mermaid
classDiagram
    class Base {
        +int id PK
        +datetime created_at
        +datetime updated_at
    }

    class UserRole {
        <<enumeration>>
        admin
        sop_leader
        viewer
    }

    class User {
        +str username UK
        +str hashed_password
        +str full_name
        +UserRole role
        +bool is_active
    }

    Base <|-- User
    User --> UserRole
```

---

## 2. Product & Recipe Domain

```mermaid
classDiagram
    class FinishedGood {
        +int id PK
        +str fg_name
        +str fg_sku UK
        +str category
        +str size
        +Decimal selling_price
        +bool is_active
    }

    class RawMaterial {
        +int id PK
        +str rm_name
        +str rm_sku UK
        +str category
        +str sub_category
        +str unit_of_measure
        +bool is_perishable
        +int default_shelf_life_months
        +str storage_type
        +bool is_active
    }

    class Supplier {
        +int id PK
        +str supplier_name
        +str supplier_code UK
        +str contact_person
        +str phone
        +str email
        +str payment_terms
        +str delivery_days
        +bool is_active
        +str notes
    }

    class BOM {
        +int id PK
        +int fg_id FK
        +int rm_id FK
        +Decimal quantity_per_unit
        +Decimal yield_factor
        +bool is_optional
        +date effective_from
        +date effective_to
        +str notes
    }

    class RMSupplier {
        +int id PK
        +int rm_id FK
        +int supplier_id FK
        +Decimal unit_cost
        +int lead_time_days
        +Decimal min_order_qty
        +Decimal order_increment
        +bool is_preferred
        +date effective_from
        +date effective_to
        +str notes
    }

    FinishedGood "1" --> "*" BOM : has recipes
    RawMaterial "1" --> "*" BOM : used in
    RawMaterial "1" --> "*" RMSupplier : sourced from
    Supplier "1" --> "*" RMSupplier : supplies
```

---

## 3. Demand & Forecast Domain

```mermaid
classDiagram
    class Forecast {
        +int id PK
        +int fg_id FK
        +date week_start_date
        +int forecasted_qty
        +str confidence_level
        +str forecast_method
        +bool is_manual_override
        +str created_by
        +str notes
    }

    class ForecastWorking {
        +int id PK
        +int fg_id FK
        +date week_start_date
        +int forecasted_qty
        +int statistical_qty
        +str source
        +str last_edited_by
        +datetime last_edited_at
        +str notes
    }

    class SalesHistory {
        +int id PK
        +int fg_id FK
        +date sale_date
        +date week_start_date
        +int quantity_sold
        +int event_id FK
    }

    class DemandEvent {
        +int id PK
        +str event_name
        +str event_type
        +date start_date
        +date end_date
        +Decimal adjustment_factor
        +int affected_fg_id FK
        +int demand_profile_id FK
        +bool is_recurring
        +str notes
    }

    class DemandProfile {
        +int id PK
        +str profile_code UK
        +str profile_name
        +Decimal mon_pct
        +Decimal tue_pct
        +Decimal wed_pct
        +Decimal thu_pct
        +Decimal fri_pct
        +Decimal sat_pct
        +Decimal sun_pct
        +str description
        +bool is_active
    }

    FinishedGood "1" --> "*" Forecast : statistical forecast
    FinishedGood "1" --> "*" ForecastWorking : editable forecast
    FinishedGood "1" --> "*" SalesHistory : sales records
    SalesHistory "*" --> "0..1" DemandEvent : event overlap
    DemandEvent "*" --> "0..1" DemandProfile : daily profile
    DemandEvent "*" --> "0..1" FinishedGood : affects product

    note for Forecast "Append-only audit trail.\nLatest per (fg_id, week_start_date)\ndetermined by MAX(created_at)"
    note for ForecastWorking "Editable planning layer.\nUNIQUE(fg_id, week_start_date)"
```

---

## 4. Inventory & Procurement Domain

```mermaid
classDiagram
    class InventoryBatch {
        +int id PK
        +str batch_code UK
        +int rm_id FK
        +int supplier_id FK
        +int po_line_id FK
        +Decimal quantity_received
        +Decimal quantity_remaining
        +date received_date
        +date expiry_date
        +Decimal batch_cost
        +str stock_category
        +str storage_location
        +Decimal disposed_qty
        +date disposed_date
        +str disposal_reason
    }

    class PurchaseOrder {
        +int id PK
        +str po_number UK
        +int supplier_id FK
        +date order_date
        +date expected_delivery
        +date actual_delivery
        +str status
        +Decimal total_cost
        +str notes
    }

    class POLineItem {
        +int id PK
        +int po_id FK
        +int rm_id FK
        +Decimal ordered_qty
        +Decimal unit_cost
        +Decimal received_qty
        +str line_status
        +Decimal shortage_qty
        +str shortage_reason
        +str shortage_notes
    }

    class StorageLocation {
        +int id PK
        +str location_name UK
        +str location_type
        +str description
        +bool is_active
    }

    class InventoryTransaction {
        +int id PK
        +int batch_id FK
        +str transaction_type
        +Decimal quantity
        +str from_category
        +str to_category
        +str from_location
        +str to_location
        +str performed_by
        +str notes
    }

    class ConsumptionApproval {
        +int id PK
        +int sales_history_id FK
        +str status
        +str shortage_details
        +str requested_by
        +str reviewed_by
        +datetime reviewed_at
        +str notes
    }

    PurchaseOrder "1" --> "*" POLineItem : has lines
    Supplier "1" --> "*" PurchaseOrder : ordered from
    RawMaterial "1" --> "*" InventoryBatch : stored as
    RawMaterial "1" --> "*" POLineItem : ordered
    POLineItem "0..1" --> "*" InventoryBatch : received as
    InventoryBatch "1" --> "*" InventoryTransaction : movements
    SalesHistory "1" --> "0..1" ConsumptionApproval : approval

    note for PurchaseOrder "Status: draft -> submitted ->\nconfirmed -> delivered -> cancelled"
    note for InventoryBatch "FIFO: expiry_date ASC NULLS LAST\nwithin stock_category = Unrestricted"
```

---

## 5. Configuration Domain

```mermaid
classDiagram
    class PlanningParameter {
        +int id PK
        +str param_key
        +str param_value
        +str scope_type
        +str scope_id
        +str description
    }

    class AOPTarget {
        +int id PK
        +int fg_id FK
        +int fiscal_year
        +date period_start
        +date period_end
        +int target_qty
        +Decimal target_revenue
        +Decimal target_cogs
        +Decimal target_margin_pct
        +str notes
    }

    FinishedGood "1" --> "*" AOPTarget : annual targets

    note for PlanningParameter "UNIQUE(param_key, scope_type, scope_id)\nResolution: material -> category -> global -> default\nscope_type: global / category / material / product"
```

---

## 6. Service Layer

```mermaid
classDiagram
    class BaseService {
        #Session db
        +get_parameter_int(key, scope_type, scope_id, default) int
        +get_parameter_float(key, scope_type, scope_id, default) float
    }

    class ForecastService {
        +generate_forecast(fg_id, horizon_weeks) List~Forecast~
        +generate_all_forecasts(horizon_weeks) List~Forecast~
    }

    class ForecastWorkingService {
        +get_working_forecast(fg_id, weeks) List~ForecastWorking~
        +bulk_update(items, edited_by) List~ForecastWorking~
        +generate_and_overwrite(fg_id, horizon_weeks, generated_by) List~ForecastWorking~
    }

    class BOMExplosionService {
        +explode(fg_id, weeks) List~RMRequirementItem~
        -_merge_forecasts(fg_id, weeks) List~dict~
    }

    class NetRequirementsService {
        +compute(rm_id, weeks) List~RMRequirementItem~
    }

    class CoverageService {
        +compute_coverage(rm_id) CoverageStatusItem
        +compute_all() List~CoverageStatusItem~
        +compute_weekly(weeks) List~CoverageWeeklyView~
        -_fifo_day_step(batches, daily_usage) int
    }

    class OrderRecommendationService {
        +recommend(rm_id, weeks) List~OrderRecommendationItem~
    }

    class ExpiryRiskService {
        +detect_risks(horizon_days) List~ExpiryAlertItem~
    }

    class VolatilityService {
        +compute_fg_volatility(fg_id, lookback_weeks) List~DemandVolatilityFGItem~
        +compute_rm_volatility(lookback_weeks) List~DemandVolatilityRMItem~
    }

    class AOPMarginService {
        +compute_product_margin(fg_id) List~ProductMarginItem~
        +compute_aop_variance(fg_id, fiscal_year) List~AOPVarianceItem~
    }

    class DashboardService {
        +compute_dashboard_kpis(reference_date) DashboardKPIs
        +compute_daily_sales_trend(start, end, fg_id) List~DailySalesTrendItem~
        +compute_yoy_comparison(start, end, fg_id) List~YOYComparisonItem~
        +compute_pareto_skus() ParetoSKUs
        +compute_executive_financial_kpis() ExecutiveFinancialKPIs
        +compute_revenue_kpis() RevenueKPIs
        +compute_monthly_revenue_trend(year) List~MonthlyRevenueTrendItem~
        +compute_sales_by_category() List~CategoryPerformanceItem~
        +compute_abc_performance() List~ABCProductItem~
        +compute_disposal_trend(months) List~DisposalTrendItem~
    }

    class SafetyStockService {
        +compute_safety_stock(rm_id) List~SafetyStockItem~
        +save_safety_stocks(items) SafetyStockSaveResponse
    }

    class ProfileService {
        +resolve_profile(event_id) DemandProfile
        +get_daily_distribution(profile) dict
    }

    class InventoryConsumptionService {
        +check_availability(fg_id, qty) dict
        +consume_inventory(fg_id, qty, sale_id) List~InventoryTransaction~
    }

    BaseService <|-- ForecastService
    BaseService <|-- ForecastWorkingService
    BaseService <|-- BOMExplosionService
    BaseService <|-- NetRequirementsService
    BaseService <|-- CoverageService
    BaseService <|-- OrderRecommendationService
    BaseService <|-- ExpiryRiskService
    BaseService <|-- VolatilityService
    BaseService <|-- AOPMarginService
    BaseService <|-- DashboardService
    BaseService <|-- SafetyStockService
    BaseService <|-- ProfileService
    BaseService <|-- InventoryConsumptionService

    CoverageService ..> ProfileService : uses
    ExpiryRiskService ..> ProfileService : uses
    BOMExplosionService ..> ForecastWorkingService : reads
```

---

## 7. Computed Schema Layer (Planning Outputs)

```mermaid
classDiagram
    class RMRequirementItem {
        +int rm_id
        +str rm_name
        +str rm_sku
        +str unit_of_measure
        +date week_start_date
        +Decimal gross_requirement
        +Decimal safety_buffer
        +Decimal total_requirement
        +Decimal available_stock
        +Decimal in_transit_qty
        +Decimal net_requirement
    }

    class CoverageStatusItem {
        +int rm_id
        +str rm_name
        +str rm_sku
        +str category
        +Decimal available_stock
        +Decimal weekly_requirement
        +Decimal daily_usage_today
        +int coverage_days
        +Decimal git_qty
        +int coverage_after_git_days
        +int lead_time_days
        +str status
        +date earliest_expiry
    }

    class CoverageWeeklyView {
        +int rm_id
        +str rm_name
        +str rm_sku
        +str category
        +int lead_time_days
        +date earliest_expiry
        +List~CoverageWeekItem~ weeks
    }

    class CoverageWeekItem {
        +str week_label
        +date week_start_date
        +Decimal available_stock
        +Decimal weekly_requirement
        +int coverage_days
        +Decimal git_qty
        +int coverage_after_git_days
        +str status
    }

    CoverageWeeklyView "1" --> "*" CoverageWeekItem

    note for CoverageStatusItem "status: CRITICAL / LOW / OK"
```

```mermaid
classDiagram
    class OrderRecommendationItem {
        +int supplier_id
        +str supplier_name
        +int rm_id
        +str rm_name
        +Decimal net_requirement
        +Decimal raw_order_qty
        +Decimal final_order_qty
        +Decimal unit_cost
        +Decimal line_total
        +date order_by_date
        +str urgency
    }

    class ExpiryAlertItem {
        +int batch_id
        +str batch_code
        +int rm_id
        +str rm_name
        +Decimal quantity_remaining
        +date expiry_date
        +int days_until_expiry
        +Decimal projected_usage
        +bool will_consume_before_expiry
        +Decimal waste_risk_qty
        +Decimal disposed_qty
        +date disposed_date
        +str disposal_reason
        +str recommended_action
    }

    class SafetyStockItem {
        +int rm_id
        +str rm_name
        +str rm_sku
        +str category
        +str unit_of_measure
        +bool is_perishable
        +int shelf_life_months
        +Decimal avg_weekly_usage
        +Decimal stddev_weekly_usage
        +Decimal cv
        +int lead_time_days
        +Decimal service_level_z
        +str service_level_pct
        +Decimal calculated_safety_stock
        +Decimal perishable_cap
        +bool is_capped
        +Decimal final_safety_stock
        +Decimal equivalent_buffer_pct
        +Decimal current_soh
        +Decimal gap
        +str status
    }

    note for OrderRecommendationItem "urgency: URGENT / PLAN / FUTURE"
    note for SafetyStockItem "status: ABOVE / BELOW / CRITICAL"
```

```mermaid
classDiagram
    class ProductMarginItem {
        +int fg_id
        +str fg_sku
        +str fg_name
        +str category
        +Decimal selling_price
        +Decimal unit_cogs
        +Decimal unit_margin
        +Decimal margin_pct
        +str top_cost_driver
        +bool cost_change_flag
    }

    class AOPVarianceItem {
        +int fg_id
        +str fg_name
        +str category
        +date period_start
        +date period_end
        +int target_qty
        +int forecast_qty
        +int actual_qty
        +int qty_variance
        +Decimal qty_variance_pct
        +Decimal target_revenue
        +Decimal forecast_revenue
        +Decimal actual_revenue
        +Decimal revenue_variance_pct
        +Decimal target_margin_pct
        +Decimal forecast_margin_pct
        +Decimal margin_variance_pp
        +str status
        +int ytd_actual_qty
        +int ytd_target_qty
        +Decimal ytd_attainment_pct
    }

    class DashboardKPIs {
        +DashboardKPIItem ytd_vs_aop
        +DashboardKPIItem mtd_vs_aop
        +DashboardKPIItem mom_change
        +DashboardKPIItem yoy_change
    }

    class DashboardKPIItem {
        +str label
        +Decimal value
        +Decimal target
        +Decimal attainment_pct
        +Decimal change_pct
        +str direction
    }

    DashboardKPIs "1" --> "4" DashboardKPIItem

    note for AOPVarianceItem "status: On Track / At Risk / Behind"
```

```mermaid
classDiagram
    class ExecutiveFinancialKPIs {
        +Decimal inventory_value
        +Decimal at_risk_value
        +Decimal mtd_disposal_value
        +Decimal ytd_disposal_value
    }

    class RevenueKPIs {
        +Decimal mtd_revenue
        +Decimal mtd_target_revenue
        +Decimal mtd_attainment_pct
        +Decimal ytd_revenue
        +Decimal ytd_target_revenue
        +Decimal ytd_attainment_pct
        +Decimal mom_change_pct
        +Decimal yoy_change_pct
        +str mom_direction
        +str yoy_direction
    }

    class MonthlyRevenueTrendItem {
        +str month
        +date month_start
        +Decimal actual_revenue
        +Decimal aop_target_revenue
        +Decimal prior_year_revenue
        +bool is_future
    }

    class CategoryPerformanceItem {
        +str category
        +Decimal mtd_revenue
        +Decimal ytd_revenue
        +int mtd_units
        +Decimal mtd_aop_attainment_pct
        +Decimal mom_change_pct
    }

    class ABCProductItem {
        +int fg_id
        +str fg_name
        +str fg_sku
        +str abc_class
        +Decimal cumulative_revenue_pct
        +Decimal mtd_revenue
        +Decimal ytd_revenue
        +Decimal margin_pct
        +Decimal mom_change_pct
    }

    class DisposalTrendItem {
        +str month
        +date month_start
        +Decimal disposal_value
        +Decimal disposal_qty
        +int batch_count
    }

    note for ABCProductItem "abc_class: A / B / C\nA = top 80% revenue\nB = next 15%\nC = bottom 5%"
```
