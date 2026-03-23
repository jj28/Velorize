# Velorize System Architecture

> S&OP Demand Planning Platform for Malaysian F&B SMEs

---

## 1. High-Level System Overview

```mermaid
graph LR
    Browser["Browser Client"]
    UI["Next.js 14 UI<br/>:3000"]
    API["FastAPI Backend<br/>:8000"]
    DB[("PostgreSQL 15<br/>:5432")]
    Redis[("Redis 7<br/>:6379")]
    Adminer["Adminer<br/>:8080"]

    Browser -->|HTTP/HTTPS| UI
    UI -->|REST API<br/>JWT Bearer| API
    API -->|SQLAlchemy 2.0| DB
    API -->|Cache/Sessions| Redis
    Adminer -->|SQL Admin| DB
```

### Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | Next.js (App Router) + MUI v5 + AG Grid 35 + Recharts | 14.x |
| Backend | FastAPI + SQLAlchemy 2.0 (sync session) | 0.100+ |
| Database | PostgreSQL | 15-alpine |
| Cache | Redis | 7-alpine |
| Auth | JWT (HS256) via OAuth2PasswordBearer | — |
| Migrations | Alembic | — |
| Containerization | Docker Compose (5 services) | — |

---

## 2. Backend Architecture

```mermaid
graph TD
    subgraph "API Layer"
        R1["auth"]
        R2["users"]
        R3["finished_goods"]
        R4["raw_materials"]
        R5["suppliers"]
        R6["rm_suppliers"]
        R7["bom"]
        R8["storage_locations"]
        R9["sales_history"]
        R10["inventory_batches"]
        R11["purchase_orders"]
        R12["demand_events"]
        R13["demand_profiles"]
        R14["planning_parameters"]
        R15["aop_targets"]
        R16["planning (P1-P8)"]
    end

    subgraph "Service Layer"
        S1["ForecastService"]
        S2["ForecastWorkingService"]
        S3["BOMExplosionService"]
        S4["NetRequirementsService"]
        S5["CoverageService"]
        S6["OrderRecommendationService"]
        S7["ExpiryRiskService"]
        S8["VolatilityService"]
        S9["AOPMarginService"]
        S10["DashboardService"]
        S11["SafetyStockService"]
        S12["ProfileService"]
        S13["InventoryConsumptionService"]
        S14["BaseService"]
    end

    subgraph "Schema Layer"
        SC1["Pydantic v2 Schemas"]
        SC2["computed.py (Planning Outputs)"]
    end

    subgraph "Model Layer"
        M["20 SQLAlchemy Models"]
    end

    subgraph "Data Layer"
        DB[("PostgreSQL")]
    end

    R16 --> S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8 & S9 & S10 & S11
    R9 --> S13
    S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8 & S9 & S10 & S11 & S13 --> S14
    S5 & S7 --> S12
    S14 --> SC1 & SC2
    SC1 & SC2 --> M
    M --> DB
```

### Service Dependency Graph

```
ForecastService (P1)
  +-> ForecastWorkingService (editable layer)
        +-> BOMExplosionService (P2)
              |-- NetRequirementsService (P3)
              |     |-- CoverageService (P4)
              |     |     +-> ProfileService
              |     +-> OrderRecommendationService (P5)
              |-- ExpiryRiskService (P6)
              |     +-> ProfileService
              +-> AOPMarginService (P8)
VolatilityService (P7) -- independent, reads sales_history + BOM
SafetyStockService -- reads volatility stats + lead times
DashboardService -- aggregates across all domains
InventoryConsumptionService -- BOM-based FIFO deduction on sales
ProfileService -- demand profile resolution (used by P4, P6)
BaseService -- parameter resolution (inherited by all)
```

### Models (20 files)

