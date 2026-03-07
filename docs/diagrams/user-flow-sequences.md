# Velorize User Flow Sequence Diagrams

> Mermaid sequence diagrams for all major workflows in the Velorize S&OP platform.

---

## 1. Login / Authentication Flow

```mermaid
sequenceDiagram
    actor User
    participant Login as Login Page
    participant Store as Zustand authStore
    participant API as apiClient.ts
    participant Backend as FastAPI /auth
    participant DB as PostgreSQL

    User->>Login: Enter username + password
    Login->>API: POST /auth/login/json
    API->>Backend: {username, password}
    Backend->>DB: SELECT * FROM users WHERE username = ?
    DB-->>Backend: User record
    Backend->>Backend: Verify bcrypt hash
    alt Credentials valid
        Backend->>Backend: Create JWT (HS256, 30min expiry)
        Backend-->>API: {access_token, token_type, user}
        API-->>Login: Response
        Login->>Store: setAuth(token, user)
        Store->>Store: localStorage.setItem(token)
        Login->>Login: router.push("/dashboard")
    else Credentials invalid
        Backend-->>API: 401 Unauthorized
        API-->>Login: Error
        Login->>Login: Show error snackbar
    end
```

---

## 2. Dashboard Loading

```mermaid
sequenceDiagram
    participant Page as Dashboard Page
    participant API as apiClient.ts
    participant Backend as FastAPI /planning

    Page->>Page: useEffect on mount

    par Parallel API calls (Promise.allSettled)
        Page->>API: GET /planning/dashboard-kpis
        API->>Backend: Request
        Backend-->>API: DashboardKPIs
        API-->>Page: KPI data
    and
        Page->>API: GET /planning/daily-sales-trend
        API->>Backend: Request
        Backend-->>API: DailySalesTrendItem[]
        API-->>Page: Trend data
    and
        Page->>API: GET /planning/yoy-comparison
        API->>Backend: Request
        Backend-->>API: YOYComparisonItem[]
        API-->>Page: YOY data
    and
        Page->>API: GET /planning/coverage
        API->>Backend: Request
        Backend-->>API: CoverageStatusItem[]
        API-->>Page: Coverage data
    and
        Page->>API: GET /planning/pareto-skus
        API->>Backend: Request
        Backend-->>API: ParetoSKUs
        API-->>Page: Pareto data
    and
        Page->>API: GET /planning/expiry-risks
        API->>Backend: Request
        Backend-->>API: ExpiryAlertItem[]
        API-->>Page: Expiry data
    end

    Page->>Page: Render KPI cards
    Page->>Page: Render Recharts (sales trend, YOY)
    Page->>Page: Render coverage summary
    Page->>Page: Render top sellers + expiry alerts
```

---

## 3. Executive Dashboard

```mermaid
sequenceDiagram
    participant Page as Executive Dashboard
    participant API as apiClient.ts
    participant Backend as FastAPI /planning

    Page->>Page: useEffect on mount

    par 7 parallel API calls
        Page->>API: GET /planning/executive-financial-kpis
        API-->>Page: ExecutiveFinancialKPIs
    and
        Page->>API: GET /planning/executive-revenue-kpis
        API-->>Page: RevenueKPIs
    and
        Page->>API: GET /planning/monthly-revenue-trend
        API-->>Page: MonthlyRevenueTrendItem[]
    and
        Page->>API: GET /planning/sales-by-category
        API-->>Page: CategoryPerformanceItem[]
    and
        Page->>API: GET /planning/abc-performance
        API-->>Page: ABCProductItem[]
    and
        Page->>API: GET /planning/disposal-trend
        API-->>Page: DisposalTrendItem[]
    and
        Page->>API: GET /planning/coverage
        API-->>Page: CoverageStatusItem[]
    end

    Page->>Page: Generate auto alerts from data
    Note right of Page: Critical coverage items,<br/>high disposal trends,<br/>AOP attainment gaps
    Page->>Page: Render financial KPI cards
    Page->>Page: Render revenue trend chart (actual vs AOP vs prior year)
    Page->>Page: Render category performance table
    Page->>Page: Render ABC classification table
    Page->>Page: Render disposal trend chart
```

---

## 4. Forecast Generation & Editing

