# Velorize — Data Requirements for Onboarding

> **Purpose:** This document tells you exactly what data Velorize needs from your business to go live. Use it to prepare your data before your first setup session.

---

## Summary: What You Need to Prepare

| Priority | Dataset | Required? | Where to get it |
|---|---|---|---|
| 1 | **Finished Goods** (your menu / product list) | Required | Your menu, POS system |
| 2 | **Raw Materials** (your ingredients) | Required | Your purchasing records |
| 3 | **Suppliers** | Required | Your supplier contacts |
| 4 | **Supplier Pricing & Lead Times** | Required | Purchase invoices, agreements |
| 5 | **Bill of Materials / Recipes** | Required | Kitchen recipe cards |
| 6 | **Current Inventory** (stock on hand) | Required | Stock count sheet |
| 7 | **Sales History** (past 3–6 months) | Required | POS export or daily sales records |
| 8 | **Open Purchase Orders** (GIT) | Recommended | PO register or WhatsApp orders |
| 9 | **Annual Targets (AOP)** | Optional | Business plan, budget |
| 10 | **Promotions & Holidays Calendar** | Optional | Marketing plan |

---

## Dataset 1 — Finished Goods (Your Products / Menu)

**What it is:** Every product you sell that affects ingredient demand. Each product needs its own row — if you sell a Regular and Large size, those are two separate rows.

**Why it matters:** Velorize uses this to link sales to ingredient consumption via your recipes (BOM).

### Fields required

| Field | Description | Example | Rules |
|---|---|---|---|
| `fg_sku` | Your unique product code | `FG-SAL-REG` | No spaces, max 30 chars, must be unique |
| `fg_name` | Product name | `Salmon Poke Bowl` | Max 100 chars |
| `category` | Product group | `Signature`, `Vegetarian`, `Seasonal` | Free text, max 50 chars |
| `size` | Size variant | `Regular`, `Large`, `Mini` | Defaults to "Regular" if you only have one size |
| `selling_price` | Price (RM) | `22.90` | 2 decimal places |
| `is_active` | Currently selling? | `Yes` / `No` | Items set to "No" are hidden from reports |

### Sample data (poke bowl example)

| fg_sku | fg_name | category | size | selling_price | is_active |
|---|---|---|---|---|---|
| FG-SAL-REG | Salmon Poke Bowl | Signature | Regular | 22.90 | Yes |
| FG-TUN-REG | Tuna Poke Bowl | Signature | Regular | 24.90 | Yes |
| FG-TOF-REG | Tofu Poke Bowl | Vegetarian | Regular | 18.90 | Yes |
| FG-CHK-REG | Chicken Teriyaki Bowl | Signature | Regular | 19.90 | Yes |

### Questions to answer before filling this in
- Do you have product codes already? (from POS or Excel)
- Do you have size variants? (Regular / Large)
- Which products are seasonal / limited time?

---

## Dataset 2 — Raw Materials (Your Ingredients)

**What it is:** Every ingredient you purchase from a supplier. Each ingredient is one row.

**Why it matters:** This is the core entity Velorize tracks. Coverage, stock levels, PO recommendations — all linked to raw material IDs.

### Fields required

| Field | Description | Example | Rules |
|---|---|---|---|
| `rm_sku` | Your ingredient code | `RM-SAL-001` | No spaces, max 30 chars, must be unique |
| `rm_name` | Ingredient name | `Norwegian Salmon Fillet` | Max 100 chars, be specific |
| `category` | Ingredient group | `Protein`, `Base`, `Topping`, `Sauce`, `Garnish` | Max 50 chars — used for filtering in Coverage Matrix |
| `sub_category` | Sub-group | `Fish`, `Poultry`, `Plant` | Optional |
| `unit_of_measure` | How you measure it | `kg`, `pcs`, `liters`, `g`, `bottles` | Max 20 chars — be consistent |
| `is_perishable` | Does it expire? | `Yes` / `No` | Drives expiry risk alerts |
| `default_shelf_life_months` | How long it lasts from receipt | `1`, `2`, `6` | Used for expiry risk calculations. Leave blank for non-perishable |
| `storage_type` | Where it's stored | `Chilled`, `Frozen`, `Dry`, `Ambient` | Used for storage location grouping |