| Domain | Models |
|--------|--------|
| Master Data | `FinishedGood`, `RawMaterial`, `Supplier`, `RMSupplier`, `BOM` |
| Transactional | `SalesHistory`, `InventoryBatch`, `PurchaseOrder`, `POLineItem` |
| Planning Config | `Forecast`, `ForecastWorking`, `DemandEvent`, `DemandProfile`, `PlanningParameter`, `AOPTarget` |
| Inventory Ops | `StorageLocation`, `InventoryTransaction`, `ConsumptionApproval` |
| System | `User` (with UserRole enum: admin, sop_leader, viewer) |
| Base | `Base` (id, created_at, updated_at) |

### Services (15 files)

| Service | File | Purpose |
|---------|------|---------|
| BaseService | `base.py` | Parameter resolution (`get_parameter_int/float`), inherited by all |
| ForecastService | `forecast_service.py` | SARIMA-based demand forecasting (P1) |
| ForecastWorkingService | `forecast_working_service.py` | Editable forecast layer, bulk updates |
| BOMExplosionService | `bom_explosion_service.py` | Forecast x BOM -> RM requirements (P2) |
| NetRequirementsService | `net_requirements_service.py` | Gross - available - in_transit (P3) |
| CoverageService | `coverage_service.py` | FIFO day-stepping coverage analysis (P4) |
| OrderRecommendationService | `order_recommendation_service.py` | PO suggestions with MOQ rounding (P5) |
| ExpiryRiskService | `expiry_risk_service.py` | Batch expiry detection + waste risk (P6) |
| VolatilityService | `volatility_service.py` | CV, StdDev at FG + RM level (P7) |
| AOPMarginService | `aop_margin_service.py` | Product margins + AOP variance (P8) |
| DashboardService | `dashboard_service.py` | KPIs, trends, Pareto, ABC, executive metrics |
| SafetyStockService | `safety_stock_service.py` | SS = Z x sigma x sqrt(LT), perishable cap |
| ProfileService | `profile_service.py` | Demand profile resolution (daily distribution) |
| InventoryConsumptionService | `inventory_consumption_service.py` | BOM-based FIFO deduction on sales |

---

## 3. Frontend Architecture

```mermaid
graph TD
    subgraph "App Router (23 routes)"
        D1["/ (redirect)"]
        D2["/dashboard"]
        D3["/executive-dashboard"]
        subgraph "Planning (8)"
            P1["/forecast"]
            P2["/coverage"]
            P3["/coverage-matrix"]
            P4["/po-recommendations"]
            P5["/margins"]
            P6["/aop"]
            P7["/expiration"]
            P8["/safety-stock"]
        end
        subgraph "Master Data (5)"
            M1["/finished-goods"]
            M2["/raw-materials"]
            M3["/suppliers"]
            M4["/bom"]
            M5["/aop-targets"]
        end
        subgraph "Operations (3)"
            O1["/inventory"]
            O2["/purchase-orders"]
            O3["/sales-history"]
        end
        subgraph "System (3)"
            A1["/users"]
            A2["/settings"]
            A3["/login"]
        end
    end

    subgraph "Components"
        CL["AppLayout + Sidebar"]
        CC["Common: PageHeader, StatCard,<br/>FormDialog, ConfirmDialog,<br/>StatusChip, LoadingSkeleton"]
        CA["AuthGuard"]
    end

    subgraph "State & API"
        AS["Zustand authStore"]
        AC["apiClient.ts (Axios + JWT)"]
    end

    CL --> D2 & D3 & P1 & P2 & P3 & P4 & P5 & P6 & P7 & P8
    CL --> M1 & M2 & M3 & M4 & M5 & O1 & O2 & O3 & A1 & A2
    CA --> AS
    AC -->|REST calls| API["FastAPI :8000"]
```

### Sidebar Navigation Tree