```mermaid
sequenceDiagram
    actor User
    participant Page as Forecast Page
    participant Grid as AG Grid (pivot)
    participant API as apiClient.ts
    participant Backend as FastAPI /planning

    Note over Page: Initial load
    Page->>API: GET /planning/forecast/working?weeks=12
    API->>Backend: Request
    Backend->>Backend: ForecastWorkingService.get_working_forecast()
    Backend-->>API: ForecastWorkingResponse[]
    API-->>Page: Working forecast data

    Page->>API: GET /finished-goods
    API-->>Page: FinishedGood[] (for labels)
    Page->>Grid: Pivot render (rows=products, cols=weeks)

    Note over Grid: User edits cells
    User->>Grid: Edit cell value (product x week)
    Grid->>Grid: Mark cell dirty (yellow highlight)
    User->>Grid: Edit more cells...

    Note over Page: Save changes
    User->>Page: Click "Save Changes"
    Page->>API: PUT /planning/forecast/working/bulk
    Note right of API: {items: [{fg_id, week_start_date, forecasted_qty}...]}
    API->>Backend: ForecastWorkingBulkUpdate
    Backend->>Backend: ForecastWorkingService.bulk_update()
    Backend->>Backend: Upsert each (fg_id, week_start_date)
    Backend-->>API: Updated ForecastWorkingResponse[]
    API-->>Page: Success
    Page->>Grid: Clear dirty markers

    Note over Page: Regenerate flow
    User->>Page: Click "Regenerate Forecast"
    Page->>API: POST /planning/forecast/working/generate-overwrite
    API->>Backend: {fg_id?, horizon_weeks}
    Backend->>Backend: ForecastService.generate_all_forecasts()
    Backend->>Backend: ForecastWorkingService: overwrite working table
    Backend-->>API: New ForecastWorkingResponse[]
    API-->>Page: Refreshed data
    Page->>Grid: Re-render with new values
```

---

## 5. Coverage Analysis

```mermaid
sequenceDiagram
    participant Page as Coverage Page
    participant API as apiClient.ts
    participant Backend as FastAPI /planning
    participant Coverage as CoverageService
    participant BOM as BOMExplosionService
    participant Profile as ProfileService

    Page->>API: GET /planning/coverage/weekly?weeks=3
    API->>Backend: Request

    Backend->>Coverage: compute_weekly(weeks=3)

    loop For each active Raw Material
        Coverage->>BOM: explode() for per-week RM requirements
        BOM->>BOM: Merge forecast_working + forecast
        BOM->>BOM: gross = qty x qty_per_unit / yield_factor
        BOM-->>Coverage: Weekly requirements per RM

        Coverage->>Coverage: Query InventoryBatches<br/>(Unrestricted, expiry ASC NULLS LAST)
        Coverage->>Profile: resolve_profile() for daily distribution
        Profile-->>Coverage: Daily demand weights

        loop For each projection week
            Coverage->>Coverage: FIFO day-stepping<br/>(consume stock day-by-day)
            Coverage->>Coverage: Classify status
            Note right of Coverage: CRITICAL: days < lead_time<br/>LOW: days < 2x lead_time<br/>OK: days >= 2x lead_time
        end

        Coverage->>Coverage: Compute GIT qty<br/>SUM(ordered - received) from open POs
    end

    Coverage-->>Backend: CoverageWeeklyView[]
    Backend-->>API: Response
    API-->>Page: Coverage data

    Page->>Page: Render AG Grid with colored week bands
    Page->>Page: Color coverage cells (red/orange/yellow/green)
    Page->>Page: Show summary bar with filter chips
```

---

## 6. PO Recommendation Generation

```mermaid
sequenceDiagram
    participant Page as PO Recommendations Page
    participant API as apiClient.ts
    participant Backend as FastAPI /planning
    participant OrderSvc as OrderRecommendationService
    participant NetSvc as NetRequirementsService

    Page->>API: GET /planning/order-recommendations?weeks=4
    API->>Backend: Request

    Backend->>OrderSvc: recommend(weeks=4)
    OrderSvc->>NetSvc: compute() for net requirements per RM

    loop For each RM with net_requirement > 0
        OrderSvc->>OrderSvc: Find preferred supplier (is_preferred=true)
        OrderSvc->>OrderSvc: Get unit_cost, lead_time, MOQ, order_increment
        OrderSvc->>OrderSvc: raw_order_qty = net_requirement
        OrderSvc->>OrderSvc: Round up to order_increment
        OrderSvc->>OrderSvc: Cap at min_order_qty

        OrderSvc->>OrderSvc: Determine urgency
        Note right of OrderSvc: URGENT: need_date < today + lead_time<br/>PLAN: need_date < today + 2x lead_time<br/>FUTURE: otherwise

        OrderSvc->>OrderSvc: order_by_date = need_date - lead_time_days
        OrderSvc->>OrderSvc: line_total = final_order_qty x unit_cost
    end

    OrderSvc-->>Backend: OrderRecommendationItem[]
    Backend-->>API: Response
    API-->>Page: PO recommendations

    Page->>Page: Render AG Grid with urgency color coding
    Page->>Page: Show summary stats (total cost, urgent count)
```