### Sample data (poke bowl example)

| rm_sku | rm_name | category | sub_category | unit_of_measure | is_perishable | shelf_life_months | storage_type |
|---|---|---|---|---|---|---|---|
| RM-SAL-001 | Norwegian Salmon Fillet | Protein | Fish | kg | Yes | 1 | Chilled |
| RM-TUN-001 | Yellowfin Tuna Loin | Protein | Fish | kg | Yes | 1 | Frozen |
| RM-CHK-001 | Chicken Breast | Protein | Poultry | kg | Yes | 6 | Frozen |
| RM-TOF-001 | Firm Tofu Block | Protein | Plant | kg | Yes | 2 | Chilled |
| RM-RIC-001 | Japanese Sushi Rice | Base | — | kg | No | — | Dry |
| RM-AVO-001 | Hass Avocado | Topping | — | pcs | Yes | 0 | Chilled |
| RM-SOY-001 | Soy Sauce (Kikkoman) | Sauce | — | liters | No | — | Ambient |
| RM-SES-001 | Sesame Seeds | Garnish | — | kg | No | — | Dry |

### Tips
- Be specific with names (e.g. "Norwegian Salmon Fillet" not just "Salmon") — you may have multiple salmon SKUs later
- Unit of measure must match your recipe quantities. If your recipe says "200g rice per bowl", use `g` or convert to `kg` consistently
- Shelf life in months: salmon = 1 month chilled, chicken breast frozen = 6 months, avocado = days not months (use `0` for sub-1-month items)

---

## Dataset 3 — Suppliers

**What it is:** The companies or vendors you buy ingredients from.

### Fields required

| Field | Description | Example | Rules |
|---|---|---|---|
| `supplier_code` | Your internal supplier code | `SUP-OCN` | No spaces, must be unique |
| `supplier_name` | Company name | `Ocean Fresh Seafood Sdn Bhd` | Max 100 chars |
| `contact_person` | Your main contact | `Ahmad Razak` | Optional but recommended |
| `phone` | Contact number | `+60-12-345-6789` | Optional |
| `email` | Contact email | `ahmad@oceanfresh.my` | Optional |
| `payment_terms` | Payment agreement | `Net 30`, `COD`, `Net 14` | Optional |
| `delivery_days` | Days they deliver | `Mon, Wed, Fri`, `Daily` | Optional — helps PO scheduling |

### Sample data

| supplier_code | supplier_name | contact_person | phone | payment_terms | delivery_days |
|---|---|---|---|---|---|
| SUP-OCN | Ocean Fresh Seafood Sdn Bhd | Ahmad Razak | +60-12-345-6789 | Net 30 | Mon, Wed, Fri |
| SUP-GRN | Green Valley Produce | Mei Ling Tan | +60-16-789-0123 | Net 14 | Daily |
| SUP-ADG | Asia Dry Goods Trading | Raj Kumar | +60-11-222-3344 | Net 45 | Tue, Thu |

---

## Dataset 4 — Supplier Pricing & Lead Times

**What it is:** For each ingredient-supplier pair, the price you pay, the minimum order, and how long delivery takes.

**Why it matters:** Lead time directly drives when Velorize recommends you reorder. If salmon takes 2 days to arrive, you need to order before you run out by at least 2 days.

### Fields required

| Field | Description | Example | Rules |
|---|---|---|---|
| `rm_sku` | Which ingredient | `RM-SAL-001` | Must match a Raw Material code |
| `supplier_code` | Which supplier | `SUP-OCN` | Must match a Supplier code |
| `unit_cost` | Price per unit (RM) | `48.00` | Cost per kg / pcs / liter etc. |
| `lead_time_days` | Days from order to delivery | `2` | Business days — be realistic |
| `min_order_qty` | Smallest quantity you can order | `5.00` | In same unit as the ingredient |
| `order_increment` | Must order in multiples of | `1.00` | e.g. if you must order in 5kg bags, put `5` |
| `is_preferred` | Is this your main supplier for this item? | `Yes` / `No` | Drives default PO recommendations |

### Sample data