```
Dashboard                    /dashboard
Executive Dashboard          /executive-dashboard
Planning
  +-- Forecast               /forecast
  +-- Coverage               /coverage
  +-- Coverage Matrix        /coverage-matrix
  +-- PO Recommendations     /po-recommendations
  +-- Margins                /margins
  +-- AOP Tracker            /aop
  +-- Expiry Risks           /expiration
  +-- Safety Stock           /safety-stock
Master Data
  +-- Finished Goods         /finished-goods
  +-- Raw Materials          /raw-materials
  +-- Suppliers              /suppliers
  +-- Bill of Materials      /bom
  +-- AOP Targets            /aop-targets
Operations
  +-- Inventory              /inventory
  +-- Purchase Orders        /purchase-orders
  +-- Sales History          /sales-history
System
  +-- Users (admin only)     /users
  +-- Settings               /settings
```

---

## 4. Data Flow: Planning Pipeline (P1-P8)

```mermaid
flowchart TD
    SH["Sales History<br/>(historical demand)"]
    DE["Demand Events<br/>(holidays, promos)"]
    DP["Demand Profiles<br/>(daily distribution)"]

    P1["P1: Forecast Generation<br/>SARIMA + event adjustments<br/>Output: ForecastWorking rows"]
    P2["P2: BOM Explosion<br/>gross = forecast_qty x qty_per_unit / yield_factor<br/>Output: RMRequirementItem per week"]
    P3["P3: Net Requirements<br/>net = gross + safety_buffer - available - in_transit<br/>Output: RMRequirementItem (net)"]
    P4["P4: Coverage Analysis<br/>FIFO day-stepping, daily profile distribution<br/>Output: CoverageStatusItem, CoverageWeeklyView"]
    P5["P5: Order Recommendations<br/>MOQ rounding, preferred supplier lookup<br/>Output: OrderRecommendationItem"]
    P6["P6: Expiry Risk Detection<br/>Batch scan, projected usage vs remaining shelf life<br/>Output: ExpiryAlertItem"]
    P7["P7: Demand Volatility<br/>CV, StdDev, trend analysis (FG + RM)<br/>Output: DemandVolatilityFGItem, DemandVolatilityRMItem"]
    P8["P8: AOP Margins & Variance<br/>COGS = BOM x supplier costs, AOP target vs actual<br/>Output: ProductMarginItem, AOPVarianceItem"]

    IB["Inventory Batches<br/>(FIFO stock)"]
    PO["Purchase Orders<br/>(GIT = ordered - received)"]
    BOM["BOM<br/>(recipes + yield)"]
    RMS["RM-Supplier Links<br/>(costs, MOQ, lead times)"]
    AOP["AOP Targets<br/>(annual plan)"]

    SH --> P1
    DE --> P1
    DP --> P4 & P6
    P1 --> P2
    BOM --> P2
    P2 --> P3
    IB --> P3 & P4 & P6
    PO --> P3 & P4
    P3 --> P5
    RMS --> P5 & P8
    SH --> P7
    BOM --> P7 & P8
    AOP --> P8

    style P1 fill:#E0F2FE,stroke:#0284C7
    style P2 fill:#E0F2FE,stroke:#0284C7
    style P3 fill:#ECFDF5,stroke:#059669
    style P4 fill:#ECFDF5,stroke:#059669
    style P5 fill:#FEF3C7,stroke:#D97706
    style P6 fill:#FEE2E2,stroke:#DC2626
    style P7 fill:#F3E8FF,stroke:#9333EA
    style P8 fill:#FFF7ED,stroke:#EA580C
```

### Key Formulas

| Process | Formula |
|---------|---------|
| P2: Gross Requirement | `forecast_qty x qty_per_unit / yield_factor` |
| P3: Net Requirement | `gross + safety_buffer - available_stock - in_transit_qty` |
| P4: Coverage Days | FIFO day-stepping: consume stock by expiry_date ASC using daily demand profile |
| P5: Order Qty | `ceil(net_requirement / order_increment) x order_increment`, capped at MOQ |
| P6: Waste Risk | `quantity_remaining - projected_usage_before_expiry` |
| P7: CV | `stddev_weekly / avg_weekly` (flag HIGH if CV > 0.3) |
| Safety Stock | `Z x sigma_daily x sqrt(lead_time_days)`, capped for perishables |
| P8: Unit COGS | `SUM(qty_per_unit / yield_factor x unit_cost)` across BOM lines |
| P8: Margin | `(selling_price - unit_cogs) / selling_price x 100` |