---

## 7. Safety Stock Computation

```mermaid
sequenceDiagram
    participant Page as Safety Stock Page
    participant API as apiClient.ts
    participant Backend as FastAPI /planning
    participant SS as SafetyStockService

    Page->>API: GET /planning/safety-stock
    API->>Backend: Request

    Backend->>SS: compute_safety_stock()

    loop For each active Raw Material
        SS->>SS: Query weekly usage from BOM explosion + sales history
        SS->>SS: Compute avg_weekly_usage, stddev_weekly_usage
        SS->>SS: cv = stddev / avg
        SS->>SS: Get lead_time_days from preferred supplier
        SS->>SS: Get service_level from planning_parameters

        SS->>SS: sigma_daily = stddev_weekly / sqrt(7)
        SS->>SS: Z = service_level_z (e.g., 1.65 for 95%)
        SS->>SS: calculated_ss = Z x sigma_daily x sqrt(lead_time_days)

        alt Perishable material
            SS->>SS: perishable_cap = shelf_life_months x 30 x daily_usage x 0.5
            SS->>SS: final_ss = min(calculated_ss, perishable_cap)
            SS->>SS: is_capped = true
        else Non-perishable
            SS->>SS: final_ss = calculated_ss
        end

        SS->>SS: current_soh = SUM(quantity_remaining) from batches
        SS->>SS: gap = current_soh - final_ss
        SS->>SS: Classify status
        Note right of SS: CRITICAL: gap < -50% of SS<br/>BELOW: gap < 0<br/>ABOVE: gap >= 0
    end

    SS-->>Backend: SafetyStockItem[]
    Backend-->>API: Response
    API-->>Page: Safety stock data

    Page->>Page: Render AG Grid with status colors
    Page->>Page: Show gap analysis chart

    Note over Page: Save overrides
    User->>Page: Edit safety stock values
    Page->>API: PUT /planning/safety-stock/save
    API->>Backend: SafetyStockSaveRequest
    Backend->>SS: save_safety_stocks() -> planning_parameters
    Backend-->>API: {updated_count}
```

---

## 8. Expiry Risk Analysis

```mermaid
sequenceDiagram
    participant Page as Expiry Risks Page
    participant API as apiClient.ts
    participant Backend as FastAPI /planning
    participant Expiry as ExpiryRiskService
    participant Profile as ProfileService

    Page->>API: GET /planning/expiry-risks?horizon_days=30
    API->>Backend: Request

    Backend->>Expiry: detect_risks(horizon_days=30)

    Expiry->>Expiry: Query InventoryBatches WHERE<br/>expiry_date <= today + horizon_days<br/>AND quantity_remaining > 0<br/>AND stock_category = "Unrestricted"

    loop For each expiring batch
        Expiry->>Expiry: days_until_expiry = expiry_date - today
        Expiry->>Profile: resolve_profile() for daily usage
        Expiry->>Expiry: projected_usage = daily_usage x days_until_expiry
        Expiry->>Expiry: will_consume = projected_usage >= quantity_remaining
        Expiry->>Expiry: waste_risk_qty = max(0, remaining - projected_usage)

        Expiry->>Expiry: Determine recommended_action
        Note right of Expiry: USE_FIRST: will consume in time<br/>PROMOTE: high margin, can push sales<br/>DISPOSE: too late to consume<br/>FREEZE: can extend via freezing
    end

    Expiry-->>Backend: ExpiryAlertItem[]
    Backend-->>API: Response
    API-->>Page: Expiry risk data

    Page->>Page: Render action-required table
    Page->>Page: Render strategic ordering chart
    Page->>Page: Show waste risk summary
```

---

## 9. Sales History with Consumption Approval