| rm_sku | supplier_code | unit_cost (RM) | lead_time_days | min_order_qty | order_increment | is_preferred |
|---|---|---|---|---|---|---|
| RM-SAL-001 | SUP-OCN | 48.00 | 2 | 5.00 | 1.00 | Yes |
| RM-TUN-001 | SUP-OCN | 62.00 | 3 | 3.00 | 1.00 | Yes |
| RM-CHK-001 | SUP-OCN | 14.00 | 2 | 5.00 | 2.50 | Yes |
| RM-TOF-001 | SUP-GRN | 6.50 | 1 | 5.00 | — | Yes |
| RM-AVO-001 | SUP-GRN | 4.50 | 1 | 20.00 | 10.00 | Yes |
| RM-RIC-001 | SUP-ADG | 8.50 | 5 | 25.00 | 25.00 | Yes |
| RM-SOY-001 | SUP-ADG | 12.00 | 5 | 6.00 | 6.00 | Yes |
| RM-SES-001 | SUP-ADG | 22.00 | 5 | 2.00 | — | Yes |

### Tips
- Lead time = days from when you place the order to when stock arrives at your kitchen
- If you don't have a minimum order quantity, put `1`
- One ingredient can have multiple suppliers (e.g. backup supplier) — just add extra rows and set `is_preferred = No` for the backup

---

## Dataset 5 — Bill of Materials / Recipes

**What it is:** For each finished product, how much of each ingredient is needed to make one unit (one bowl, one drink, etc.).

**Why it matters:** This is how Velorize translates product demand into ingredient demand. If you sell 100 salmon bowls this week and each bowl uses 0.12 kg of salmon, the weekly salmon requirement = 12 kg.

### Fields required

| Field | Description | Example | Rules |
|---|---|---|---|
| `fg_sku` | Which finished product | `FG-SAL-REG` | Must match a Finished Good code |
| `rm_sku` | Which ingredient | `RM-SAL-001` | Must match a Raw Material code |
| `quantity_per_unit` | How much per 1 unit produced | `0.1200` | In the ingredient's unit of measure (kg, pcs, etc.) |
| `yield_factor` | % of ingredient that ends up in the product | `0.85` | 0.85 = 15% trimming/waste. Use `1.00` if no waste |
| `effective_from` | Date this recipe was valid from | `2025-01-01` | Use your current recipe start date |

### Sample data — Salmon Poke Bowl (FG-SAL-REG)

| fg_sku | rm_sku | qty_per_unit | yield_factor | notes |
|---|---|---|---|---|
| FG-SAL-REG | RM-SAL-001 | 0.1200 kg | 0.85 | 15% trimming waste on salmon |
| FG-SAL-REG | RM-RIC-001 | 0.2000 kg | 0.95 | 5% cooking loss |
| FG-SAL-REG | RM-AVO-001 | 0.5000 pcs | 0.80 | Half avocado, 20% pip/skin |
| FG-SAL-REG | RM-SOY-001 | 0.0150 liters | 1.00 | No waste |
| FG-SAL-REG | RM-SES-001 | 0.0050 kg | 1.00 | Garnish, no waste |

### How to calculate `quantity_per_unit`
- Measure the ingredient **before trimming/cooking** that goes into one serving
- Example: If a bowl gets 150g of raw salmon before trimming, `quantity_per_unit = 0.150` (in kg)
- The yield factor handles the waste: `net_qty_needed = qty_per_unit / yield_factor`
  - 0.120 kg ÷ 0.85 = 0.141 kg actually ordered per bowl

### Minimum required
Every active finished good must have at least one BOM row. If a product uses no tracked ingredients, you can still add it but it won't generate ingredient demand.

---

## Dataset 6 — Current Inventory (Stock on Hand)

**What it is:** A physical stock count of every ingredient you have right now. Each delivery batch is a separate row.

**Why it matters:** This is the starting point for all coverage calculations. Without it, Velorize cannot tell you how many days of stock you have.

### Fields required per batch

