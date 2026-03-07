"""P2: BOM Explosion — convert FG forecasts into RM gross/net requirements."""

from datetime import date, timedelta
from decimal import Decimal
from typing import Dict, List, Optional, Tuple
from collections import defaultdict

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.finished_good import FinishedGood
from app.models.raw_material import RawMaterial
from app.models.bom import BOM
from app.models.forecast import Forecast
from app.models.forecast_working import ForecastWorking
from app.models.inventory_batch import InventoryBatch
from app.schemas.computed import RMRequirementItem
from .base import BaseService


def _monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


class BOMExplosionService(BaseService):
    """Explode forecasts through BOM to get raw material requirements."""

    def explode(
        self,
        fg_id: Optional[int] = None,
        weeks: Optional[int] = None,
    ) -> List[RMRequirementItem]:
        """BOM explosion: forecast × BOM → RM requirements.

        For each FG forecast week:
        1. Get current BOM lines (effective_to IS NULL, is_optional = FALSE)
        2. gross = forecasted_qty × quantity_per_unit ÷ yield_factor
        3. Aggregate per RM across all FGs per week
        4. Apply safety buffer: total = gross × (1 + safety_buffer_pct / 100)
        """
        today = date.today()
        start = _monday_of(today)

        if weeks is None:
            weeks = self.get_parameter_int("forecast_horizon_weeks", default=8)

        end = start + timedelta(weeks=weeks)

        # Get latest forecasts per (fg_id, week_start_date)
        forecasts = self._get_latest_forecasts(fg_id, start, end)
        if not forecasts:
            return []

        # Get current BOM lines
        bom_lines = self._get_current_bom(fg_id)
        if not bom_lines:
            return []

        # Explode: aggregate per (rm_id, week_start_date)
        # Key: (rm_id, week_start_date) -> gross requirement
        rm_weekly: Dict[Tuple[int, date], Decimal] = defaultdict(Decimal)

        for fc in forecasts:
            for bom in bom_lines:
                if bom.fg_id != fc.fg_id:
                    continue
                # gross = forecasted_qty × quantity_per_unit ÷ yield_factor
                gross = (
                    Decimal(str(fc.forecasted_qty))
                    * bom.quantity_per_unit
                    / bom.yield_factor
                )
                rm_weekly[(bom.rm_id, fc.week_start_date)] += gross

        # Build result items
        results = []
        for (rm_id, week_start), gross in sorted(rm_weekly.items(), key=lambda x: (x[0][1], x[0][0])):
            rm = self.db.get(RawMaterial, rm_id)
            if not rm:
                continue

            # Safety buffer via scope resolution: material -> category -> global
            buffer_pct = self.get_parameter_float(
                "safety_buffer_pct",
                scope_type="material",
                scope_id=str(rm_id),
                default=0.0,
            )
            if buffer_pct == 0.0:
                buffer_pct = self.get_parameter_float(
                    "safety_buffer_pct",
                    scope_type="category",
                    scope_id=rm.category,
                    default=0.0,
                )
            if buffer_pct == 0.0:
                buffer_pct = self.get_parameter_float(
                    "safety_buffer_pct",
                    default=10.0,
                )

            safety = gross * Decimal(str(buffer_pct)) / Decimal("100")
            total = gross + safety

            # Available stock (Unrestricted, not expired)
            available = self._get_available_stock(rm_id)

            # In-transit from open POs
            in_transit = self._get_in_transit(rm_id)

            net = max(Decimal("0"), total - available - in_transit)

            results.append(RMRequirementItem(
                rm_id=rm_id,
                rm_name=rm.rm_name,
                rm_sku=rm.rm_sku,
                unit_of_measure=rm.unit_of_measure,
                week_start_date=week_start,
                gross_requirement=gross.quantize(Decimal("0.001")),
                safety_buffer=safety.quantize(Decimal("0.001")),
                total_requirement=total.quantize(Decimal("0.001")),
                available_stock=available.quantize(Decimal("0.001")),
                in_transit_qty=in_transit.quantize(Decimal("0.001")),
                net_requirement=net.quantize(Decimal("0.001")),
            ))

        return results

    def _get_latest_forecasts(
        self, fg_id: Optional[int], start: date, end: date
    ) -> list:
        """Get forecasts — merge working + statistical, preferring working per (fg_id, week).

        Working forecasts take priority for any (fg_id, week_start_date) they cover.
        Statistical forecasts fill in all remaining (fg_id, week) combinations.
        """
        working = self._get_working_forecasts(fg_id, start, end)
        statistical = self._get_statistical_forecasts(fg_id, start, end)

        if not working:
            return statistical
        if not statistical:
            return working

        # Merge: working wins for any (fg_id, week_start_date) it covers
        working_keys = {(w.fg_id, w.week_start_date) for w in working}
        merged = list(working)
        for s in statistical:
            if (s.fg_id, s.week_start_date) not in working_keys:
                merged.append(s)
        return merged

    def _get_working_forecasts(
        self, fg_id: Optional[int], start: date, end: date
    ) -> List[ForecastWorking]:
        """Get from forecast_working table (one row per fg/week)."""
        stmt = select(ForecastWorking).where(
            ForecastWorking.week_start_date >= start,
            ForecastWorking.week_start_date < end,
        )
        if fg_id:
            stmt = stmt.where(ForecastWorking.fg_id == fg_id)
        return list(self.db.execute(stmt).scalars().all())

    def _get_statistical_forecasts(
        self, fg_id: Optional[int], start: date, end: date
    ) -> List[Forecast]:
        """Get the latest forecast per (fg_id, week_start_date) from forecast table."""
        sub = (
            select(
                Forecast.fg_id,
                Forecast.week_start_date,
                func.max(Forecast.created_at).label("max_created"),
            )
            .where(
                Forecast.week_start_date >= start,
                Forecast.week_start_date < end,
            )
            .group_by(Forecast.fg_id, Forecast.week_start_date)
        )
        if fg_id:
            sub = sub.where(Forecast.fg_id == fg_id)
        sub = sub.subquery()

        stmt = (
            select(Forecast)
            .join(
                sub,
                (Forecast.fg_id == sub.c.fg_id)
                & (Forecast.week_start_date == sub.c.week_start_date)
                & (Forecast.created_at == sub.c.max_created),
            )
        )
        return list(self.db.execute(stmt).scalars().all())

    def _get_current_bom(self, fg_id: Optional[int] = None) -> List[BOM]:
        """Get active BOM lines (effective_to IS NULL, not optional)."""
        stmt = select(BOM).where(
            BOM.effective_to.is_(None),
            BOM.is_optional == False,
        )
        if fg_id:
            stmt = stmt.where(BOM.fg_id == fg_id)
        return list(self.db.execute(stmt).scalars().all())

    def _get_available_stock(self, rm_id: int) -> Decimal:
        """Sum Unrestricted, non-expired batch quantity_remaining."""
        today = date.today()
        stmt = (
            select(func.coalesce(func.sum(InventoryBatch.quantity_remaining), 0))
            .where(
                InventoryBatch.rm_id == rm_id,
                InventoryBatch.stock_category == "Unrestricted",
                InventoryBatch.quantity_remaining > 0,
            )
            .where(
                (InventoryBatch.expiry_date.is_(None))
                | (InventoryBatch.expiry_date > today)
            )
        )
        return Decimal(str(self.db.execute(stmt).scalar()))

    def _get_in_transit(self, rm_id: int) -> Decimal:
        """Sum ordered_qty - received_qty from open PO lines."""
        from app.models.purchase_order import POLineItem, PurchaseOrder

        stmt = (
            select(
                func.coalesce(
                    func.sum(
                        POLineItem.ordered_qty
                        - func.coalesce(POLineItem.received_qty, 0)
                    ),
                    0,
                )
            )
            .join(PurchaseOrder, POLineItem.po_id == PurchaseOrder.id)
            .where(
                POLineItem.rm_id == rm_id,
                PurchaseOrder.status.in_(["submitted", "confirmed"]),
                POLineItem.line_status.in_(["ordered", "partial"]),
            )
        )
        return Decimal(str(self.db.execute(stmt).scalar()))