```mermaid
sequenceDiagram
    actor User
    participant Page as Sales History Page
    participant API as apiClient.ts
    participant Backend as FastAPI /sales-history
    participant Consumption as InventoryConsumptionService

    Note over Page: Happy path - new sale
    User->>Page: Enter sale (fg_id, sale_date, quantity)
    Page->>API: POST /sales-history
    API->>Backend: SalesHistoryCreate

    Backend->>Backend: Check for duplicate (fg_id + sale_date)
    Backend->>Consumption: check_availability(fg_id, qty)
    Consumption->>Consumption: BOM explosion for sale qty
    Consumption->>Consumption: Check FIFO stock per RM

    alt Sufficient stock
        Consumption-->>Backend: {available: true}
        Backend->>Consumption: consume_inventory(fg_id, qty, sale_id)
        Consumption->>Consumption: FIFO deduction per RM batch
        Consumption->>Consumption: Create InventoryTransactions
        Backend->>Backend: Create SalesHistory record
        Backend-->>API: 201 Created
        API-->>Page: Success
    end

    Note over Page: Duplicate path
    alt Duplicate (fg_id + sale_date) exists
        Backend-->>API: 409 {type: "duplicate", existing_id, existing_qty}
        API-->>Page: Duplicate error
        Page->>Page: Show upsert dialog
        Note right of Page: "Record exists with qty X.<br/>Update to new qty?"
        User->>Page: Confirm update
        Page->>API: PUT /sales-history/{existing_id}
        API->>Backend: SalesHistoryUpdate
        Backend-->>API: 200 Updated
    end

    Note over Page: Insufficient stock path
    alt Insufficient stock
        Consumption-->>Backend: {available: false, shortages: [...]}
        Backend-->>API: 409 {type: "insufficient_stock", shortages}
        API-->>Page: Shortage error
        Page->>Page: Show shortage dialog with RM details
        Note right of Page: "Salmon: need 2.5kg, have 1.2kg<br/>Rice: need 0.5kg, have 0.3kg"

        User->>Page: Request approval
        Page->>API: POST /sales-history (with force=true)
        Backend->>Backend: Create SalesHistory (status=pending)
        Backend->>Backend: Create ConsumptionApproval record
        Backend-->>API: 201 (pending approval)

        Note over Page: Admin/SOPLeader approval
        Page->>API: GET /sales-history/pending-approvals
        API-->>Page: ConsumptionApproval[]

        alt Approve
            User->>Page: Click Approve
            Page->>API: POST /sales-history/{id}/approve-consumption
            Backend->>Consumption: consume_inventory() (partial FIFO)
            Backend-->>API: Approved
        else Reject
            User->>Page: Click Reject
            Page->>API: POST /sales-history/{id}/reject-consumption
            Backend->>Backend: Mark SalesHistory as rejected
            Backend-->>API: Rejected
        end
    end
```

---

## 10. Inventory Management

```mermaid
sequenceDiagram
    actor User
    participant Page as Inventory Page
    participant API as apiClient.ts
    participant Backend as FastAPI /inventory

    Note over Page: Receive new batch
    User->>Page: Click "Receive Batch"
    Page->>Page: Open FormDialog
    User->>Page: Select RM, enter qty, expiry, cost, location
    Page->>API: POST /inventory
    API->>Backend: InventoryBatchCreate
    Backend->>Backend: Auto-generate batch_code
    Note right of Backend: Format: {RM_SHORT}-{YYYYMMDD}-{SEQ}
    Backend->>Backend: Set stock_category = "Unrestricted"
    Backend->>Backend: Set quantity_remaining = quantity_received
    Backend-->>API: 201 Created
    API-->>Page: New batch

    Note over Page: Move stock
    User->>Page: Select batch, click "Move"
    Page->>Page: Open Move dialog
    User->>Page: Select new category + location (dropdown)
    Page->>API: PUT /inventory/{id}/move
    API->>Backend: {stock_category, storage_location}
    Backend->>Backend: Create InventoryTransaction record
    Backend->>Backend: Update batch fields
    Backend-->>API: Updated batch

    Note over Page: FIFO consumption (automatic on sales)
    Note right of Backend: Orders batches by:<br/>expiry_date ASC NULLS LAST<br/>within stock_category = "Unrestricted"<br/>Deducts quantity_remaining per batch
```

---

## 11. Purchase Order Lifecycle