| Field | Description | Example | Rules |
|---|---|---|---|
| `batch_code` | Your batch/lot number | `B-SAL-20260203-001` | Must be unique. Format suggestion: `B-[SKU]-[YYYYMMDD]-[seq]` |
| `rm_sku` | Which ingredient | `RM-SAL-001` | Must match a Raw Material code |
| `supplier_code` | Which supplier it came from | `SUP-OCN` | Optional but recommended |
| `quantity_received` | Original received quantity | `15.000` | In the ingredient's unit of measure |
| `quantity_remaining` | How much is left right now | `8.500` | What's physically in storage today |
| `received_date` | Date it arrived | `2026-02-13` | YYYY-MM-DD format |
| `expiry_date` | Best before / expiry date | `2026-03-08` | YYYY-MM-DD format. Leave blank for non-perishable |
| `batch_cost` | Unit cost for this batch (RM) | `48.00` | Cost per unit at time of purchase |
| `stock_category` | Stock status | `Unrestricted` | Options: `Unrestricted`, `Quality Hold`, `Expired` |
| `storage_location` | Where it is physically | `Main Fridge`, `Freezer A`, `Dry Store` | Free text |

### Sample data

| batch_code | rm_sku | quantity_received | quantity_remaining | received_date | expiry_date | storage_location |
|---|---|---|---|---|---|---|
| B-SAL-001 | RM-SAL-001 | 15.000 kg | 8.500 kg | 2026-02-13 | 2026-03-08 | Main Fridge |
| B-SAL-002 | RM-SAL-001 | 10.000 kg | 2.000 kg | 2026-02-02 | 2026-02-22 | Main Fridge |
| B-TUN-001 | RM-TUN-001 | 8.000 kg | 5.200 kg | 2026-02-13 | 2026-04-13 | Freezer A |
| B-RIC-001 | RM-RIC-001 | 50.000 kg | 18.000 kg | 2026-01-28 | — | Dry Store |
| B-AVO-001 | RM-AVO-001 | 30.000 pcs | 12.000 pcs | 2026-02-16 | 2026-02-23 | Main Fridge |

### Tips
- Do a **physical stock count** just before you go live — the count date must match your opening `received_date` entries
- If you have multiple deliveries of the same ingredient still in storage, create a separate row for each delivery (FIFO tracking)
- For ingredients without expiry dates (dry goods), just leave `expiry_date` blank
- `quantity_remaining` = what you can actually use right now (exclude waste, disposed, or quality-held stock)

---

## Dataset 7 — Sales History

**What it is:** Daily or weekly sales records per product for the past 3–6 months.

**Why it matters:** Velorize uses this to calculate your average weekly demand, generate forecasts, and set safety stock levels. The more history you provide, the more accurate the planning.

**Minimum:** 8 weeks of history. **Recommended:** 26 weeks (6 months).

### Fields required

| Field | Description | Example | Rules |
|---|---|---|---|
| `fg_sku` | Which product was sold | `FG-SAL-REG` | Must match a Finished Good code |
| `sale_date` | Date of sale | `2026-01-06` | YYYY-MM-DD. Use Monday of each week if you only have weekly data |
| `quantity_sold` | Units sold | `82` | Integer. Total for that day |

### Sample data

| fg_sku | sale_date | quantity_sold |
|---|---|---|
| FG-SAL-REG | 2026-01-06 | 82 |
| FG-SAL-REG | 2026-01-13 | 91 |
| FG-SAL-REG | 2026-01-20 | 78 |
| FG-TUN-REG | 2026-01-06 | 55 |
| FG-TUN-REG | 2026-01-13 | 63 |

### How to get this data

| Source | What to export |
|---|---|
| **POS system** (e.g. StoreHub, EPOS, Lightspeed) | Export sales report → filter by product → group by day or week |
| **Excel / Google Sheets** | Daily or weekly sales log — paste into template |
| **Manual records** | Tally sheets, cashier Z-reports summed per product per day |

### Tips
- If you only have weekly sales (not daily), put the Monday date as `sale_date` — Velorize treats it as a weekly record
- If a product didn't sell on a particular day, you don't need a row for it (zeros are implied)
- Include all products you want to plan for, even slow movers

---

## Dataset 8 — Open Purchase Orders (Goods in Transit)

**What it is:** Purchase orders you've already placed but haven't received yet — stock that's on its way.

