# DEMAND PLANNING TOOL — Database & Framework Design v3.1

**Domain:** F&B / Quick-Service Restaurant (Poke Bowl)
**Version:** 3.1 (AOP & Margin Analysis Added)
**Date:** February 2026
**Status:** Draft — For Review
**Total:** 14 source tables + 10 computed views

---

## Change Log: v2 → v3 → v3.1

### v3.1 Changes (AOP & Margin Analysis)

| Section | Change |
|---|---|
| NEW: 4.5 aop_targets | New planning table for annual operating plan targets — qty, revenue, COGS, margin by product by period. |
| NEW: 5.9 v_product_margin | New view: unit-level and aggregate margin analysis by product/category using BOM × supplier costs. |
| NEW: 5.10 v_aop_vs_forecast | New view: AOP target vs latest forecast variance — qty, revenue, COGS, margin with status flags. |
| 6 Calculation Logic | Added Process 8: AOP Variance & Margin Analysis. |
| 9 Dashboard | Added 9.9 Margin Analysis and 9.10 AOP Tracker dashboards. |

### v3 Changes

| Section | Change |
|---|---|
| 2.2 raw_materials | Shelf life changed from days to months (`default_shelf_life_months`). |
| 3.1 sales_history | Free-text notes replaced with `event_id` FK linking to demand_events. Auto-maps overlapping events. |
| 3.2 inventory_batches | Added `stock_category` (Unrestricted/QC/Blocked) + `storage_location` as separate fields. Added `disposed_qty/date/reason`. FIFO by `expiry_date`. Added `batch_code`. |
| NEW: v_inventory_report | New computed view (5.6) — SAP MB52-style with batch detail, stock categories, valuation, aging. |
| 4.2 demand_events | `start_date`/`end_date` as distinct fields. Added `demand_profile_id` FK for event-specific daily profiles. |
| NEW: 4.3 demand_profiles | New table for seasonal/event-specific daily demand distribution (Mon–Sun %), overriding global. |
| 5.4 v_expiry_alerts | Added disposed_qty/date/reason from inventory_batches for waste tracking. |
| NEW: 5.7 v_demand_volatility | CV and StdDev at FG + derived RM level. Auto-flags high-volatility items. |
| NEW: 5.8 v_inventory_history | Weekly inventory snapshots — active, expiring, expired, disposed per material. |
| 6 Calculation Logic | Added Process 7: Demand Volatility Analysis. |
| 6.4 Coverage | Clarified thresholds are user-configurable, not hardcoded. |
| 6.6 Expiry Risk | Added disposal recording workflow + link to v_inventory_history. |

---

## Table of Contents