```mermaid
sequenceDiagram
    actor User
    participant Page as PO Page
    participant API as apiClient.ts
    participant Backend as FastAPI /purchase-orders

    Note over Page: Create PO
    User->>Page: Click "New PO"
    Page->>Page: Select supplier
    Page->>API: GET /rm-suppliers?supplier_id=X
    API-->>Page: Linked RMs for supplier
    User->>Page: Add line items (RM, qty, unit_cost)
    Note right of Page: Unit cost auto-fills<br/>from RM-Supplier link
    Page->>API: POST /purchase-orders
    Backend->>Backend: Auto-generate po_number (PO-YYYY-NNN)
    Backend->>Backend: status = "draft"
    Backend-->>API: 201 Created

    Note over Page: State transitions
    User->>Page: Click "Submit"
    Page->>API: PUT /purchase-orders/{id}/submit
    Backend->>Backend: status = "submitted"
    Backend-->>API: Updated

    User->>Page: Click "Confirm"
    Page->>API: PUT /purchase-orders/{id}/confirm
    Backend->>Backend: status = "confirmed"
    Backend-->>API: Updated

    Note over Page: Receive goods
    User->>Page: Click "Receive" on line item
    Page->>Page: Enter received_qty, storage_location (dropdown)
    Page->>API: PUT /purchase-orders/{id}/receive
    Backend->>Backend: Update line received_qty
    Backend->>Backend: Create InventoryBatch with po_line_id
    alt All lines fully received
        Backend->>Backend: PO status = "delivered"
    else Partial receipt
        Backend->>Backend: Line status = "partial"
    end
    Backend-->>API: Updated

    Note over Page: Shortage recording
    alt Received less than ordered
        User->>Page: Record shortage
        Page->>API: PUT /purchase-orders/{id}/lines/{line_id}
        Note right of API: shortage_qty, shortage_reason, shortage_notes
        Backend->>Backend: Update POLineItem shortage fields
        Backend-->>API: Updated
    end
```

---

## 12. Master Data CRUD (Generic Pattern)

```mermaid
sequenceDiagram
    actor User
    participant Page as CRUD Page
    participant Dialog as FormDialog
    participant API as apiClient.ts
    participant Backend as FastAPI CRUD

    Note over Page: List view
    Page->>API: GET /{resource}
    API->>Backend: Request
    Backend-->>API: Resource[]
    API-->>Page: Data
    Page->>Page: Render AG Grid / MUI DataGrid

    Note over Page: Create
    User->>Page: Click "Add New"
    Page->>Dialog: Open FormDialog
    User->>Dialog: Fill form fields
    User->>Dialog: Click "Save"
    Dialog->>API: POST /{resource}
    API->>Backend: ResourceCreate
    Backend-->>API: 201 Created
    API-->>Dialog: Success
    Dialog->>Page: Close + refresh
    Page->>API: GET /{resource}
    API-->>Page: Updated list

    Note over Page: Edit
    User->>Page: Click edit icon on row
    Page->>Dialog: Open FormDialog (prefilled)
    User->>Dialog: Modify fields
    User->>Dialog: Click "Save"
    Dialog->>API: PUT /{resource}/{id}
    API->>Backend: ResourceUpdate
    Backend-->>API: 200 Updated
    API-->>Dialog: Success
    Dialog->>Page: Close + refresh

    Note over Page: Delete
    User->>Page: Click delete icon on row
    Page->>Page: Open ConfirmDialog
    User->>Page: Confirm deletion
    Page->>API: DELETE /{resource}/{id}
    API->>Backend: Request
    Backend-->>API: 204 No Content
    API-->>Page: Success
    Page->>Page: Refresh grid
```

**Applied to:** Finished Goods, Raw Materials, Suppliers, Bill of Materials, AOP Targets, Demand Events, Demand Profiles, Planning Parameters

---

## 13. Settings Management

```mermaid
sequenceDiagram
    actor User
    participant Page as Settings Page
    participant API as apiClient.ts
    participant Backend as FastAPI

    Page->>Page: Load with 5 tabs

    Note over Page: Tab: Storage Locations (inline CRUD)
    User->>Page: Switch to Storage Locations tab
    Page->>API: GET /storage-locations
    API->>Backend: Request
    Backend-->>API: StorageLocation[]
    API-->>Page: Location list

    Note over Page: Add location
    User->>Page: Type name + select type
    User->>Page: Click "Add"
    Page->>API: POST /storage-locations
    Backend-->>API: 201 Created
    Page->>Page: Refresh list

    Note over Page: Toggle active
    User->>Page: Click active/inactive toggle
    Page->>API: PUT /storage-locations/{id}
    Note right of API: {is_active: false}
    Backend-->>API: Updated

    Note over Page: Delete location
    User->>Page: Click delete
    Page->>API: DELETE /storage-locations/{id}
    Backend-->>API: 204 Deleted

    Note over Page: Other tabs
    Note right of Page: Profile: Display user info<br/>Notifications: Toggle preferences<br/>Company: Company settings<br/>System: App configuration
```