**Why it matters:** GIT is included in coverage calculations. If you have 3 days of stock but an order arriving tomorrow, your effective coverage is much better than it looks. Without this data, coverage will appear overly pessimistic.

### PO Header

| Field | Description | Example |
|---|---|---|
| `po_number` | Your PO reference | `PO-2026-003` |
| `supplier_code` | Which supplier | `SUP-GRN` |
| `order_date` | When you placed the order | `2026-02-18` |
| `expected_delivery` | When it should arrive | `2026-02-21` |
| `status` | Current PO status | `submitted`, `confirmed`, `in_transit` |

### PO Line Items

| Field | Description | Example |
|---|---|---|
| `po_number` | PO reference (links to header) | `PO-2026-003` |
| `rm_sku` | Which ingredient | `RM-AVO-001` |
| `ordered_qty` | How much ordered | `40.000` |
| `unit_cost` | Price per unit | `4.50` |

### Sample data

**PO Header:**
| po_number | supplier_code | order_date | expected_delivery | status |
|---|---|---|---|---|
| PO-2026-003 | SUP-GRN | 2026-02-18 | 2026-02-21 | submitted |

**Line Items:**
| po_number | rm_sku | ordered_qty | unit_cost |
|---|---|---|---|
| PO-2026-003 | RM-AVO-001 | 40.000 | 4.50 |
| PO-2026-003 | RM-TOF-001 | 20.000 | 6.50 |

---

## Dataset 9 — Annual Operating Plan / Sales Targets (Optional)

**What it is:** Your business targets for the year — how many units of each product you want to sell each quarter, and at what revenue.

**Why it matters:** Powers the AOP Tracker feature, which shows whether you're ahead or behind plan.

### Fields required

| Field | Description | Example |
|---|---|---|
| `fg_sku` | Which product | `FG-SAL-REG` |
| `period_start` | Quarter start date | `2026-01-01` |
| `period_end` | Quarter end date | `2026-03-31` |
| `target_qty` | Unit sales target for the quarter | `1100` |
| `target_revenue` | Revenue target (RM) | `25190.00` |
| `fiscal_year` | Which year | `2026` |

### Sample data (quarterly targets)

| fg_sku | Q1 qty | Q1 revenue | Q2 qty | Q2 revenue | Q3 qty | Q3 revenue | Q4 qty | Q4 revenue |
|---|---|---|---|---|---|---|---|---|
| FG-SAL-REG | 1,100 | RM 25,190 | 1,100 | RM 25,190 | 1,100 | RM 25,190 | 1,100 | RM 25,190 |
| FG-TUN-REG | 780 | RM 19,422 | 780 | RM 19,422 | 780 | RM 19,422 | 780 | RM 19,422 |
| FG-TOF-REG | 585 | RM 11,057 | 585 | RM 11,057 | 585 | RM 11,057 | 585 | RM 11,057 |

---

## Dataset 10 — Demand Events / Promotions (Optional)

**What it is:** Known events that affect your sales — public holidays (demand drops), promotions (demand spikes), shop closures (zero demand).

**Why it matters:** Events are tagged against historical sales, improving forecast accuracy. Future events shift the demand plan automatically.

### Fields required

| Field | Description | Example |
|---|---|---|
| `event_name` | Name of the event | `Chinese New Year 2026` |
| `event_type` | Type of event | `holiday`, `promotion`, `closure`, `seasonal` |
| `start_date` | Event start | `2026-02-14` |
| `end_date` | Event end | `2026-02-21` |
| `adjustment_factor` | Multiplier on demand | `1.40` = +40% demand, `0.60` = -40%, `0.00` = closed |
| `affected_fg_sku` | Specific product (or leave blank for all) | `FG-TOF-REG` |

### Sample data

| event_name | event_type | start_date | end_date | adjustment_factor | notes |
|---|---|---|---|---|---|
| Chinese New Year 2026 | holiday | 2026-02-14 | 2026-02-21 | 1.40 | All products |
| Valentine's Day 2026 | holiday | 2026-02-13 | 2026-02-15 | 1.25 | All products |
| Hari Raya 2026 | holiday | 2026-03-28 | 2026-04-03 | 0.60 | Lower footfall |
| Vege Bowl B1F1 Promo | promotion | 2026-03-01 | 2026-03-07 | 1.80 | Tofu bowl only |
| Renovation Closure | closure | 2026-09-01 | 2026-09-07 | 0.00 | Shop closed |