1. [Overview & Design Principles](#1-overview--design-principles)
2. [Master Data Tables](#2-master-data-tables) — finished_goods, raw_materials, suppliers, rm_suppliers, bom
3. [Transactional Tables](#3-transactional-tables) — sales_history, inventory_batches, purchase_orders, po_line_items
4. [Planning Tables](#4-planning-tables) — forecast, demand_events, demand_profiles, planning_parameters, **aop_targets** *(new)*
5. [Computed Views](#5-computed-views-not-tables) — 10 views incl. **v_product_margin**, **v_aop_vs_forecast** *(new)*
6. [Calculation Logic Framework](#6-calculation-logic-framework) — 8 processes incl. **P8: AOP & Margin** *(new)*
7. [Weekly Planning Cycle](#7-weekly-planning-cycle)
8. [Data Entry Requirements](#8-data-entry-requirements)
9. [Dashboard Output Framework](#9-dashboard-output-framework) — 10 dashboards incl. **Margin**, **AOP Tracker** *(new)*
10. [Implementation Roadmap](#10-implementation-roadmap)

---

## 1. Overview & Design Principles

### 1.1 Purpose

This document defines the complete database schema, data relationships, calculation logic, and operational framework for a Demand Planning tool designed for small and medium F&B enterprises, using a poke bowl restaurant as the reference case.

### 1.2 Scope

The system covers eight core functions: master data management (products, ingredients, suppliers, recipes), sales tracking, demand forecasting with event-based adjustments and seasonal profiles, BOM explosion and MRP, batch-level inventory with stock categorisation and FIFO, procurement recommendations, demand volatility analysis, and AOP target tracking with product margin analysis.

### 1.3 Design Principles

- **Single source of truth:** every data point stored once, derived elsewhere via joins or views.
- **Normalised supplier/cost data:** decoupled from material master to support multi-sourcing and price history.
- **Batch-level inventory with stock categories:** FIFO driven by expiry_date. Each batch has physical location + stock category (Unrestricted, QC, Blocked).
- **Computed outputs are views, not tables:** requirements, coverage, orders, inventory reports, volatility — never stored as source data.
- **Recipe versioning with yield factors:** BOM carries effective dates and prep waste accounting.
- **Waste tracking:** disposal quantities recorded per batch for waste trend analysis.
- **Forecast auditability:** version timestamps on every forecast. CV/StdDev volatility at FG and RM levels.
- **Seasonal demand profiles:** daily demand distribution overridable per event/season.
- **Margin and AOP tracking:** product-level COGS derived from BOM × supplier costs, enabling margin analysis by product/category and variance tracking against annual operating plan targets.

### 1.4 Entity Relationship Summary

| Layer | Tables |
|---|---|
| Master Data (5) | `finished_goods`, `raw_materials`, `suppliers`, `rm_suppliers`, `bom` |
| Transactional (4) | `sales_history`, `inventory_batches`, `purchase_orders`, `po_line_items` |
| Planning (5) | `forecast`, `demand_events`, `demand_profiles`, `planning_parameters`, `aop_targets` |
| Computed Views (10) | `v_rm_requirements`, `v_coverage_status`, `v_order_recommendations`, `v_expiry_alerts`, `v_forecast_accuracy`, `v_inventory_report`, `v_demand_volatility`, `v_inventory_history`, `v_product_margin`, `v_aop_vs_forecast` |

---

## 2. Master Data Tables

### 2.1 `finished_goods`

Stores all menu items (poke bowls). Sizing variants (Regular, Large) are separate rows with their own BOM.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `fg_id` | INT / UUID | PK, AUTO | Unique identifier |
| `fg_name` | VARCHAR(100) | NOT NULL | Display name, e.g. "Salmon Poke Bowl (Regular)" |
| `fg_sku` | VARCHAR(30) | UNIQUE, NOT NULL | Internal SKU, e.g. "PKB-SAL-REG" |
| `category` | VARCHAR(50) | NOT NULL | Signature, Vegetarian, Seasonal, etc. |
| `size` | VARCHAR(20) | DEFAULT 'Regular' | Regular, Large. Drives BOM linkage. |
| `selling_price` | DECIMAL(8,2) | NOT NULL | Current retail price incl. tax |
| `is_active` | BOOLEAN | DEFAULT TRUE | FALSE hides from forecasting |
| `created_at` | TIMESTAMP | AUTO | Record creation |
| `updated_at` | TIMESTAMP | AUTO ON UPDATE | Last modification |

**Example data:**

| fg_sku | fg_name | category | size | price |
|---|---|---|---|---|
| PKB-SAL-REG | Salmon Poke Bowl | Signature | Regular | 15.90 |
| PKB-SAL-LRG | Salmon Poke Bowl | Signature | Large | 19.90 |
| PKB-TUN-REG | Tuna Poke Bowl | Signature | Regular | 16.90 |
| PKB-TOF-REG | Tofu Poke Bowl | Vegetarian | Regular | 13.90 |
| PKB-SPS-REG | Spicy Salmon Bowl | Signature | Regular | 16.90 |

> **Design note:** total_revenue is not stored in sales_history. It is derived as `quantity_sold × selling_price` via a view. If historical price changes must be tracked, add a `price_history` table keyed on fg_id and effective_date.

---

### 2.2 `raw_materials`

Clean material master. Supplier-specific data (cost, lead time, MOQ) lives in `rm_suppliers`. Buffer policy in `planning_parameters`.

> **v3 change:** Shelf life changed from days to months. Items with very short shelf life (fresh fish, days) set this to `0` and rely on batch-level `expiry_date` in `inventory_batches`. This field is for longer-term planning (frozen = 6 months, dry goods = 12 months).

| Field | Type | Constraints | Description |
|---|---|---|---|
| `rm_id` | INT / UUID | PK, AUTO | Unique identifier |
| `rm_name` | VARCHAR(100) | NOT NULL | e.g. "Fresh Salmon (Sashimi Grade)" |
| `rm_sku` | VARCHAR(30) | UNIQUE, NOT NULL | e.g. "RM-SAL-FRE" |
| `category` | VARCHAR(50) | NOT NULL | Protein, Base, Topping, Sauce, Garnish, Packaging |
| `sub_category` | VARCHAR(50) | NULL | e.g. "Fish" under Protein |
| `unit_of_measure` | VARCHAR(20) | NOT NULL | kg, liters, pcs, bundles |
| `is_perishable` | BOOLEAN | DEFAULT TRUE | Drives batch-level expiry tracking |
| `default_shelf_life_months` | INT | NULL | Shelf life in months. `0` = ultra-short (use batch expiry). NULL = non-perishable. |
| `storage_type` | VARCHAR(30) | NOT NULL | Chilled, Frozen, Dry, Ambient |
| `is_active` | BOOLEAN | DEFAULT TRUE | FALSE hides from BOM explosion |
| `created_at` | TIMESTAMP | AUTO | Record creation |
| `updated_at` | TIMESTAMP | AUTO ON UPDATE | Last modification |

**Example data:**

| rm_sku | rm_name | category | UOM | perishable | shelf (mth) | storage |
|---|---|---|---|---|---|---|
| RM-SAL-FRE | Fresh Salmon | Protein | kg | Yes | 0 (batch expiry) | Chilled |
| RM-TUN-FRE | Fresh Tuna | Protein | kg | Yes | 0 (batch expiry) | Chilled |
| RM-TOF-FRM | Firm Tofu | Protein | kg | Yes | 0 (batch expiry) | Chilled |
| RM-SAL-FRZ | Frozen Salmon | Protein | kg | Yes | 6 | Frozen |
| RM-RIC-SUS | Sushi Rice | Base | kg | No | 12 | Dry |
| RM-AVD-FRE | Avocado | Topping | kg | Yes | 0 (batch expiry) | Chilled |
| RM-SOY-SAU | Soy Sauce | Sauce | liters | No | 18 | Ambient |
| RM-SES-SED | Sesame Seeds | Garnish | kg | No | 12 | Dry |

---

### 2.3 `suppliers`

Dedicated supplier master. One supplier → many RMs. One RM → multiple suppliers via `rm_suppliers`.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `supplier_id` | INT / UUID | PK, AUTO | Unique supplier identifier |
| `supplier_name` | VARCHAR(100) | NOT NULL | e.g. "Ocean Fresh Pte Ltd" |
| `supplier_code` | VARCHAR(20) | UNIQUE, NOT NULL | Short code, e.g. "SUP-OCF" |
| `contact_person` | VARCHAR(100) | NULL | Primary contact |
| `phone` | VARCHAR(30) | NULL | Primary phone |
| `email` | VARCHAR(100) | NULL | Order/contact email |
| `payment_terms` | VARCHAR(50) | NULL | Net 30, COD, Net 14, etc. |
| `delivery_days` | VARCHAR(50) | NULL | e.g. "Mon, Wed, Fri" |
| `notes` | TEXT | NULL | Reliability, quality notes |
| `is_active` | BOOLEAN | DEFAULT TRUE | FALSE excludes from ordering |
| `created_at` | TIMESTAMP | AUTO | Record creation |
| `updated_at` | TIMESTAMP | AUTO ON UPDATE | Last modification |

**Example data:**

| code | supplier_name | payment | delivery days |
|---|---|---|---|
| SUP-OCF | Ocean Fresh Pte Ltd | Net 14 | Mon, Wed, Fri |
| SUP-GRV | Green Valley Produce | COD | Daily |
| SUP-ADG | Asia Dry Goods | Net 30 | Tue, Thu |

---

### 2.4 `rm_suppliers` (Junction Table)

Links raw materials to suppliers with supplier-specific pricing, lead time, MOQ, and order increments. This is where cost lives — not on `raw_materials`.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `rm_supplier_id` | INT / UUID | PK, AUTO | Unique row identifier |
| `rm_id` | INT / UUID | FK → raw_materials | Which raw material |
| `supplier_id` | INT / UUID | FK → suppliers | Which supplier |
| `unit_cost` | DECIMAL(10,2) | NOT NULL | Current price per UOM from this supplier |
| `lead_time_days` | INT | NOT NULL | Days from order to delivery |
| `min_order_qty` | DECIMAL(10,2) | DEFAULT 1.0 | Minimum order quantity |
| `order_increment` | DECIMAL(10,2) | NULL | Order step, e.g. 5.0 = multiples of 5kg |
| `is_preferred` | BOOLEAN | DEFAULT FALSE | TRUE = default supplier |
| `effective_from` | DATE | NOT NULL | Pricing effective date |
| `effective_to` | DATE | NULL | NULL = active. Set date on price change. |
| `notes` | TEXT | NULL | e.g. "Frozen backup; 2-day thaw" |

> **Unique constraint:** `(rm_id, supplier_id, effective_from)`. Price history accumulates naturally. Current pricing: `WHERE effective_to IS NULL`.

**Example data:**

| rm_name | supplier | cost/UOM | lead | MOQ | preferred |
|---|---|---|---|---|---|
| Fresh Salmon | Ocean Fresh | $28.50/kg | 2 days | 5 kg | Yes |
| Fresh Salmon | Nippon Seafood | $31.00/kg | 3 days | 3 kg | No |
| Sushi Rice | Asia Dry Goods | $3.20/kg | 5 days | 25 kg | Yes |
| Avocado | Green Valley | $12.00/kg | 1 day | 3 kg | Yes |

---

### 2.5 `bom` (Bill of Materials / Recipes)

Recipe for each finished good. Includes `yield_factor` for prep waste and effective dates for versioning.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `bom_id` | INT / UUID | PK, AUTO | Unique row identifier |
| `fg_id` | INT / UUID | FK → finished_goods | Which product |
| `rm_id` | INT / UUID | FK → raw_materials | Which ingredient |
| `quantity_per_unit` | DECIMAL(10,4) | NOT NULL | Net usable qty per bowl in base UOM |
| `yield_factor` | DECIMAL(5,2) | DEFAULT 1.00 | Usable proportion. 0.85 = 15% waste. Gross = qty ÷ yield. |
| `is_optional` | BOOLEAN | DEFAULT FALSE | TRUE = add-on (excluded from BOM explosion) |
| `effective_from` | DATE | NOT NULL | Recipe version start date |
| `effective_to` | DATE | NULL | NULL = current recipe |
| `notes` | TEXT | NULL | Prep instructions |

**Example recipe — Salmon Poke Bowl (Regular):**

| ingredient | net qty | yield | gross qty | optional |
|---|---|---|---|---|
| Fresh Salmon | 0.150 kg | 0.85 | 0.176 kg | No |
| Sushi Rice | 0.200 kg | 0.95 | 0.211 kg | No |
| Mixed Greens | 0.050 kg | 0.90 | 0.056 kg | No |
| Edamame | 0.030 kg | 1.00 | 0.030 kg | No |
| Avocado | 0.040 kg | 0.80 | 0.050 kg | No |
| Seaweed | 0.005 kg | 1.00 | 0.005 kg | No |
| Sesame Seeds | 0.003 kg | 1.00 | 0.003 kg | No |
| Soy Sauce | 0.015 L | 1.00 | 0.015 L | No |

---

## 3. Transactional Tables

### 3.1 `sales_history`

Actual sales by product by week. Primary input for forecast generation.

> **v3 change:** Free-text notes replaced with `event_id` FK linking to `demand_events`. System auto-maps when a sales week overlaps a registered event, creating a structural link for measuring actual event impact.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `sales_id` | INT / UUID | PK, AUTO | Unique row identifier |
| `fg_id` | INT / UUID | FK → finished_goods | Which product |
| `week_start_date` | DATE | NOT NULL | Monday of sales week (ISO) |
| `quantity_sold` | INT | NOT NULL | Units sold this week |
| `event_id` | INT / UUID | FK → demand_events, NULL | Auto-mapped if event overlaps. NULL if no event. |

> **Unique constraint:** `(fg_id, week_start_date)` — one row per product per week.

> **Auto-mapping logic:** On insert, system checks `demand_events WHERE start_date <= week_end_date AND end_date >= week_start_date`. If multiple events overlap, use the highest-impact event (adjustment_factor furthest from 1.0). User can manually override.

**Example data:**

| product | week_start | qty sold | event |
|---|---|---|---|
| Salmon Poke Bowl (Reg) | 2026-01-27 | 285 | — (no event) |
| Tuna Poke Bowl (Reg) | 2026-01-27 | 215 | — (no event) |
| Salmon Poke Bowl (Reg) | 2026-02-10 | 340 | Valentine's Day Week |
| Salmon Poke Bowl (Reg) | 2026-02-17 | 310 | Salmon 20% Off Promo |

---

### 3.2 `inventory_batches`

Batch-level stock tracking. Every receipt creates a new row. Enables FIFO and per-batch expiry.

> **v3 changes:** (1) `stock_category` + `storage_location` as separate fields. Only Unrestricted stock counts as available. (2) `disposed_qty/date/reason` for waste recording. (3) `batch_code` for human-readable ID. (4) FIFO by `expiry_date` ASC within Unrestricted stock.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `batch_id` | INT / UUID | PK, AUTO | Unique batch identifier |
| `batch_code` | VARCHAR(30) | UNIQUE, NOT NULL | Human-readable, e.g. "B-SAL-20260207-001" |
| `rm_id` | INT / UUID | FK → raw_materials | Which raw material |
| `supplier_id` | INT / UUID | FK → suppliers, NULL | Delivering supplier |
| `po_line_id` | INT / UUID | FK → po_line_items, NULL | Source PO line |
| `quantity_received` | DECIMAL(10,3) | NOT NULL | Original qty received |
| `quantity_remaining` | DECIMAL(10,3) | NOT NULL | Current remaining qty |
| `received_date` | DATE | NOT NULL | Physical receipt date |
| `expiry_date` | DATE | NULL | Batch expiry. NULL if non-perishable. **Drives FIFO sequence.** |
| `batch_cost` | DECIMAL(10,2) | NULL | Actual cost per UOM |
| `stock_category` | VARCHAR(20) | DEFAULT 'Unrestricted' | Unrestricted / Quality Check / Blocked |
| `storage_location` | VARCHAR(50) | NOT NULL | Physical: Main Fridge, Dry Store, Freezer A, etc. |
| `disposed_qty` | DECIMAL(10,3) | DEFAULT 0 | Qty disposed / written off |
| `disposed_date` | DATE | NULL | Date of disposal |
| `disposal_reason` | VARCHAR(100) | NULL | Expired, Damaged, Quality Fail, Contamination |
| `created_at` | TIMESTAMP | AUTO | Record creation |
| `updated_at` | TIMESTAMP | AUTO ON UPDATE | Last modification |

**Stock category definitions:**

| stock_category | meaning | in available stock? | use case |
|---|---|---|---|
| Unrestricted | Cleared for production | **Yes** | Normal stock passed inspection |
| Quality Check | Pending QC hold | No | New delivery awaiting verification |
| Blocked | Not usable | No | Expired, damaged, recalled |

> **FIFO logic:** Available stock = `SUM(quantity_remaining) WHERE stock_category = 'Unrestricted' AND (expiry_date IS NULL OR expiry_date > TODAY)`. Consume earliest expiry first. Non-perishable (NULL expiry) consumed after all dated batches.

> **Disposal workflow:** (1) Set `stock_category = 'Blocked'`. (2) Record `disposed_qty`, `disposed_date`, `disposal_reason`. (3) Reduce `quantity_remaining`. Complete audit trail per batch.

**Example data (Fresh Salmon, Feb 7, 2026):**

| batch_code | qty recd | qty remain | received | expiry | category | location | disposed |
|---|---|---|---|---|---|---|---|
| B-SAL-0203-001 | 10.0 kg | 0.0 kg | Feb 3 | Feb 6 | Blocked | Main Fridge | 1.2 kg (expired) |
| B-SAL-0205-001 | 8.0 kg | 2.5 kg | Feb 5 | Feb 9 | Unrestricted | Main Fridge | — |
| B-SAL-0207-001 | 15.0 kg | 15.0 kg | Feb 7 | Feb 11 | Quality Check | Main Fridge | — |

Available stock = 2.5 kg only (Batch 003 in QC). Once QC passes → available = 17.5 kg.

---

### 3.3 `purchase_orders`

PO header. In-transit stock from open POs is deducted from net requirements.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `po_id` | INT / UUID | PK, AUTO | Unique PO identifier |
| `po_number` | VARCHAR(30) | UNIQUE, NOT NULL | e.g. "PO-2026-0042" |
| `supplier_id` | INT / UUID | FK → suppliers | Target supplier |
| `order_date` | DATE | NOT NULL | Date placed |
| `expected_delivery` | DATE | NOT NULL | Expected delivery |
| `actual_delivery` | DATE | NULL | Actual delivery (on receipt) |
| `status` | VARCHAR(20) | DEFAULT 'draft' | draft / submitted / confirmed / delivered / cancelled |
| `total_cost` | DECIMAL(12,2) | NULL | Sum of line item costs |
| `notes` | TEXT | NULL | Special instructions |
| `created_at` | TIMESTAMP | AUTO | Record creation |
| `updated_at` | TIMESTAMP | AUTO ON UPDATE | Last modification |

---

### 3.4 `po_line_items`

PO line items. On delivery, `received_qty` is recorded and a corresponding `inventory_batches` row is created.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `po_line_id` | INT / UUID | PK, AUTO | Unique line identifier |
| `po_id` | INT / UUID | FK → purchase_orders | Parent PO |
| `rm_id` | INT / UUID | FK → raw_materials | Which material |
| `ordered_qty` | DECIMAL(10,3) | NOT NULL | Qty ordered |
| `unit_cost` | DECIMAL(10,2) | NOT NULL | Agreed unit cost |
| `received_qty` | DECIMAL(10,3) | NULL | Actual qty received |
| `line_status` | VARCHAR(20) | DEFAULT 'ordered' | ordered / received / partial / cancelled |

> **In-transit stock:** `SUM(ordered_qty - COALESCE(received_qty, 0)) WHERE line_status IN ('ordered', 'partial') AND expected_delivery <= horizon end`.

---

## 4. Planning Tables

### 4.1 `forecast`

Weekly forecasts by product. Version-stamped — current forecast = latest `created_at` per (fg_id, week).

| Field | Type | Constraints | Description |
|---|---|---|---|
| `forecast_id` | INT / UUID | PK, AUTO | Unique row |
| `fg_id` | INT / UUID | FK → finished_goods | Product |
| `week_start_date` | DATE | NOT NULL | Monday of forecast week |
| `forecasted_qty` | INT | NOT NULL | Predicted units |
| `confidence_level` | VARCHAR(10) | NOT NULL | High / Medium / Low |
| `forecast_method` | VARCHAR(30) | NOT NULL | moving_average / trend_adjusted / manual_override |
| `is_manual_override` | BOOLEAN | DEFAULT FALSE | TRUE if user set |
| `created_at` | TIMESTAMP | AUTO | Version timestamp |
| `created_by` | VARCHAR(50) | NULL | system or user name |
| `notes` | TEXT | NULL | Override context |

---

### 4.2 `demand_events`

Events, holidays, and seasonal factors. Users select `start_date` and `end_date` separately.

> **v3 changes:** `start_date`/`end_date` as distinct fields. Added `demand_profile_id` FK for event-specific daily demand profiles.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `event_id` | INT / UUID | PK, AUTO | Unique event ID |
| `event_name` | VARCHAR(100) | NOT NULL | e.g. "Valentine's Day", "CNY Holiday" |
| `event_type` | VARCHAR(30) | NOT NULL | holiday / promotion / seasonal / closure / external |
| `start_date` | DATE | NOT NULL | First day of impact (user selects) |
| `end_date` | DATE | NOT NULL | Last day of impact (user selects) |
| `adjustment_factor` | DECIMAL(5,2) | NOT NULL | 1.20 = +20%, 0.70 = −30%, 0.00 = closed |
| `affected_fg_id` | INT / UUID | FK, NULL | NULL = all products. Specific = one product only. |
| `demand_profile_id` | INT / UUID | FK → demand_profiles, NULL | Override daily profile for this period. NULL = global. |
| `is_recurring` | BOOLEAN | DEFAULT FALSE | TRUE for annual events |
| `notes` | TEXT | NULL | Historical context |

**Example data:**

| event_name | type | start_date | end_date | factor | products | profile |
|---|---|---|---|---|---|---|
| Valentine's Day Week | holiday | 2026-02-10 | 2026-02-16 | 1.20 | All | PRF-HOLIDAY |
| CNY Holiday | holiday | 2026-01-28 | 2026-02-02 | 0.60 | All | PRF-CNY |
| Salmon 20% Off | promotion | 2026-02-17 | 2026-02-23 | 1.35 | PKB-SAL-REG | — (global) |
| Store Renovation | closure | 2026-03-01 | 2026-03-02 | 0.00 | All | — (closed) |
| Christmas Season | seasonal | 2026-12-20 | 2026-12-31 | 1.15 | All | PRF-XMAS |

---

### 4.3 `demand_profiles` (NEW in v3)

Daily demand distribution profiles (Mon–Sun %). Can be global default or linked to specific events/seasons.

> **Problem solved:** A single global daily profile doesn't work during CNY (closed days), Christmas (holiday phasing), or public holidays. This table allows different Mon–Sun distributions per event period.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `profile_id` | INT / UUID | PK, AUTO | Unique profile ID |
| `profile_code` | VARCHAR(30) | UNIQUE, NOT NULL | e.g. "PRF-GLOBAL", "PRF-CNY" |
| `profile_name` | VARCHAR(100) | NOT NULL | e.g. "CNY Week Pattern" |
| `mon_pct` | DECIMAL(5,2) | NOT NULL | Monday % of weekly total |
| `tue_pct` | DECIMAL(5,2) | NOT NULL | Tuesday % |
| `wed_pct` | DECIMAL(5,2) | NOT NULL | Wednesday % |
| `thu_pct` | DECIMAL(5,2) | NOT NULL | Thursday % |
| `fri_pct` | DECIMAL(5,2) | NOT NULL | Friday % |
| `sat_pct` | DECIMAL(5,2) | NOT NULL | Saturday % |
| `sun_pct` | DECIMAL(5,2) | NOT NULL | Sunday % |
| `description` | TEXT | NULL | When/why this profile applies |
| `is_active` | BOOLEAN | DEFAULT TRUE | FALSE disables |

> **Validation:** All 7 day percentages must sum to 100.00.

**Example profiles:**

| code | name | Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|---|---|---|---|---|---|---|---|---|
| PRF-GLOBAL | Normal Week | 10 | 10 | 12 | 14 | 18 | 20 | 16 |
| PRF-CNY | CNY Week | 0 | 0 | 5 | 10 | 20 | 30 | 35 |
| PRF-XMAS | Christmas | 8 | 8 | 10 | 12 | 20 | 22 | 20 |
| PRF-HOLIDAY | Public Holiday Wk | 5 | 18 | 18 | 18 | 18 | 18 | 5 |

**Profile resolution order:**
1. Check: is there an active `demand_event` covering this date with a `demand_profile_id`?
2. If yes → use the event's linked profile.
3. If no → use global default (PRF-GLOBAL).

---

### 4.4 `planning_parameters`

All configurable planning policies. Scoped: global → category → material.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `param_id` | INT / UUID | PK, AUTO | Unique row |
| `param_key` | VARCHAR(50) | NOT NULL | Parameter name |
| `param_value` | VARCHAR(200) | NOT NULL | Value (text, parsed by app) |
| `scope_type` | VARCHAR(20) | DEFAULT 'global' | global / category / material / product |
| `scope_id` | VARCHAR(50) | NULL | NULL if global; rm_id/fg_id/category if scoped |
| `description` | TEXT | NULL | Human-readable explanation |
| `updated_at` | TIMESTAMP | AUTO ON UPDATE | Last modification |

**Standard parameters:**

| param_key | value | scope | description |
|---|---|---|---|
| `safety_buffer_pct` | 20 | global | Default safety stock % |
| `safety_buffer_pct` | 30 | category: Protein | Higher for volatile proteins |
| `safety_buffer_pct` | 10 | category: Dry | Lower for shelf-stable |
| `forecast_method` | moving_average | global | Default algorithm |
| `forecast_lookback_weeks` | 4 | global | Weeks for moving average |
| `planning_horizon_weeks` | 12 | global | 4 detailed + 8 rough |
| `default_demand_profile_id` | PRF-GLOBAL | global | Ref to demand_profiles |
| `expiry_alert_days` | 2 | global | Flag items expiring within N days |
| `coverage_critical_days` | 1 | global | Below = CRITICAL (user-configurable) |
| `coverage_low_days` | 3 | global | Below = LOW (user-configurable) |
| `volatility_cv_threshold` | 0.25 | global | CV > 25% = high-volatility flag |

> **Scope resolution:** material-specific → category-specific → global.

---

### 4.5 `aop_targets` (NEW in v3.1)

Annual Operating Plan targets by product by period. Enables variance tracking of forecast vs budget and margin analysis at product and category level.

> **Granularity decision:** AOP is typically set monthly or quarterly by business owners. The system distributes monthly targets into weekly buckets using the active `demand_profile` percentages (same profiles used for coverage calculation), so weekly-level AOP vs forecast comparison is automatically consistent with the daily demand shape.

| Field | Type | Constraints | Description |
|---|---|---|---|
| `aop_id` | INT / UUID | PK, AUTO | Unique row identifier |
| `fg_id` | INT / UUID | FK → finished_goods, NULL | NULL = category-level target. Specific = product-level. |
| `category` | VARCHAR(50) | NULL | Used when fg_id is NULL for category-level targets (e.g. "Signature", "Vegetarian") |
| `period_type` | VARCHAR(10) | NOT NULL | monthly / quarterly / annual |
| `period_start` | DATE | NOT NULL | First day of the target period (e.g. 2026-01-01 for January) |
| `period_end` | DATE | NOT NULL | Last day of the target period (e.g. 2026-01-31) |
| `target_qty` | INT | NOT NULL | Target units to sell in this period |
| `target_revenue` | DECIMAL(12,2) | NOT NULL | Target revenue (can differ from qty × price due to promos/discounts) |
| `target_cogs` | DECIMAL(12,2) | NULL | Target cost of goods sold. If NULL, system calculates from BOM × supplier costs. |
| `target_margin_pct` | DECIMAL(5,2) | NULL | Target margin %. If NULL, derived as (revenue − COGS) ÷ revenue × 100. |
| `fiscal_year` | INT | NOT NULL | e.g. 2026 |
| `notes` | TEXT | NULL | Budget assumptions, e.g. "Assumes 2 new bowls launch Q2" |
| `created_at` | TIMESTAMP | AUTO | Record creation |
| `updated_at` | TIMESTAMP | AUTO ON UPDATE | Last modification |

> **Unique constraint:** `(fg_id, category, period_start)` — one target per product (or category) per period.

> **How COGS is calculated if not manually set:** The system explodes the BOM for the target product, multiplies each RM quantity (adjusted for yield) by the preferred supplier's current `unit_cost` from `rm_suppliers`, and sums the result. This gives a "standard cost" per bowl that can be multiplied by `target_qty` to get total COGS.

**Example data — Monthly AOP, Q1 2026:**

| product/category | period | target qty | target revenue | target COGS | target margin |
|---|---|---|---|---|---|
| Salmon Poke Bowl (Reg) | Jan 2026 | 1,100 | $17,490 | $8,745 | 50.0% |
| Salmon Poke Bowl (Reg) | Feb 2026 | 1,200 | $19,080 | $9,540 | 50.0% |
| Tuna Poke Bowl (Reg) | Jan 2026 | 860 | $14,534 | $7,850 | 46.0% |
| Tofu Poke Bowl (Reg) | Jan 2026 | 400 | $5,560 | $2,224 | 60.0% |
| Category: Signature | Jan 2026 | 2,500 | $40,750 | $20,375 | 50.0% |
| Category: Vegetarian | Jan 2026 | 500 | $6,950 | $2,780 | 60.0% |

> **Design note:** Product-level and category-level targets can coexist. Product-level targets are used for detailed variance. Category-level targets are for owners who set budgets at a higher level. The system should validate that product-level targets within a category sum to approximately the category target, and flag discrepancies.

---

## 5. Computed Views (Not Tables)

Generated on demand. Never persisted. All pull from source tables in Sections 2–4.

### 5.1 `v_rm_requirements` (BOM Explosion Output)

| Column | Source / Logic |
|---|---|
| `rm_id` / `rm_name` | BOM + raw_materials |
| `week_start_date` | From forecast |
| `gross_requirement` | `SUM(forecasted_qty × qty_per_unit ÷ yield_factor)` across all FGs |
| `safety_buffer` | `gross × (safety_buffer_pct / 100)` via scope resolution |
| `total_requirement` | gross + buffer |
| `available_stock` | `SUM(qty_remaining) WHERE stock_category = 'Unrestricted' AND not expired` |
| `in_transit_qty` | SUM open PO lines expected within horizon |
| `net_requirement` | `MAX(0, total - available - in_transit)` |

---

### 5.2 `v_coverage_status`

Coverage days using active daily demand profile (global or event-specific).

| Column | Source / Logic |
|---|---|
| `rm_id` / `rm_name` | raw_materials |
| `available_stock` | SUM Unrestricted, non-expired batches |
| `weekly_requirement` | From v_rm_requirements |
| `daily_usage_today` | `weekly_req × (active profile day% / 100)` |
| `coverage_days` | Iterative: step through days using profile until stock exhausted |
| `lead_time_days` | rm_suppliers (preferred) |
| `status` | CRITICAL / LOW / OK per planning_parameters thresholds |
| `earliest_expiry` | MIN(expiry_date) from Unrestricted batches |

> **Thresholds are user-configurable:** `coverage_critical_days` and `coverage_low_days` in planning_parameters. Defaults: 1 and 3 days. Can be scoped per category.

---

### 5.3 `v_order_recommendations`

| Column | Source / Logic |
|---|---|
| `supplier_id` / `name` | rm_suppliers (preferred) |
| `rm_id` / `rm_name` | raw_materials |
| `net_requirement` | v_rm_requirements |
| `raw_order_qty` | net_req rounded up to order_increment |
| `final_order_qty` | `MAX(raw_order_qty, min_order_qty)` |
| `unit_cost` | rm_suppliers (current, preferred) |
| `line_total` | final_order_qty × unit_cost |
| `order_by_date` | week_start − lead_time_days |
| `urgency` | URGENT if order_by_date ≤ TODAY, PLAN if within 3d, FUTURE otherwise |

---

### 5.4 `v_expiry_alerts`

> **v3 addition:** Includes disposed_qty/date/reason. Complete waste lifecycle: alert → action → disposal record.

| Column | Source / Logic |
|---|---|
| `batch_id` / `batch_code` | inventory_batches |
| `rm_name` | raw_materials |
| `quantity_remaining` | inventory_batches |
| `expiry_date` | inventory_batches |
| `days_until_expiry` | expiry_date − TODAY |
| `projected_usage` | SUM profiled daily demand from TODAY to expiry |
| `will_consume_before_expiry` | TRUE if projected_usage ≥ qty_remaining |
| `waste_risk_qty` | `MAX(0, qty_remaining - projected_usage)` |
| `disposed_qty` | inventory_batches.disposed_qty (actual waste recorded) |
| `disposed_date` | inventory_batches.disposed_date |
| `disposal_reason` | inventory_batches.disposal_reason |
| `recommended_action` | Use in special, discount, donate, or dispose |

---

### 5.5 `v_forecast_accuracy`

| Column | Source / Logic |
|---|---|
| `fg_id` / `fg_name` | finished_goods |
| `week_start_date` | Historical week |
| `forecasted_qty` | Earliest forecast for this (fg_id, week) |
| `actual_qty` | sales_history.quantity_sold |
| `absolute_error` | `ABS(forecast - actual)` |
| `pct_error` | `absolute_error / actual × 100` |
| `bias` | `forecast - actual` (+ = over, − = under) |
| `mape_4wk` | Rolling 4-week MAPE |
| `event_id` | From sales_history — shows if event influenced this week |

---

### 5.6 `v_inventory_report` (NEW — SAP MB52 Style)

Real-time inventory position by material, batch, stock category, location, and valuation.

| Column | Source / Logic |
|---|---|
| `rm_id` / `rm_sku` / `rm_name` | raw_materials |
| `category` / `sub_category` | raw_materials |
| `batch_code` | inventory_batches |
| `stock_category` | inventory_batches (Unrestricted / QC / Blocked) |
| `storage_location` | inventory_batches |
| `quantity_remaining` | inventory_batches |
| `unit_of_measure` | raw_materials |
| `batch_cost` | inventory_batches |
| `batch_value` | qty_remaining × batch_cost |
| `received_date` | inventory_batches |
| `expiry_date` | inventory_batches |
| `days_to_expiry` | expiry_date − TODAY |
| `aging_bucket` | 0–7d / 8–14d / 15–30d / 30+d (from received_date) |
| `supplier_name` | suppliers (via supplier_id) |
| `po_number` | purchase_orders (via po_line_id) |

**Summary aggregations:** by material (Unrestricted/QC/Blocked totals), by storage location, by stock category, by aging bucket.

---

### 5.7 `v_demand_volatility` (NEW in v3)

CV and StdDev at FG level + derived RM level. Auto-flags high-volatility items.

> **Why both levels:** Demand originates at FG, procurement at RM. An RM across multiple FGs may have different aggregate volatility due to portfolio effects.

**FG-level columns:**

| Column | Source / Logic |
|---|---|
| `fg_id` / `fg_name` | finished_goods |
| `lookback_weeks` | 8–12 weeks from sales_history |
| `avg_weekly_sales` | MEAN(quantity_sold) |
| `stddev_weekly_sales` | STDDEV(quantity_sold) |
| `cv` | stddev ÷ avg (dimensionless) |
| `volatility_flag` | HIGH if cv > volatility_cv_threshold, else NORMAL |
| `trend_direction` | Increasing / Stable / Decreasing (linear regression slope) |

**RM-level derived columns:**

| Column | Source / Logic |
|---|---|
| `rm_id` / `rm_name` | raw_materials |
| `contributing_fgs` | FGs using this RM (from BOM) |
| `avg_weekly_usage` | SUM(avg_sales × qty_per_unit ÷ yield) across FGs |
| `stddev_weekly_usage` | Derived from FG variances + BOM (portfolio effect) |
| `cv` | stddev ÷ avg for aggregated RM demand |
| `volatility_flag` | HIGH / NORMAL |
| `recommended_buffer_pct` | If HIGH: suggest `MAX(current_buffer, cv × 100)`. Planner accepts/overrides. |

**Example output:**

| level | item | avg/wk | stddev | CV | flag | buffer now | suggested |
|---|---|---|---|---|---|---|---|
| FG | Salmon Poke Bowl | 275 | 18.3 | 0.07 | NORMAL | — | — |
| FG | Spicy Salmon Bowl | 162 | 41.5 | 0.26 | HIGH | — | — |
| RM | Fresh Salmon (agg) | 92.4 kg | 14.8 | 0.16 | NORMAL | 30% | 30% (OK) |
| RM | Avocado (agg) | 34.0 kg | 9.2 | 0.27 | HIGH | 20% | 27% (increase) |

> **Auto-flag action:** Dashboard surfaces: "Avocado CV=0.27. Buffer is 20%. Consider 27%." Planner accepts (updates planning_parameters) or dismisses.

---

### 5.8 `v_inventory_history` (NEW in v3)

Weekly inventory snapshots for aging and waste trend analysis. Reconstructed from inventory_batches data.

| Column | Source / Logic |
|---|---|
| `rm_id` / `rm_name` | raw_materials |
| `week_start_date` | Snapshot week |
| `active_stock_qty` | Unrestricted, non-expired as of week end |
| `active_stock_value` | qty × weighted avg batch_cost |
| `expiring_stock_qty` | Unrestricted, expiring within 7 days of week end |
| `expired_blocked_qty` | Blocked stock as of week end |
| `disposed_qty_this_week` | SUM disposed_qty where disposed_date in this week |
| `disposed_value_this_week` | disposed_qty × batch_cost |
| `total_batches_active` | COUNT Unrestricted batches with qty > 0 |
| `oldest_batch_age_days` | MAX(week_end − received_date) for active batches |

**Example (Fresh Salmon, last 4 weeks):**

| week | active | expiring | blocked | disposed | value | batches |
|---|---|---|---|---|---|---|
| Jan 13–19 | 12.5 kg | 3.0 kg | 0 kg | 0.8 kg | $22.80 | 3 |
| Jan 20–26 | 8.2 kg | 2.1 kg | 0.8 kg | 0.8 kg | $22.80 | 2 |
| Jan 27–Feb 2 | 14.8 kg | 4.5 kg | 0 kg | 1.0 kg | $28.50 | 3 |
| Feb 3–9 | 17.5 kg | 2.5 kg | 1.2 kg | 1.2 kg | $34.20 | 2 |

---

### 5.9 `v_product_margin` (NEW in v3.1)

Real-time unit-level and aggregate margin analysis by product and category. Derives COGS from BOM explosion × current supplier costs — no manual cost entry needed.

> **Why this matters for SME owners:** Most poke bowl operators know their selling price but have only a rough sense of ingredient cost per bowl. This view gives exact, current margins that automatically reflect supplier price changes, recipe modifications, and yield adjustments.

**Unit-level columns (per product):**

| Column | Source / Logic |
|---|---|
| `fg_id` / `fg_sku` / `fg_name` | finished_goods |
| `category` | finished_goods.category |
| `selling_price` | finished_goods.selling_price |
| `unit_cogs` | SUM across BOM lines: `(qty_per_unit ÷ yield_factor) × rm_suppliers.unit_cost` (preferred, current) |
| `unit_margin` | selling_price − unit_cogs |
| `margin_pct` | (unit_margin ÷ selling_price) × 100 |
| `cogs_breakdown` | Itemised: each RM's cost contribution (for drill-down) |
| `top_cost_driver` | RM with highest cost contribution in this product's BOM |
| `cost_change_flag` | TRUE if any RM supplier cost changed in last 30 days (alerts to margin shift) |

**Category-level aggregation:**

| Column | Source / Logic |
|---|---|
| `category` | finished_goods.category |
| `avg_margin_pct` | Weighted average margin across products in category (weighted by forecast qty) |
| `product_count` | Number of active products in category |
| `lowest_margin_product` | Product with lowest margin_pct in category |
| `highest_margin_product` | Product with highest margin_pct in category |

**Example output:**

| product | price | COGS/unit | margin | margin % | top cost driver | cost changed? |
|---|---|---|---|---|---|---|
| Salmon Poke Bowl (Reg) | $15.90 | $7.95 | $7.95 | 50.0% | Fresh Salmon ($5.01) | No |
| Salmon Poke Bowl (Lrg) | $19.90 | $10.62 | $9.28 | 46.6% | Fresh Salmon ($6.68) | No |
| Tuna Poke Bowl (Reg) | $16.90 | $9.12 | $7.78 | 46.0% | Fresh Tuna ($5.65) | Yes ⚠️ |
| Tofu Poke Bowl (Reg) | $13.90 | $5.56 | $8.34 | 60.0% | Avocado ($0.60) | No |
| Spicy Salmon Bowl (Reg) | $16.90 | $8.83 | $8.07 | 47.8% | Fresh Salmon ($5.01) | No |

| category | avg margin % | # products | lowest | highest |
|---|---|---|---|---|
| Signature | 48.2% | 4 | Tuna Poke (46.0%) | Salmon Poke Reg (50.0%) |
| Vegetarian | 60.0% | 1 | Tofu Poke (60.0%) | Tofu Poke (60.0%) |

> **Supplier cost change alert:** When `rm_suppliers` pricing is updated (new `effective_from` row), margins recalculate automatically. The `cost_change_flag` alerts the owner that margins have shifted even if selling price hasn't changed.

---

### 5.10 `v_aop_vs_forecast` (NEW in v3.1)

Compares AOP targets against latest forecast (and actuals where available) at product and category level. Covers quantity, revenue, COGS, and margin variances.

| Column | Source / Logic |
|---|---|
| `fg_id` / `fg_name` (or `category`) | aop_targets |
| `period_start` / `period_end` | aop_targets |
| `target_qty` | aop_targets.target_qty |
| `forecast_qty` | SUM latest forecast rows within AOP period |
| `actual_qty` | SUM sales_history for completed weeks within period (NULL for future) |
| `qty_variance` | forecast_qty − target_qty (or actual − target for completed periods) |
| `qty_variance_pct` | qty_variance ÷ target_qty × 100 |
| `target_revenue` | aop_targets.target_revenue |
| `forecast_revenue` | forecast_qty × selling_price |
| `actual_revenue` | actual_qty × selling_price (completed weeks) |
| `revenue_variance_pct` | (forecast_revenue − target_revenue) ÷ target_revenue × 100 |
| `target_cogs` | aop_targets.target_cogs (or BOM-derived if NULL) |
| `forecast_cogs` | forecast_qty × unit_cogs (from v_product_margin) |
| `target_margin_pct` | From aop_targets (or derived) |
| `forecast_margin_pct` | (forecast_revenue − forecast_cogs) ÷ forecast_revenue × 100 |
| `margin_variance_pp` | forecast_margin_pct − target_margin_pct (percentage points) |
| `status` | On Track / At Risk / Behind (see below) |
| `ytd_actual_qty` | Cumulative actual from fiscal year start to latest completed week |
| `ytd_target_qty` | Cumulative target from fiscal year start to latest completed week |
| `ytd_attainment_pct` | ytd_actual_qty ÷ ytd_target_qty × 100 |

**Status logic:**

| Status | Condition |
|---|---|
| ✅ On Track | qty_variance_pct ≥ −5% AND margin_variance ≥ −2pp |
| ⚠️ At Risk | qty_variance between −5% and −15% OR margin_variance between −2pp and −5pp |
| 🔴 Behind | qty_variance < −15% OR margin_variance < −5pp |

**Example — February 2026:**

| product | target qty | forecast qty | variance | target margin | forecast margin | margin var | status |
|---|---|---|---|---|---|---|---|
| Salmon Poke (Reg) | 1,200 | 1,290 | +7.5% | 50.0% | 50.0% | 0pp | ✅ On Track |
| Tuna Poke (Reg) | 900 | 860 | −4.4% | 46.0% | 43.8% | −2.2pp | ⚠️ At Risk |
| Tofu Poke (Reg) | 420 | 440 | +4.8% | 60.0% | 60.0% | 0pp | ✅ On Track |
| Spicy Salmon (Reg) | 680 | 720 | +5.9% | 47.8% | 47.8% | 0pp | ✅ On Track |

> **Tuna At Risk explanation:** Volume is close to target (−4.4%), but margin dropped 2.2pp because tuna supplier cost increased (flagged in `v_product_margin.cost_change_flag`). Owner can see both volume and margin pressure in one view.

> **Weekly AOP distribution:** Monthly targets are distributed into weekly buckets using active `demand_profile` percentages, so Valentine's week isn't flagged "behind" vs a flat monthly ÷ 4 target.

---

## 6. Calculation Logic Framework

Eight core processes with inputs, outputs, sequence, and dependencies.

### 6.1 Process 1: Forecast Generation

**Trigger:** Weekly (Monday) or on-demand.
**Inputs:** `sales_history`, `demand_events`, `demand_profiles`, `planning_parameters`.

**Steps:**
1. For each active FG, retrieve last N weeks of sales (N = `forecast_lookback_weeks`).
2. Base forecast = `SUM(qty_sold) ÷ N` (moving average default).
3. Check `demand_events` for overlapping events. Multiply base by `adjustment_factor(s)`.
4. Confidence: High (8+ weeks stable, no events), Medium (4–7 or event-adjusted), Low (<4 or override).
5. Insert new forecast rows. Previous rows preserved for accuracy analysis.

**Worked example — Salmon Poke, Week 7 (Feb 10–16):**
- 4-week sales: 260, 255, 270, 285. Average = 267.5 → 268.
- Valentine's event factor 1.20: 268 × 1.20 = **322 bowls**. Confidence: Medium.

---

### 6.2 Process 2: BOM Explosion

**Trigger:** After forecast generation or BOM/forecast changes.
**Inputs:** Current forecast, `bom` (current recipes), `planning_parameters` (safety_buffer_pct).

**Steps:**
1. Get latest forecast per active FG per week.
2. Look up current BOM (`effective_to IS NULL`, `is_optional = FALSE`).
3. Per line: `gross = forecasted_qty × quantity_per_unit ÷ yield_factor`.
4. Aggregate per RM across all FGs.
5. Apply scoped safety buffer: `total = gross × (1 + buffer/100)`.

**Worked example — Fresh Salmon, Week 7:**
- Salmon Poke: 322 × 0.150 ÷ 0.85 = 56.8 kg. Spicy Salmon: 180 × 0.150 ÷ 0.85 = 31.8 kg.
- Gross: 88.6 kg. Protein buffer 30%: 88.6 × 1.30 = **115.2 kg total**.

---

### 6.3 Process 3: Net Requirements

**Formula:** `Net Requirement = MAX(0, Total Requirement − Available Stock − In-Transit Stock)`

- **Available:** `SUM(qty_remaining) WHERE stock_category = 'Unrestricted' AND not expired`.
- **In-Transit:** Open PO lines expected within horizon.

**Example:** Fresh Salmon Wk7: 115.2 − 17.5 (Unrestricted) − 0 (no POs) = **97.7 kg**.

---

### 6.4 Process 4: Coverage & Status Assessment

**Trigger:** Real-time, whenever dashboard is viewed.

**Steps:**
1. Determine active demand profile (event-linked or global default).
2. Get today's day%. Step through future days subtracting profiled demand until stock = 0.
3. Compare `coverage_days` to thresholds.

> **Thresholds are USER-CONFIGURABLE** — stored in `planning_parameters`, not hardcoded.

| Status | Parameter | Default | Configurable? | Scope |
|---|---|---|---|---|
| CRITICAL | `coverage_critical_days` | 1 day | Yes | Global or per-category |
| LOW | `coverage_low_days` | 3 days | Yes | Global or per-category |
| OK | above LOW threshold | — | — | — |
| EXPIRING | `expiry_alert_days` | 2 days | Yes | Global or per-category |

Example: Protein `CRITICAL = 0.5 days` (tighter), Dry `CRITICAL = 2 days` (relaxed).

---

### 6.5 Process 5: Order Recommendations

1. Net requirement from Process 3.
2. Preferred supplier from `rm_suppliers`.
3. Round up to `order_increment`.
4. Enforce `min_order_qty`.
5. `order_by_date = week_start − lead_time_days`. Flag urgency.
6. Group by supplier for consolidated POs.

---

### 6.6 Process 6: Expiry Risk Detection

1. Query Unrestricted batches expiring within `expiry_alert_days`.
2. Calculate projected consumption using active demand profile.
3. If consumption < remaining → flag `waste_risk_qty`.
4. Recommend action (use in special, discount, donate, dispose).

> **Disposal recording:** User updates `inventory_batches`: `stock_category = 'Blocked'`, record `disposed_qty/date/reason`, reduce `quantity_remaining`. Feeds `v_expiry_alerts` + `v_inventory_history`.

---

### 6.7 Process 7: Demand Volatility Analysis (NEW in v3)

**Trigger:** Weekly (after forecast) or on-demand.
**Inputs:** `sales_history` (8–12 weeks), `bom`, `planning_parameters`.

**FG-level:**
1. Retrieve 8–12 weeks sales per active FG.
2. Calculate mean and stddev.
3. CV = stddev ÷ mean. Flag HIGH if > `volatility_cv_threshold` (default 0.25).
4. Trend = linear regression slope.

**RM-level derived:**
5. For each RM, aggregate weekly usage across all contributing FGs via BOM.
6. Compute aggregated mean, stddev, CV.
7. If HIGH, suggest `buffer = MAX(current_buffer, CV × 100)`. Surface recommendation.

**Example:** Avocado CV=0.27, current buffer=20%. System suggests 27%. Planner accepts or dismisses.

---

### 6.8 Process 8: AOP Variance & Margin Analysis (NEW in v3.1)

**Trigger:** Weekly (after forecast generation), monthly (for period close), or on-demand.
**Inputs:** `aop_targets`, latest `forecast`, `sales_history` (actuals), `bom`, `rm_suppliers`, `finished_goods`.

**Steps:**

1. **Calculate unit COGS** for each active product: explode current BOM, apply yield factors, multiply by preferred supplier's current `unit_cost` from `rm_suppliers`. This is the live standard cost.
2. **Build margin view** (`v_product_margin`): selling_price − unit_cogs = margin. Flag any products where supplier costs changed in last 30 days.
3. **Retrieve AOP targets** for the current period from `aop_targets`.
4. **Distribute monthly AOP into weekly buckets** using active `demand_profile` percentages if weekly comparison is needed.
5. **Compare forecast vs AOP**: for each product/category, calculate qty variance, revenue variance, COGS variance, and margin variance.
6. **Overlay actuals** for completed weeks: replace forecast with actual sales data where available, giving a blended actual + forecast view for the remainder of the period.
7. **Calculate YTD attainment**: cumulative actuals from fiscal year start vs cumulative AOP targets.
8. **Assign status flags**: On Track / At Risk / Behind based on configurable thresholds.

**Worked example — Tuna Poke Bowl, February 2026:**
- AOP target: 900 bowls, $16.90 price, 46.0% margin target.
- Latest forecast: 860 bowls (−4.4% vs target).
- Unit COGS at AOP time: $9.13. Current unit COGS: $9.50 (tuna cost increased from $32.00 to $33.50/kg).
- Target margin: 46.0%. Current forecast margin: ($16.90 − $9.50) ÷ $16.90 = 43.8%.
- Margin variance: −2.2 percentage points. Status: **⚠️ At Risk**.
- Owner action options: absorb cost, renegotiate with supplier, adjust selling price, or substitute ingredient.

---

## 7. Weekly Planning Cycle

### 7.1 Monday Planning Routine

| # | Action | Detail |
|---|---|---|
| 1 | Record actuals | Enter previous week sales. System auto-maps `event_id`. |
| 2 | Update inventory | Stock count. Move QC → Unrestricted after inspection. Record disposals. |
| 3 | Receive POs | Update receipts, create `inventory_batches` (default QC if process exists). |
| 4 | Run forecast | Process 1 + Process 7 (volatility). New rows inserted. |
| 5 | Review & override | Review forecasts. Manual overrides = new rows with `is_manual_override = TRUE`. |
| 6 | Generate requirements | Processes 2–6 compute all views automatically. |
| 7 | Place orders | Review recommendations. Approve → create POs. |

### 7.2 Daily Monitoring

- Check `v_expiry_alerts`. Record disposals.
- Update batches on receipts or significant usage.
- Review `v_coverage_status` for CRITICAL items.
- Emergency orders if needed.

### 7.3 Planning Horizon

| Tier | Weeks | Granularity | Purpose |
|---|---|---|---|
| Detailed | 1–4 | Full BOM explosion, profiled coverage, PO generation | Active procurement |
| Rough | 5–12 | Aggregate forecast only | Capacity alerts, budget planning |

---

## 8. Data Entry Requirements

### 8.1 One-Time Setup

| Data Set | Table(s) | What to Prepare |
|---|---|---|
| Menu items | `finished_goods` | All bowls with SKUs, categories, sizes, prices. |
| Ingredients | `raw_materials` | All ingredients, UOM, storage, shelf life (months), perishable flag. |
| Suppliers | `suppliers` + `rm_suppliers` | Directory + material links with cost, lead time, MOQ. |
| Recipes | `bom` | Per bowl: ingredients, net qty, yield factor. |
| Initial stock | `inventory_batches` | Full count by batch with expiry, stock category, location. |
| Historical sales | `sales_history` | Min 4 weeks (ideally 12+) weekly sales per product. |
| Events | `demand_events` | Holidays/promos for 12 weeks with start/end dates and factors. |
| Demand profiles | `demand_profiles` | Global default + seasonal profiles (CNY, Christmas, etc.). |
| Parameters | `planning_parameters` | Buffers, thresholds, forecast method, volatility threshold. |
| AOP targets | `aop_targets` | Annual/monthly targets by product or category — qty, revenue, margin. |

### 8.2 Ongoing Weekly Data Entry

| Task | Frequency | Effort | Source |
|---|---|---|---|
| Record sales actuals | Weekly (Mon) | 5–15 min | POS export / manual |
| Update inventory | Weekly; daily perishables | 10–20 min | Physical count |
| Record PO receipts + QC | Per delivery | 2–5 min | Delivery note |
| Record disposals | As they occur | 1–2 min/batch | Kitchen team |
| Forecast overrides | As needed | 5 min | Manager |
| Update events | As known | 2 min/event | Marketing |
| Recipe changes | As needed | 5 min/change | Kitchen team |
| AOP target updates | Monthly/quarterly | 10 min | Owner/finance |

> **Est. weekly maintenance:** 25–45 min for a single-outlet operation.

---

## 9. Dashboard Output Framework

Ten primary dashboard views consuming computed views from Section 5.

### 9.1 Ingredient Coverage Dashboard
**Source:** `v_coverage_status` + `v_rm_requirements`
Stock levels, requirements, coverage days, status. Sort by critical first.

### 9.2 Purchase Order Recommendations
**Source:** `v_order_recommendations`
Grouped by supplier, urgency, order-by dates, cost. Actions: approve PO, adjust, dismiss.

### 9.3 Expiry & Waste Dashboard
**Source:** `v_expiry_alerts` + `v_inventory_history`
At-risk batches, disposal recording, weekly waste trend charts.

### 9.4 Inventory Report (MB52 Style)
**Source:** `v_inventory_report`
Full position by material/batch/category/location. Filterable, exportable, aging buckets.

### 9.5 Forecast Overview
**Source:** `forecast` + `demand_events`
12-week horizon, event overlays, inline override, confidence indicators.

### 9.6 Forecast Accuracy Report
**Source:** `v_forecast_accuracy`
Rolling MAPE, bias by product, event-correlated accuracy.

### 9.7 Demand Volatility Dashboard
**Source:** `v_demand_volatility`
FG + RM level CV/StdDev, auto-flags, buffer recommendations, trend direction.

### 9.8 Inventory History & Aging Trends
**Source:** `v_inventory_history`
Weekly active/expiring/expired/disposed trends per material. Waste KPIs.

### 9.9 Product Margin Analysis (NEW in v3.1)
**Source:** `v_product_margin`
Unit-level COGS breakdown, margin % by product and category. Supplier cost change alerts. Drill-down into which ingredient drives cost. Enables pricing decisions and menu engineering (promote high-margin items, rework low-margin recipes).

### 9.10 AOP Tracker (NEW in v3.1)
**Source:** `v_aop_vs_forecast`
Monthly/quarterly AOP vs forecast/actual variance. Qty, revenue, COGS, and margin dimensions. YTD attainment tracking. Status traffic lights. Category-level roll-up for owners who set budgets at segment level.

---

## 10. Implementation Roadmap

| Phase | Milestone | Deliverables | Dependencies |
|---|---|---|---|
| 1 | Schema & Data | Create 14 tables. Load master data, initial inventory (batch/category/location), historical sales, events, profiles, AOP targets. | Data templates. Recipe sign-off. Budget sign-off. |
| 2 | Core Logic | Forecast (P1), BOM explosion (P2), net requirements (P3). Profile resolution. Views: `v_rm_requirements`, `v_forecast_accuracy`. | Phase 1 validated. |
| 3 | Operations | Coverage (P4), orders (P5), expiry (P6), volatility (P7), AOP & margin (P8). PO workflow. Disposal recording. All remaining views incl. `v_product_margin`, `v_aop_vs_forecast`. | Phase 2 validated. |
| 4 | Dashboard & UX | 10 dashboards incl. margin analysis and AOP tracker. MB52 report. Forecast override UI. Weekly planning workflow. | Phase 3 views correct. |
| 5 | Tuning | 4+ weeks live. Measure accuracy. Tune buffers via volatility. Validate yields. Adjust profiles. | 4 weeks live data. |
| 6 | Integrations | POS API auto-import. Barcode/scale receiving. Multi-outlet. | Stable Phase 5. |

---

*End of Document*
