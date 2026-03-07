# Velorize — Future Development Notes

> A running log of expansion ideas, market conversations, and architectural considerations. Updated as new insights come up — so we don't have to re-think the same problems twice.

---

## Note 1 — Can Velorize work for non-F&B businesses? (Hardware shop use case)

**Date:** 2026-02-20
**Context:** Thinking out loud about whether a hardware shop could use Velorize.

### Short answer: Yes, mostly works as-is

Velorize is fundamentally a **demand-driven inventory replenishment system**. That problem is industry-agnostic. The F&B flavour (perishability, BOM recipes, kitchen waste) is just one use case sitting on top of a generic planning engine.

---

### What works without any changes

| Feature | Why it still works |
|---|---|
| **Coverage Matrix** | "Days of stock remaining" is universal. Knowing you have 45 days of steel bolts left is just as valuable as knowing you have 4 days of salmon. |
| **PO Recommendations** | Actually *more* critical for hardware — lead times from China/overseas suppliers can be 30–60 days. Getting the reorder timing right matters more, not less. |
| **Sales History & Forecasting** | Demand patterns exist in hardware too — construction season, renovation waves, year-end builders rush. |
| **Supplier Management** | Identical concept — supplier codes, lead times, MOQ, pricing. |
| **AOP Targets** | Revenue/volume targets per product. Same structure. |
| **BOM** | If they sell assembled products (e.g. a gate kit = steel bars + hinges + bolts + padlocks), BOM works directly. |

---

### What's irrelevant but not broken

| Feature | Impact |
|---|---|
| Expiry Risks page | Shows empty — all ingredients have `is_perishable = False`, no expiry dates entered. Harmless. |
| Shelf life fields | Left blank. No impact on other calculations. |
| Batch FIFO logic | Still works, just unnecessary. You wouldn't need to track "which batch expires first" for steel bolts. |

---

### What needs configuration tuning (data change, no code change)

The coverage thresholds are currently calibrated for F&B perishables:

| Parameter | Current (F&B) | Suggested (Hardware) |
|---|---|---|
| `coverage_critical_days` | `1` day | `14` days |
| `coverage_low_days` | `3` days | `30` days |

These live in the `planning_parameters` table and are already designed to be configurable per scope (global / per category). **No code change needed** — just update the values in the database or via a future admin UI.

---

### One structural consideration: pure retail "FG = RM"

In F&B, Finished Goods (poke bowls) and Raw Materials (salmon, rice) are clearly different. In a **pure retail hardware shop**, the thing you sell IS the thing you buy — a box of screws is both the purchased item and the sold item.

Two options:

**Option A — Skip BOM entirely**
- Treat every item as a raw material only
- Coverage and PO recommendations derive demand from sales history directly (no BOM explosion needed)
- Simpler setup, works fine for replenishment planning

**Option B — Create 1:1 FG + RM records**
- Each item has both a Finished Good and a Raw Material record
- BOM = `quantity_per_unit: 1.0, yield_factor: 1.0` (pass-through)
- More setup work, but unlocks margin tracking and AOP revenue targets per SKU
- Better for businesses that want full P&L visibility per product

---

### Other industries this applies to

- Cosmetics / beauty supply (mostly non-perishable, some shelf life)
- Auto parts (long lead times, no expiry)
- Pharmaceuticals (non-prescription, where expiry is less critical)
- Stationery and office supplies distribution
- Industrial consumables

---

### Scale consideration

Hardware shops can have 500–5,000+ SKUs. The current system was built and tested with ~8–30 raw materials. A high-SKU business would surface performance and usability issues faster:
- Coverage Matrix card grid with 500 items = pagination needed
- Bulk data import (CSV) becomes essential for onboarding
- API query performance at scale needs testing

---

### What would need to be built for a proper non-F&B version

These are not blockers — they're improvements that would make the experience better:

1. **Configurable coverage threshold presets** — an admin UI toggle for "F&B mode" vs "Hardware mode" vs "Custom", instead of requiring a DB value change
2. **"Pure retail" onboarding mode** — skip the BOM step when there are no assembled products
3. **Bulk CSV import** — essential for 500+ SKU onboarding (entering 500 raw materials manually is not viable)
4. **Load testing at 1,000+ RM scale** — validate that coverage calculations and the Coverage Matrix page remain fast

---

*This note was captured after a product thinking session on 2026-02-20. Revisit when a non-F&B customer prospect comes up.*