---

## 5. Infrastructure & Docker Services

| Service | Image | Port | Volume | Depends On |
|---------|-------|------|--------|------------|
| `db` | `postgres:15-alpine` | 5432 | `postgres_data:/var/lib/postgresql/data` | — |
| `redis` | `redis:7-alpine` | 6379 | `redis_data:/data` | — |
| `backend` | Custom (FastAPI) | 8000 | `./velorize-backend:/app` | db, redis |
| `ui` | Custom (Next.js) | 3000 | `./velorize-ui:/app` | backend |
| `adminer` | `adminer:4.8.1` | 8080 | — | db |

### Environment Variables

| Service | Key Variables |
|---------|-------------|
| `db` | `POSTGRES_DB=velorize_db`, `POSTGRES_USER=velorize`, `POSTGRES_PASSWORD=password` |
| `backend` | `DATABASE_URL`, `REDIS_URL`, `SECRET_KEY`, `ALGORITHM=HS256`, `ACCESS_TOKEN_EXPIRE_MINUTES=30`, `CORS_ORIGINS` |
| `ui` | `NEXT_PUBLIC_API_URL=http://localhost:8000`, `NEXT_PUBLIC_APP_NAME=Velorize` |

### Network

All services share the `velorize_network` Docker network. Internal service discovery uses container names (`db`, `redis`, `backend`).

---

## 6. Authentication Flow

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant UI as Next.js UI
    participant API as FastAPI
    participant DB as PostgreSQL

    User->>Browser: Navigate to /login
    Browser->>UI: Load login page
    User->>UI: Enter credentials
    UI->>API: POST /api/v1/auth/login/json<br/>{username, password}
    API->>DB: Query users table<br/>Verify bcrypt hash
    DB-->>API: User record
    API-->>UI: {access_token, user}
    UI->>Browser: Store token in localStorage<br/>Store user in Zustand authStore
    UI->>Browser: Redirect to /dashboard

    Note over Browser,UI: Subsequent requests
    Browser->>UI: Navigate to protected route
    UI->>UI: AuthGuard checks authStore
    UI->>API: GET /api/v1/...<br/>Authorization: Bearer {token}
    API->>API: Decode JWT (HS256)
    alt Token valid
        API-->>UI: 200 + data
    else Token expired/invalid
        API-->>UI: 401 Unauthorized
        UI->>Browser: Redirect to /login
    end
