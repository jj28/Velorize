"""Seed script for v3.1 demand planning schema.

Usage:
    cd velorize-backend
    python -m scripts.seed_v31_data

Inserts sample data for a Malaysian poke bowl SME:
- 5 finished goods, 8 raw materials, 3 suppliers
- BOM recipes, rm-supplier links, 26 weeks sales history
- Demand events, profiles, planning parameters, AOP targets
- Sample POs and inventory batches
"""

import sys
import os
from datetime import date, timedelta, datetime
from decimal import Decimal

# Ensure project root is on path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models import (
    FinishedGood, RawMaterial, Supplier, RMSupplier, BOM,
    SalesHistory, InventoryBatch, PurchaseOrder, POLineItem,
    Forecast, DemandEvent, DemandProfile, PlanningParameter, AOPTarget,
    StorageLocation,
)


def monday_of_week(ref_date: date) -> date:
    """Return the Monday of the ISO week containing ref_date."""
    return ref_date - timedelta(days=ref_date.weekday())


def seed(db: Session) -> None:
    # ------------------------------------------------------------------
    # 1. FINISHED GOODS (5 poke bowls)
    # ------------------------------------------------------------------
    fgs = [
        FinishedGood(fg_name="Salmon Poke Bowl", fg_sku="FG-SAL-REG", category="Signature", size="Regular", selling_price=Decimal("22.90")),
        FinishedGood(fg_name="Tuna Poke Bowl", fg_sku="FG-TUN-REG", category="Signature", size="Regular", selling_price=Decimal("24.90")),
        FinishedGood(fg_name="Tofu Poke Bowl", fg_sku="FG-TOF-REG", category="Vegetarian", size="Regular", selling_price=Decimal("18.90")),
        FinishedGood(fg_name="Chicken Teriyaki Bowl", fg_sku="FG-CHK-REG", category="Signature", size="Regular", selling_price=Decimal("19.90")),
        FinishedGood(fg_name="CNY Special Bowl", fg_sku="FG-CNY-REG", category="Seasonal", size="Regular", selling_price=Decimal("28.90")),
    ]
    db.add_all(fgs)
    db.flush()
    fg_map = {fg.fg_sku: fg for fg in fgs}

    # ------------------------------------------------------------------
    # 2. RAW MATERIALS (8 ingredients)
    # ------------------------------------------------------------------
    rms = [
        RawMaterial(rm_name="Norwegian Salmon Fillet", rm_sku="RM-SAL-001", category="Protein", sub_category="Fish", unit_of_measure="kg", is_perishable=True, default_shelf_life_months=1, storage_type="Chilled"),
        RawMaterial(rm_name="Yellowfin Tuna Loin", rm_sku="RM-TUN-001", category="Protein", sub_category="Fish", unit_of_measure="kg", is_perishable=True, default_shelf_life_months=1, storage_type="Frozen"),
        RawMaterial(rm_name="Firm Tofu Block", rm_sku="RM-TOF-001", category="Protein", sub_category="Plant", unit_of_measure="kg", is_perishable=True, default_shelf_life_months=2, storage_type="Chilled"),
        RawMaterial(rm_name="Chicken Breast", rm_sku="RM-CHK-001", category="Protein", sub_category="Poultry", unit_of_measure="kg", is_perishable=True, default_shelf_life_months=6, storage_type="Frozen"),
        RawMaterial(rm_name="Japanese Sushi Rice", rm_sku="RM-RIC-001", category="Base", unit_of_measure="kg", is_perishable=False, default_shelf_life_months=None, storage_type="Dry"),
        RawMaterial(rm_name="Hass Avocado", rm_sku="RM-AVO-001", category="Topping", unit_of_measure="pcs", is_perishable=True, default_shelf_life_months=0, storage_type="Chilled"),
        RawMaterial(rm_name="Soy Sauce (Kikkoman)", rm_sku="RM-SOY-001", category="Sauce", unit_of_measure="liters", is_perishable=False, default_shelf_life_months=None, storage_type="Ambient"),
        RawMaterial(rm_name="Sesame Seeds", rm_sku="RM-SES-001", category="Garnish", unit_of_measure="kg", is_perishable=False, default_shelf_life_months=None, storage_type="Dry"),
    ]
    db.add_all(rms)
    db.flush()
    rm_map = {rm.rm_sku: rm for rm in rms}

    # ------------------------------------------------------------------
    # 3. SUPPLIERS (3 suppliers)
    # ------------------------------------------------------------------
    suppliers = [
        Supplier(supplier_name="Ocean Fresh Seafood Sdn Bhd", supplier_code="SUP-OCN", contact_person="Ahmad Razak", phone="+60-12-345-6789", email="ahmad@oceanfresh.my", payment_terms="Net 30", delivery_days="Mon, Wed, Fri", is_active=True),
        Supplier(supplier_name="Green Valley Produce", supplier_code="SUP-GRN", contact_person="Mei Ling Tan", phone="+60-16-789-0123", email="meiling@greenvalley.my", payment_terms="Net 14", delivery_days="Daily", is_active=True),
        Supplier(supplier_name="Asia Dry Goods Trading", supplier_code="SUP-ADG", contact_person="Raj Kumar", phone="+60-11-222-3344", email="raj@asiadrygoods.my", payment_terms="Net 45", delivery_days="Tue, Thu", is_active=True),
    ]
    db.add_all(suppliers)
    db.flush()
    sup_map = {s.supplier_code: s for s in suppliers}

    # ------------------------------------------------------------------
    # 4. RM-SUPPLIER LINKS (pricing & lead times)
    # ------------------------------------------------------------------
    today = date.today()
    rm_suppliers = [
        # Ocean Fresh -> salmon, tuna
        RMSupplier(rm_id=rm_map["RM-SAL-001"].id, supplier_id=sup_map["SUP-OCN"].id, unit_cost=Decimal("48.00"), lead_time_days=2, min_order_qty=Decimal("5.00"), order_increment=Decimal("1.00"), is_preferred=True, effective_from=date(2025, 1, 1)),
        RMSupplier(rm_id=rm_map["RM-TUN-001"].id, supplier_id=sup_map["SUP-OCN"].id, unit_cost=Decimal("62.00"), lead_time_days=3, min_order_qty=Decimal("3.00"), order_increment=Decimal("1.00"), is_preferred=True, effective_from=date(2025, 1, 1)),
        # Ocean Fresh -> chicken
        RMSupplier(rm_id=rm_map["RM-CHK-001"].id, supplier_id=sup_map["SUP-OCN"].id, unit_cost=Decimal("14.00"), lead_time_days=2, min_order_qty=Decimal("5.00"), order_increment=Decimal("2.50"), is_preferred=True, effective_from=date(2025, 1, 1)),
        # Green Valley -> tofu, avocado
        RMSupplier(rm_id=rm_map["RM-TOF-001"].id, supplier_id=sup_map["SUP-GRN"].id, unit_cost=Decimal("6.50"), lead_time_days=1, min_order_qty=Decimal("5.00"), is_preferred=True, effective_from=date(2025, 1, 1)),
        RMSupplier(rm_id=rm_map["RM-AVO-001"].id, supplier_id=sup_map["SUP-GRN"].id, unit_cost=Decimal("4.50"), lead_time_days=1, min_order_qty=Decimal("20.00"), order_increment=Decimal("10.00"), is_preferred=True, effective_from=date(2025, 1, 1)),
        # Asia Dry Goods -> rice, soy sauce, sesame seeds
        RMSupplier(rm_id=rm_map["RM-RIC-001"].id, supplier_id=sup_map["SUP-ADG"].id, unit_cost=Decimal("8.50"), lead_time_days=5, min_order_qty=Decimal("25.00"), order_increment=Decimal("25.00"), is_preferred=True, effective_from=date(2025, 1, 1)),
        RMSupplier(rm_id=rm_map["RM-SOY-001"].id, supplier_id=sup_map["SUP-ADG"].id, unit_cost=Decimal("12.00"), lead_time_days=5, min_order_qty=Decimal("6.00"), order_increment=Decimal("6.00"), is_preferred=True, effective_from=date(2025, 1, 1)),
        RMSupplier(rm_id=rm_map["RM-SES-001"].id, supplier_id=sup_map["SUP-ADG"].id, unit_cost=Decimal("22.00"), lead_time_days=5, min_order_qty=Decimal("2.00"), is_preferred=True, effective_from=date(2025, 1, 1)),
    ]
    db.add_all(rm_suppliers)
    db.flush()

    # ------------------------------------------------------------------
    # 5. BOM (recipes — qty_per_unit in base UOM per 1 bowl)
    # ------------------------------------------------------------------
    eff = date(2025, 1, 1)
    bom_rows = [
        # Salmon Poke: 0.120 kg salmon (yield 0.85), 0.200 kg rice, 0.5 pcs avocado, 0.015 L soy, 0.005 kg sesame
        BOM(fg_id=fg_map["FG-SAL-REG"].id, rm_id=rm_map["RM-SAL-001"].id, quantity_per_unit=Decimal("0.1200"), yield_factor=Decimal("0.85"), effective_from=eff),
        BOM(fg_id=fg_map["FG-SAL-REG"].id, rm_id=rm_map["RM-RIC-001"].id, quantity_per_unit=Decimal("0.2000"), yield_factor=Decimal("0.95"), effective_from=eff),
        BOM(fg_id=fg_map["FG-SAL-REG"].id, rm_id=rm_map["RM-AVO-001"].id, quantity_per_unit=Decimal("0.5000"), yield_factor=Decimal("0.80"), effective_from=eff),
        BOM(fg_id=fg_map["FG-SAL-REG"].id, rm_id=rm_map["RM-SOY-001"].id, quantity_per_unit=Decimal("0.0150"), yield_factor=Decimal("1.00"), effective_from=eff),
        BOM(fg_id=fg_map["FG-SAL-REG"].id, rm_id=rm_map["RM-SES-001"].id, quantity_per_unit=Decimal("0.0050"), yield_factor=Decimal("1.00"), effective_from=eff),

        # Tuna Poke: 0.130 kg tuna (yield 0.85), 0.200 kg rice, 0.5 pcs avocado, 0.015 L soy, 0.005 kg sesame
        BOM(fg_id=fg_map["FG-TUN-REG"].id, rm_id=rm_map["RM-TUN-001"].id, quantity_per_unit=Decimal("0.1300"), yield_factor=Decimal("0.85"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TUN-REG"].id, rm_id=rm_map["RM-RIC-001"].id, quantity_per_unit=Decimal("0.2000"), yield_factor=Decimal("0.95"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TUN-REG"].id, rm_id=rm_map["RM-AVO-001"].id, quantity_per_unit=Decimal("0.5000"), yield_factor=Decimal("0.80"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TUN-REG"].id, rm_id=rm_map["RM-SOY-001"].id, quantity_per_unit=Decimal("0.0150"), yield_factor=Decimal("1.00"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TUN-REG"].id, rm_id=rm_map["RM-SES-001"].id, quantity_per_unit=Decimal("0.0050"), yield_factor=Decimal("1.00"), effective_from=eff),

        # Tofu Poke: 0.150 kg tofu (yield 0.90), 0.200 kg rice, 0.5 pcs avocado, 0.020 L soy, 0.005 kg sesame
        BOM(fg_id=fg_map["FG-TOF-REG"].id, rm_id=rm_map["RM-TOF-001"].id, quantity_per_unit=Decimal("0.1500"), yield_factor=Decimal("0.90"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TOF-REG"].id, rm_id=rm_map["RM-RIC-001"].id, quantity_per_unit=Decimal("0.2000"), yield_factor=Decimal("0.95"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TOF-REG"].id, rm_id=rm_map["RM-AVO-001"].id, quantity_per_unit=Decimal("0.5000"), yield_factor=Decimal("0.80"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TOF-REG"].id, rm_id=rm_map["RM-SOY-001"].id, quantity_per_unit=Decimal("0.0200"), yield_factor=Decimal("1.00"), effective_from=eff),
        BOM(fg_id=fg_map["FG-TOF-REG"].id, rm_id=rm_map["RM-SES-001"].id, quantity_per_unit=Decimal("0.0050"), yield_factor=Decimal("1.00"), effective_from=eff),

        # Chicken Teriyaki: 0.150 kg chicken (yield 0.80), 0.220 kg rice, 0.020 L soy, 0.005 kg sesame
        BOM(fg_id=fg_map["FG-CHK-REG"].id, rm_id=rm_map["RM-CHK-001"].id, quantity_per_unit=Decimal("0.1500"), yield_factor=Decimal("0.80"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CHK-REG"].id, rm_id=rm_map["RM-RIC-001"].id, quantity_per_unit=Decimal("0.2200"), yield_factor=Decimal("0.95"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CHK-REG"].id, rm_id=rm_map["RM-SOY-001"].id, quantity_per_unit=Decimal("0.0200"), yield_factor=Decimal("1.00"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CHK-REG"].id, rm_id=rm_map["RM-SES-001"].id, quantity_per_unit=Decimal("0.0050"), yield_factor=Decimal("1.00"), effective_from=eff),

        # CNY Special: salmon + tuna + avocado + rice + soy + sesame (premium combo)
        BOM(fg_id=fg_map["FG-CNY-REG"].id, rm_id=rm_map["RM-SAL-001"].id, quantity_per_unit=Decimal("0.0800"), yield_factor=Decimal("0.85"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CNY-REG"].id, rm_id=rm_map["RM-TUN-001"].id, quantity_per_unit=Decimal("0.0800"), yield_factor=Decimal("0.85"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CNY-REG"].id, rm_id=rm_map["RM-RIC-001"].id, quantity_per_unit=Decimal("0.2000"), yield_factor=Decimal("0.95"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CNY-REG"].id, rm_id=rm_map["RM-AVO-001"].id, quantity_per_unit=Decimal("0.5000"), yield_factor=Decimal("0.80"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CNY-REG"].id, rm_id=rm_map["RM-SOY-001"].id, quantity_per_unit=Decimal("0.0200"), yield_factor=Decimal("1.00"), effective_from=eff),
        BOM(fg_id=fg_map["FG-CNY-REG"].id, rm_id=rm_map["RM-SES-001"].id, quantity_per_unit=Decimal("0.0050"), yield_factor=Decimal("1.00"), effective_from=eff),
    ]
    db.add_all(bom_rows)
    db.flush()

    # ------------------------------------------------------------------
    # 6. DEMAND PROFILES
    # ------------------------------------------------------------------
    profiles = [
        DemandProfile(profile_code="PRF-GLOBAL", profile_name="Standard Week", mon_pct=Decimal("12.00"), tue_pct=Decimal("12.00"), wed_pct=Decimal("14.00"), thu_pct=Decimal("14.00"), fri_pct=Decimal("18.00"), sat_pct=Decimal("20.00"), sun_pct=Decimal("10.00"), description="Default weekday distribution — weekend-heavy"),
        DemandProfile(profile_code="PRF-HOLIDAY", profile_name="Holiday Week", mon_pct=Decimal("14.00"), tue_pct=Decimal("14.00"), wed_pct=Decimal("14.00"), thu_pct=Decimal("14.00"), fri_pct=Decimal("16.00"), sat_pct=Decimal("16.00"), sun_pct=Decimal("12.00"), description="More even spread during holidays"),
        DemandProfile(profile_code="PRF-CNY", profile_name="CNY Week", mon_pct=Decimal("8.00"), tue_pct=Decimal("10.00"), wed_pct=Decimal("12.00"), thu_pct=Decimal("15.00"), fri_pct=Decimal("20.00"), sat_pct=Decimal("25.00"), sun_pct=Decimal("10.00"), description="CNY eve + day heavy"),
        DemandProfile(profile_code="PRF-PROMO", profile_name="Promotion Week", mon_pct=Decimal("10.00"), tue_pct=Decimal("10.00"), wed_pct=Decimal("12.00"), thu_pct=Decimal("14.00"), fri_pct=Decimal("18.00"), sat_pct=Decimal("22.00"), sun_pct=Decimal("14.00"), description="Promo-driven weekend surge"),
    ]
    db.add_all(profiles)
    db.flush()
    prf_map = {p.profile_code: p for p in profiles}

    # ------------------------------------------------------------------
    # 7. DEMAND EVENTS
    # ------------------------------------------------------------------
    events = [
        DemandEvent(event_name="Chinese New Year 2026", event_type="holiday", start_date=date(2026, 2, 14), end_date=date(2026, 2, 21), adjustment_factor=Decimal("1.40"), demand_profile_id=prf_map["PRF-CNY"].id, is_recurring=True, notes="Week-long CNY celebration"),
        DemandEvent(event_name="Valentine's Day 2026", event_type="holiday", start_date=date(2026, 2, 13), end_date=date(2026, 2, 15), adjustment_factor=Decimal("1.25"), is_recurring=True),
        DemandEvent(event_name="Hari Raya Aidilfitri 2026", event_type="holiday", start_date=date(2026, 3, 28), end_date=date(2026, 4, 3), adjustment_factor=Decimal("0.60"), demand_profile_id=prf_map["PRF-HOLIDAY"].id, is_recurring=True, notes="Lower footfall during Raya week"),
        DemandEvent(event_name="Buy 1 Free 1 Promo", event_type="promotion", start_date=date(2026, 3, 1), end_date=date(2026, 3, 7), adjustment_factor=Decimal("1.80"), affected_fg_id=fg_map["FG-TOF-REG"].id, demand_profile_id=prf_map["PRF-PROMO"].id, notes="Vegetarian bowl promotion"),
        DemandEvent(event_name="Mid-Year Sale", event_type="promotion", start_date=date(2026, 6, 15), end_date=date(2026, 6, 21), adjustment_factor=Decimal("1.30"), demand_profile_id=prf_map["PRF-PROMO"].id),
        DemandEvent(event_name="Shop Renovation Closure", event_type="closure", start_date=date(2026, 9, 1), end_date=date(2026, 9, 7), adjustment_factor=Decimal("0.00"), notes="Planned renovation — zero sales"),
        DemandEvent(event_name="Christmas 2026", event_type="seasonal", start_date=date(2026, 12, 20), end_date=date(2026, 12, 27), adjustment_factor=Decimal("1.20"), demand_profile_id=prf_map["PRF-HOLIDAY"].id, is_recurring=True),
    ]
    db.add_all(events)
    db.flush()
    evt_map = {e.event_name: e for e in events}

    # ------------------------------------------------------------------
    # 8. SALES HISTORY (26 weeks, ending last Monday)
    # ------------------------------------------------------------------
    import random
    random.seed(42)  # reproducible

    last_monday = monday_of_week(today)
    base_weekly = {
        "FG-SAL-REG": 85,
        "FG-TUN-REG": 60,
        "FG-TOF-REG": 45,
        "FG-CHK-REG": 70,
        "FG-CNY-REG": 15,
    }

    sales_rows = []
    for week_offset in range(26, 0, -1):
        week_start = last_monday - timedelta(weeks=week_offset)
        for sku, base_qty in base_weekly.items():
            # Add ±15% random noise
            noise = random.uniform(0.85, 1.15)
            qty = max(1, int(base_qty * noise))

            # Check if any event overlaps this week
            event_id = None
            week_end = week_start + timedelta(days=6)
            for evt in events:
                if evt.start_date <= week_end and evt.end_date >= week_start:
                    if evt.affected_fg_id is None or evt.affected_fg_id == fg_map[sku].id:
                        qty = max(1, int(qty * float(evt.adjustment_factor)))
                        event_id = evt.id
                        break

            sales_rows.append(SalesHistory(
                fg_id=fg_map[sku].id,
                sale_date=week_start,
                week_start_date=week_start,
                quantity_sold=qty,
                event_id=event_id,
            ))

    db.add_all(sales_rows)
    db.flush()

    # ------------------------------------------------------------------
    # 9. PLANNING PARAMETERS
    # ------------------------------------------------------------------
    params = [
        PlanningParameter(param_key="forecast_lookback_weeks", param_value="4", scope_type="global", description="Weeks of history for moving average forecast"),
        PlanningParameter(param_key="forecast_horizon_weeks", param_value="8", scope_type="global", description="Weeks to forecast ahead"),
        PlanningParameter(param_key="safety_buffer_pct", param_value="10", scope_type="global", description="Default safety buffer % on net requirements"),
        PlanningParameter(param_key="safety_buffer_pct", param_value="20", scope_type="category", scope_id="Protein", description="Higher buffer for perishable proteins"),
        PlanningParameter(param_key="safety_buffer_pct", param_value="5", scope_type="category", scope_id="Dry", description="Lower buffer for shelf-stable items"),
        PlanningParameter(param_key="coverage_critical_days", param_value="1", scope_type="global", description="Days below which coverage is CRITICAL"),
        PlanningParameter(param_key="coverage_low_days", param_value="3", scope_type="global", description="Days below which coverage is LOW"),
        PlanningParameter(param_key="volatility_cv_threshold", param_value="0.25", scope_type="global", description="CV threshold for HIGH volatility flag"),
        PlanningParameter(param_key="volatility_lookback_weeks", param_value="12", scope_type="global", description="Weeks for volatility calculation"),
        PlanningParameter(param_key="order_lead_buffer_days", param_value="1", scope_type="global", description="Extra days added to supplier lead time for ordering"),
        PlanningParameter(param_key="expiry_alert_horizon_days", param_value="30", scope_type="global", description="Days ahead to scan for expiry risks"),
        # Service level Z factors for safety stock calculation
        PlanningParameter(param_key="service_level_z", param_value="1.65", scope_type="global", description="Default service level Z factor (95%)"),
        PlanningParameter(param_key="service_level_z", param_value="2.33", scope_type="category", scope_id="Protein", description="99% service level for proteins"),
        PlanningParameter(param_key="service_level_z", param_value="1.65", scope_type="category", scope_id="Base", description="95% service level for base items"),
        PlanningParameter(param_key="service_level_z", param_value="1.96", scope_type="category", scope_id="Topping", description="97.5% service level for toppings"),
    ]
    db.add_all(params)
    db.flush()

    # ------------------------------------------------------------------
    # 10. PURCHASE ORDERS + LINE ITEMS
    # ------------------------------------------------------------------
    po1 = PurchaseOrder(po_number="PO-2026-001", supplier_id=sup_map["SUP-OCN"].id, order_date=today - timedelta(days=10), expected_delivery=today - timedelta(days=7), actual_delivery=today - timedelta(days=7), status="delivered", total_cost=Decimal("1200.00"))
    po2 = PurchaseOrder(po_number="PO-2026-002", supplier_id=sup_map["SUP-ADG"].id, order_date=today - timedelta(days=5), expected_delivery=today + timedelta(days=2), status="confirmed", total_cost=Decimal("637.50"))
    po3 = PurchaseOrder(po_number="PO-2026-003", supplier_id=sup_map["SUP-GRN"].id, order_date=today - timedelta(days=2), expected_delivery=today + timedelta(days=1), status="submitted", total_cost=Decimal("340.00"))
    db.add_all([po1, po2, po3])
    db.flush()

    lines = [
        POLineItem(po_id=po1.id, rm_id=rm_map["RM-SAL-001"].id, ordered_qty=Decimal("15.000"), unit_cost=Decimal("48.00"), received_qty=Decimal("15.000"), line_status="received"),
        POLineItem(po_id=po1.id, rm_id=rm_map["RM-TUN-001"].id, ordered_qty=Decimal("8.000"), unit_cost=Decimal("62.00"), received_qty=Decimal("8.000"), line_status="received"),
        POLineItem(po_id=po2.id, rm_id=rm_map["RM-RIC-001"].id, ordered_qty=Decimal("50.000"), unit_cost=Decimal("8.50"), received_qty=None, line_status="ordered"),
        POLineItem(po_id=po2.id, rm_id=rm_map["RM-SOY-001"].id, ordered_qty=Decimal("12.000"), unit_cost=Decimal("12.00"), received_qty=None, line_status="ordered"),
        POLineItem(po_id=po3.id, rm_id=rm_map["RM-AVO-001"].id, ordered_qty=Decimal("40.000"), unit_cost=Decimal("4.50"), received_qty=None, line_status="ordered"),
        POLineItem(po_id=po3.id, rm_id=rm_map["RM-TOF-001"].id, ordered_qty=Decimal("20.000"), unit_cost=Decimal("6.50"), received_qty=None, line_status="ordered"),
    ]
    db.add_all(lines)
    db.flush()

    # ------------------------------------------------------------------
    # 11. INVENTORY BATCHES (current stock from delivered POs + manual)
    # ------------------------------------------------------------------
    batches = [
        # From PO-2026-001 (delivered)
        InventoryBatch(batch_code="B-SAL-20260128-001", rm_id=rm_map["RM-SAL-001"].id, supplier_id=sup_map["SUP-OCN"].id, po_line_id=lines[0].id, quantity_received=Decimal("15.000"), quantity_remaining=Decimal("8.500"), received_date=today - timedelta(days=7), expiry_date=today + timedelta(days=23), batch_cost=Decimal("48.00"), stock_category="Unrestricted", storage_location="Main Fridge"),
        InventoryBatch(batch_code="B-TUN-20260128-001", rm_id=rm_map["RM-TUN-001"].id, supplier_id=sup_map["SUP-OCN"].id, po_line_id=lines[1].id, quantity_received=Decimal("8.000"), quantity_remaining=Decimal("5.200"), received_date=today - timedelta(days=7), expiry_date=today + timedelta(days=53), batch_cost=Decimal("62.00"), stock_category="Unrestricted", storage_location="Freezer A"),

        # Older stock (manual receipts)
        InventoryBatch(batch_code="B-RIC-20260115-001", rm_id=rm_map["RM-RIC-001"].id, supplier_id=sup_map["SUP-ADG"].id, quantity_received=Decimal("50.000"), quantity_remaining=Decimal("18.000"), received_date=today - timedelta(days=23), batch_cost=Decimal("8.50"), stock_category="Unrestricted", storage_location="Dry Store"),
        InventoryBatch(batch_code="B-SOY-20260101-001", rm_id=rm_map["RM-SOY-001"].id, supplier_id=sup_map["SUP-ADG"].id, quantity_received=Decimal("12.000"), quantity_remaining=Decimal("4.500"), received_date=today - timedelta(days=37), batch_cost=Decimal("12.00"), stock_category="Unrestricted", storage_location="Dry Store"),
        InventoryBatch(batch_code="B-SES-20260101-001", rm_id=rm_map["RM-SES-001"].id, supplier_id=sup_map["SUP-ADG"].id, quantity_received=Decimal("4.000"), quantity_remaining=Decimal("2.800"), received_date=today - timedelta(days=37), batch_cost=Decimal("22.00"), stock_category="Unrestricted", storage_location="Dry Store"),
        InventoryBatch(batch_code="B-AVO-20260203-001", rm_id=rm_map["RM-AVO-001"].id, supplier_id=sup_map["SUP-GRN"].id, quantity_received=Decimal("30.000"), quantity_remaining=Decimal("12.000"), received_date=today - timedelta(days=4), expiry_date=today + timedelta(days=3), batch_cost=Decimal("4.50"), stock_category="Unrestricted", storage_location="Main Fridge"),
        InventoryBatch(batch_code="B-TOF-20260201-001", rm_id=rm_map["RM-TOF-001"].id, supplier_id=sup_map["SUP-GRN"].id, quantity_received=Decimal("10.000"), quantity_remaining=Decimal("3.500"), received_date=today - timedelta(days=6), expiry_date=today + timedelta(days=54), batch_cost=Decimal("6.50"), stock_category="Unrestricted", storage_location="Main Fridge"),
        InventoryBatch(batch_code="B-CHK-20260125-001", rm_id=rm_map["RM-CHK-001"].id, supplier_id=sup_map["SUP-OCN"].id, quantity_received=Decimal("20.000"), quantity_remaining=Decimal("7.000"), received_date=today - timedelta(days=13), expiry_date=today + timedelta(days=167), batch_cost=Decimal("14.00"), stock_category="Unrestricted", storage_location="Freezer A"),

        # One near-expiry batch for expiry risk testing
        InventoryBatch(batch_code="B-SAL-20260120-001", rm_id=rm_map["RM-SAL-001"].id, supplier_id=sup_map["SUP-OCN"].id, quantity_received=Decimal("10.000"), quantity_remaining=Decimal("2.000"), received_date=today - timedelta(days=18), expiry_date=today + timedelta(days=2), batch_cost=Decimal("48.00"), stock_category="Unrestricted", storage_location="Main Fridge"),
    ]
    db.add_all(batches)
    db.flush()

    # ------------------------------------------------------------------
    # 12. AOP TARGETS (FY2026 — quarterly by product)
    # ------------------------------------------------------------------
    quarters = [
        (date(2026, 1, 1), date(2026, 3, 31), "Q1"),
        (date(2026, 4, 1), date(2026, 6, 30), "Q2"),
        (date(2026, 7, 1), date(2026, 9, 30), "Q3"),
        (date(2026, 10, 1), date(2026, 12, 31), "Q4"),
    ]
    quarterly_targets = {
        "FG-SAL-REG": (1100, Decimal("25190.00")),
        "FG-TUN-REG": (780, Decimal("19422.00")),
        "FG-TOF-REG": (585, Decimal("11056.50")),
        "FG-CHK-REG": (910, Decimal("18109.00")),
        "FG-CNY-REG": (200, Decimal("5780.00")),
    }
    aop_rows = []
    for sku, (qty, rev) in quarterly_targets.items():
        for start, end, _ in quarters:
            aop_rows.append(AOPTarget(
                fg_id=fg_map[sku].id,
                period_type="quarterly",
                period_start=start,
                period_end=end,
                target_qty=qty,
                target_revenue=rev,
                fiscal_year=2026,
            ))
    db.add_all(aop_rows)
    db.flush()

    db.commit()
    print(f"Seed complete:")
    print(f"  {len(fgs)} finished goods")
    print(f"  {len(rms)} raw materials")
    print(f"  {len(suppliers)} suppliers")
    print(f"  {len(rm_suppliers)} rm-supplier links")
    print(f"  {len(bom_rows)} BOM rows")
    print(f"  {len(profiles)} demand profiles")
    print(f"  {len(events)} demand events")
    print(f"  {len(sales_rows)} sales history rows")
    print(f"  {len(params)} planning parameters")
    print(f"  {len([po1, po2, po3])} purchase orders, {len(lines)} line items")
    print(f"  {len(batches)} inventory batches")
    print(f"  {len(aop_rows)} AOP targets")

    # ------------------------------------------------------------------
    # STORAGE LOCATIONS
    # ------------------------------------------------------------------
    storage_locs = [
        StorageLocation(name="Dry Store", description="Ambient temperature storage for dry goods"),
        StorageLocation(name="Cold Room", description="Refrigerated storage (2-8°C)"),
        StorageLocation(name="Freezer", description="Frozen storage (-18°C and below)"),
        StorageLocation(name="Ambient Shelf", description="Open shelf storage at room temperature"),
        StorageLocation(name="Staging Area", description="Temporary holding area for incoming/outgoing goods"),
    ]
    db.add_all(storage_locs)
    db.commit()
    print(f"  {len(storage_locs)} storage locations")


if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed(db)
    except Exception as e:
        db.rollback()
        print(f"Error: {e}")
        raise
    finally:
        db.close()