---

## Data Collection Sequence (Recommended Order)

Follow this order — later datasets depend on earlier ones being loaded first:

```
Step 1:  Finished Goods          ← no dependencies
Step 2:  Raw Materials           ← no dependencies
Step 3:  Suppliers               ← no dependencies
Step 4:  Supplier Pricing        ← needs Raw Materials + Suppliers
Step 5:  Bill of Materials       ← needs Finished Goods + Raw Materials
Step 6:  Inventory Batches       ← needs Raw Materials + Suppliers
Step 7:  Sales History           ← needs Finished Goods
Step 8:  Purchase Orders         ← needs Raw Materials + Suppliers
Step 9:  AOP Targets             ← needs Finished Goods
Step 10: Demand Events           ← optional, needs Finished Goods
```

---

## Data Collection Templates

Use these Excel column headers to collect data from your team:

### Tab 1: Finished Goods
`fg_sku | fg_name | category | size | selling_price | is_active`

### Tab 2: Raw Materials
`rm_sku | rm_name | category | sub_category | unit_of_measure | is_perishable | shelf_life_months | storage_type`

### Tab 3: Suppliers
`supplier_code | supplier_name | contact_person | phone | email | payment_terms | delivery_days`

### Tab 4: Supplier Pricing
`rm_sku | supplier_code | unit_cost | lead_time_days | min_order_qty | order_increment | is_preferred`

### Tab 5: BOM / Recipes
`fg_sku | rm_sku | quantity_per_unit | yield_factor | effective_from`

### Tab 6: Stock On Hand (Inventory)
`batch_code | rm_sku | supplier_code | quantity_received | quantity_remaining | received_date | expiry_date | batch_cost | storage_location`

### Tab 7: Sales History
`fg_sku | sale_date | quantity_sold`

### Tab 8: Open POs
`po_number | supplier_code | order_date | expected_delivery | status | rm_sku | ordered_qty | unit_cost`

---

## Common Questions

**Q: We don't have product codes — can we make them up?**
Yes. We recommend a format like `FG-[SHORT_NAME]-[SIZE]` for finished goods (e.g. `FG-SAL-REG`) and `RM-[SHORT_NAME]-001` for raw materials (e.g. `RM-SAL-001`). Keep them short, meaningful, and consistent.

**Q: Our recipes change occasionally. What do we put?**
Put the current recipe. You can update it later. The `effective_from` date tells the system when this version of the recipe became active.

**Q: We buy the same ingredient from two suppliers. How do we handle this?**
Add two rows in Dataset 4 (Supplier Pricing), one per supplier. Set your main supplier as `is_preferred = Yes` and the backup as `is_preferred = No`. Velorize will use the preferred supplier for PO recommendations but you can override it.

**Q: How exact does the stock count need to be?**
As accurate as possible. A stock count within 5% is fine. Do the count as close as possible to your go-live date — ideally the same day. Inventory is the most time-sensitive data.

**Q: We don't have 6 months of sales history. Is 8 weeks enough?**
8 weeks is the minimum for the system to produce meaningful forecasts. 12–26 weeks gives much better accuracy, especially if your business has weekly patterns or seasonality. Even 2 months of data will make the system useful — forecasts improve over time as more data accumulates.

**Q: Do we need to enter every ingredient, or just the critical ones?**
Enter every ingredient you want to track and plan for. It's fine to start with just your top 5–10 ingredients and add more later. The system doesn't require 100% coverage on day one.

---

## Minimum Viable Dataset to Go Live

If you want to get started quickly, you can go live with just:

1. ✅ At least 3 finished goods
2. ✅ At least 3 raw materials
3. ✅ At least 1 supplier per raw material
4. ✅ Supplier lead times for each RM
5. ✅ BOM for each finished good
6. ✅ Current stock count
7. ✅ 8+ weeks of sales history

Everything else (AOP, demand events, multiple suppliers) can be added after you're running.

---

*For questions about data format or how to extract data from your POS system, contact the Velorize team.*
