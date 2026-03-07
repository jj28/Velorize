# Velorize — User Testing Guide

> **For testers:** This document explains what Velorize is, who it's for, and how to explore it during testing. No technical background needed.

---

## What is Velorize?

Velorize is a **supply chain planning platform** built specifically for Malaysian Food & Beverage businesses.

Most F&B owners and ops managers run their purchasing and inventory on instinct, WhatsApp, or Excel. The result is predictable: you run out of key ingredients mid-week, or you order too much and watch stock expire in the fridge.

Velorize replaces that guesswork with a clear, visual picture of:

- **What stock you have right now** (Stock on Hand)
- **How many days it will last** (Coverage)
- **What's coming in from suppliers** (Goods In Transit)
- **When you need to reorder** (Purchase Order Recommendations)
- **What's at risk of expiring** (Expiry Alerts)
- **How your actual sales compare to plan** (Forecast vs Actuals)

Think of it as the "control tower" for your kitchen and warehouse — before anything runs out, and before anything spoils.

---

## Who is Velorize for?

### Primary Target: Malaysian F&B SMEs

Specifically businesses that:

- Have **10–200 employees**
- Manage a **list of raw material ingredients** (not just finished products)
- Deal with **perishable inventory** (short shelf life, expiry dates matter)
- Currently plan using **Excel, WhatsApp, or gut feel**
- Experience **stockouts** (running out mid-production) or **wastage** (expired stock)

### Best-Fit Examples

| Business Type | Pain Point Velorize Solves |
|---|---|
| Poke bowl / rice bowl chains | Tracking 10–30 ingredients across multiple branches |
| Caterers & cloud kitchens | Planning ingredient orders for event-based demand spikes |
| Boba tea / bubble tea shops | Managing syrup, topping, and dairy freshness |
| Bakeries & confectioneries | Controlling flour, eggs, butter before they expire |
| Food manufacturers (OEM) | Linking production BOM to raw material reorder |

### Who uses it within a business?

| Role | How they use Velorize |
|---|---|
| **Owner / Director** | Dashboard overview — cash tied up in stock, coverage health |
| **Operations Manager** | Coverage Matrix, PO Recommendations, Expiry Risks |
| **Purchasing / Procurement** | Purchase Orders — when to order, how much |
| **Finance** | Margin tracker, AOP vs Actuals |

---

## What problems does it solve?

### Problem 1: Stockouts
*"We ran out of salmon on a Friday night — no idea it was happening until the kitchen called."*

Velorize shows ingredient coverage in days. Anything under 7 days is flagged **CRITICAL** in red. You see it before the kitchen does.

### Problem 2: Over-ordering and wastage
*"We ordered 2 weeks of avocado, half of it went bad."*

The Coverage Matrix shows W0, W1, W2 projected stock trajectory. You can see if stock will pile up, and the system flags expiry risks automatically.

### Problem 3: Manual, time-consuming planning
*"Our ops manager spends 3 hours every Monday morning just doing stock counts and WhatsApp-ing suppliers."*

Velorize surfaces PO recommendations automatically, based on current stock, demand forecast, and supplier lead times. The decision is pre-made — just approve.

### Problem 4: No visibility into whether the business is on plan
*"We set a sales target at the start of the year but nobody looks at it again until December."*

The AOP Tracker compares weekly actual sales against annual targets, with visual progress bars per product.

---

## What features are available to test right now?

### Planning

| Feature | Where to find it | What to look for |
|---|---|---|
| **Coverage Matrix** | Planning → Coverage Matrix | Card grid of all raw materials, sorted by lowest coverage first. Each card shows current SOH, coverage days, weekly requirement, and a 3-week stock trajectory chart with coverage pills. Red = CRITICAL, Amber = LOW, Green = OK. |
| **Coverage (Table View)** | Planning → Coverage | Same data in a detailed AG Grid table. More columns, sortable. |
| **Forecast** | Planning → Forecast | Weekly demand forecast per finished good. |
| **PO Recommendations** | Planning → PO Recommendations | System-suggested purchase orders based on coverage gaps. |
| **Expiry Risks** | Planning → Expiry Risks | Ingredients with upcoming expiry dates. |
| **Safety Stock** | Planning → Safety Stock | Minimum stock buffers per ingredient. |
| **AOP Tracker** | Planning → AOP Tracker | Annual target vs actual performance. |
| **Margins** | Planning → Margins | Product profitability. |

### Master Data