```

### Roles & Permissions

| Role | Capabilities |
|------|-------------|
| `admin` | Full access: all CRUD, user management, consumption approvals |
| `sop_leader` | Planning, CRUD, consumption approvals (no user management) |
| `viewer` | Read-only access to all pages |

---

## 7. Integration Points & API Surface

All routes are prefixed with `/api/v1/`.

| Route Group | Prefix | Tag | Endpoints |
|-------------|--------|-----|-----------|
| Authentication | `/auth` | Authentication | login, register |
| Users | `/users` | Users | CRUD + role management |
| Finished Goods | `/finished-goods` | Finished Goods | CRUD |
| Raw Materials | `/raw-materials` | Raw Materials | CRUD |
| Suppliers | `/suppliers` | Suppliers | CRUD |
| RM-Supplier Links | `/rm-suppliers` | RM-Supplier Links | CRUD |
| Bill of Materials | `/bom` | Bill of Materials | CRUD |
| Storage Locations | `/storage-locations` | Storage Locations | CRUD |
| Sales History | `/sales-history` | Sales History | CRUD + upsert + consumption approval |
| Inventory | `/inventory` | Inventory Batches | CRUD + receive + move + dispose |
| Purchase Orders | `/purchase-orders` | Purchase Orders | CRUD + lifecycle (submit, confirm, receive, close) |
| Demand Events | `/demand-events` | Demand Events | CRUD |
| Demand Profiles | `/demand-profiles` | Demand Profiles | CRUD |
| Planning Parameters | `/planning-parameters` | Planning Parameters | CRUD |
| AOP Targets | `/aop-targets` | AOP Targets | CRUD |
| Planning & Analysis | `/planning` | Planning & Analysis | 25 endpoints (P1-P8 + dashboard + executive + safety stock) |

### Planning Endpoint Detail

| Path | Method | Process | Description |
|------|--------|---------|-------------|
| `/planning/forecast/generate` | POST | P1 | Generate SARIMA forecasts |
| `/planning/forecast/working` | GET | P1b | Get editable working forecast |
| `/planning/forecast/working/bulk` | PUT | P1b | Bulk update forecast cells |
| `/planning/forecast/working/generate-overwrite` | POST | P1b | Regenerate + overwrite working forecast |
| `/planning/bom-explosion` | GET | P2 | BOM explosion -> RM requirements |
| `/planning/net-requirements` | GET | P3 | Net requirements (gross - stock - GIT) |
| `/planning/coverage` | GET | P4 | FIFO coverage analysis |
| `/planning/coverage/weekly` | GET | P4b | Multi-week coverage projection |
| `/planning/order-recommendations` | GET | P5 | PO recommendations |
| `/planning/expiry-risks` | GET | P6 | Expiry risk detection |
| `/planning/volatility/fg` | GET | P7 | FG-level demand volatility |
| `/planning/volatility/rm` | GET | P7 | RM-level demand volatility |
| `/planning/margins` | GET | P8 | Product margin analysis |
| `/planning/aop-variance` | GET | P8 | AOP target vs forecast/actual |
| `/planning/dashboard-kpis` | GET | Dashboard | YTD, MTD, MOM, YOY KPIs |
| `/planning/daily-sales-trend` | GET | Dashboard | Daily sales trend chart |
| `/planning/yoy-comparison` | GET | Dashboard | Year-over-year comparison |
| `/planning/pareto-skus` | GET | Dashboard | Top sellers + promo suggestions |
| `/planning/safety-stock` | GET | SS | Safety stock computation |
| `/planning/safety-stock/save` | PUT | SS | Save safety stock overrides |
| `/planning/executive-financial-kpis` | GET | Executive | Inventory value + waste KPIs |
| `/planning/executive-revenue-kpis` | GET | Executive | Revenue vs AOP KPIs |
| `/planning/monthly-revenue-trend` | GET | Executive | 12-month revenue trend |
| `/planning/sales-by-category` | GET | Executive | Category performance |
| `/planning/abc-performance` | GET | Executive | ABC product classification |
| `/planning/disposal-trend` | GET | Executive | Monthly disposal waste trend |

---

## 8. Database Schema Overview

### Migrations

| File | Description |
|------|-------------|
| `1a9733c78095_initial_migration.py` | Original schema (legacy, kept for chain integrity) |
| `392ac3c5e398_add_reorder_level_to_product.py` | Legacy addition (kept for chain integrity) |
| `0001_v31_schema_rebuild.py` | Full V3.1 schema (14 core tables) |
| `0002_add_forecast_working.py` | Forecast editing table |
| `0003_schema_improvements.py` | Field refinements |
| `0004_storage_locations_and_consumption.py` | Storage locations, inventory transactions, consumption approvals + seeds 5 default locations |
| `0005_add_performance_indexes.py` | Composite indexes for FIFO batches, sales history, and PO line items |

### Table Relationship Summary

```
finished_goods 1--* bom *--1 raw_materials
raw_materials 1--* rm_suppliers *--1 suppliers
finished_goods 1--* sales_history
finished_goods 1--* forecast
finished_goods 1--* forecast_working
finished_goods 1--* aop_targets
raw_materials 1--* inventory_batches
suppliers 1--* purchase_orders 1--* po_line_items
demand_events ?--1 demand_profiles
sales_history *--? demand_events
inventory_batches *--? storage_locations (denormalized as name string)
```