| Feature | Where to find it |
|---|---|
| Finished Goods | Master Data → Finished Goods |
| Raw Materials | Master Data → Raw Materials |
| Suppliers | Master Data → Suppliers |
| Bill of Materials (BOM) | Master Data → Bill of Materials |
| AOP Targets | Master Data → AOP Targets |

### Operations

| Feature | Where to find it |
|---|---|
| Inventory | Operations → Inventory |
| Purchase Orders | Operations → Purchase Orders |
| Sales History | Operations → Sales History |

---

## How to log in and start testing

**URL:** http://localhost:3000

**Login credentials:**
- Username: `admin`
- Password: `admin123`

> Note: The app is running locally. Docker Desktop must be on and the backend must be running on port 8000.

---

## Suggested testing flow (30 minutes)

### Step 1 — Get oriented (5 min)
1. Log in
2. Look at the **Dashboard** — note the summary cards at the top
3. Browse the sidebar to see what sections exist

### Step 2 — Coverage Matrix (10 min)
1. Go to **Planning → Coverage Matrix**
2. Notice the cards are sorted by lowest coverage first (CRITICAL items at top)
3. Look at a red CRITICAL card — observe the chart, coverage pill labels, and footer
4. Click the **CRITICAL chip** at the top to filter to only critical items
5. Toggle between **Grid view** and **List view** (top right)
6. Try the **Category** and **Sort By** dropdowns
7. Click **Export CSV** — check that it downloads correctly

**Key question to answer:** *"If I were the ops manager, would this page tell me what to act on today?"*

### Step 3 — Coverage detail (5 min)
1. Go to **Planning → Coverage** (the table view)
2. Compare it to the Coverage Matrix — same data, different presentation
3. Consider: which view would you use daily vs weekly?

### Step 4 — Purchase Orders (5 min)
1. Go to **Planning → PO Recommendations**
2. Browse the suggested orders
3. Go to **Operations → Purchase Orders** to see existing POs

### Step 5 — Expiry Risks (5 min)
1. Go to **Planning → Expiry Risks**
2. Check if any ingredients are flagged as expiring soon

### Step 6 — Master Data (5 min)
1. Go to **Master Data → Raw Materials**
2. Browse the ingredient list
3. Go to **Master Data → Bill of Materials**
4. Pick a finished good and see what raw materials it links to

---

## What to give feedback on

After testing, please note your observations on:

1. **Coverage Matrix** — Is it clear? Does the card layout help prioritize action?
2. **Coverage pills on chart** — The number above each dot (e.g. "14d", "4d") — is this useful? Confusing?
3. **Navigation** — Can you find things intuitively?
4. **Missing information** — What data would you want to see that isn't there?
5. **Terminology** — Any labels or terms that are unclear (e.g. "SOH", "GIT", "Coverage")?
6. **Overall impression** — Would this replace your Excel/WhatsApp process? What would hold you back?

---

## Glossary

| Term | Meaning |
|---|---|
| **SOH** | Stock On Hand — current physical stock you have right now |
| **Coverage** | How many days your current stock will last, given your weekly demand rate |
| **GIT** | Goods In Transit — stock already ordered and on its way from the supplier |
| **Coverage After GIT** | How many days stock will last if you include incoming GIT |
| **W0 / W1 / W2** | This week / next week / week after next |
| **CRITICAL** | Less than 7 days of coverage — urgent action needed |
| **LOW** | 7–14 days of coverage — plan to reorder soon |
| **OK** | More than 14 days of coverage |
| **Lead Time** | How many days it takes for a supplier to deliver after you place the order |
| **BOM** | Bill of Materials — the recipe that links a finished product to its raw material ingredients |
| **AOP** | Annual Operating Plan — your business's yearly sales and volume targets |
| **WMAPE** | Weighted Mean Absolute Percentage Error — a measure of forecast accuracy (lower = better) |

---

## About the demo data

The app is seeded with data from a **fictional poke bowl brand** operating in Malaysia, with:

- 5 finished goods (poke bowl variants: Classic Salmon, Spicy Tuna, etc.)
- 8 raw material ingredients (salmon, tuna, avocado, edamame, rice, nori, sesame, ponzu)
- 3 suppliers
- 26 weeks of historical sales data
- Inventory batches with expiry dates

This is enough to make the planning features realistic and meaningful for testing purposes.

---

*Built with Next.js + FastAPI. For issues or questions, contact the development team.*
