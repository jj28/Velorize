"""P8: AOP Variance & Product Margin analysis."""

from datetime import date, timedelta
from decimal import Decimal
from typing import List, Optional
from collections import defaultdict

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.finished_good import FinishedGood
from app.models.raw_material import RawMaterial
from app.models.bom import BOM
from app.models.rm_supplier import RMSupplier
from app.models.aop import AOPTarget
from app.models.forecast import Forecast
from app.models.sales_history import SalesHistory
from app.schemas.computed import ProductMarginItem, AOPVarianceItem
from .base import BaseService


class AOPMarginService(BaseService):
    """Product margin and AOP variance calculations."""

    def compute_product_margin(
        self,
        fg_id: Optional[int] = None,
    ) -> List[ProductMarginItem]:
        """Calculate unit COGS and margin per FG via BOM × supplier costs.

        unit_cogs = SUM((qty_per_unit / yield_factor) × preferred supplier unit_cost)
        margin = selling_price - unit_cogs
        """
        if fg_id:
            fgs = [self.db.get(FinishedGood, fg_id)]
            fgs = [fg for fg in fgs if fg]
        else:
            stmt = select(FinishedGood).where(FinishedGood.is_active == True)
            fgs = list(self.db.execute(stmt).scalars().all())

        today = date.today()
        thirty_days_ago = today - timedelta(days=30)

        # Get all current BOM lines in one query
        fg_ids = [fg.id for fg in fgs]
        bom_stmt = select(BOM).where(
            BOM.fg_id.in_(fg_ids),
            BOM.effective_to.is_(None),
            BOM.is_optional == False,
        )
        all_bom_lines = list(self.db.execute(bom_stmt).scalars().all())

        # Group BOM lines by fg_id
        bom_by_fg: dict[int, list] = defaultdict(list)
        for bom in all_bom_lines:
            bom_by_fg[bom.fg_id].append(bom)

        # Batch-fetch all RM data and supplier costs
        all_rm_ids = list({bom.rm_id for bom in all_bom_lines})
        if all_rm_ids:
            rm_stmt = select(RawMaterial).where(RawMaterial.id.in_(all_rm_ids))
            rm_map = {rm.id: rm for rm in self.db.execute(rm_stmt).scalars().all()}

            # Batch-fetch preferred supplier costs
            cost_stmt = (
                select(RMSupplier.rm_id, RMSupplier.unit_cost)
                .where(
                    RMSupplier.rm_id.in_(all_rm_ids),
                    RMSupplier.is_preferred == True,
                    RMSupplier.effective_to.is_(None),
                )
            )
            cost_map = {rm_id: cost for rm_id, cost in self.db.execute(cost_stmt).all()}

            # Batch-check cost changes
            changed_stmt = (
                select(RMSupplier.rm_id)
                .where(
                    RMSupplier.rm_id.in_(all_rm_ids),
                    RMSupplier.effective_from >= thirty_days_ago,
                )
                .distinct()
            )
            changed_rm_ids = set(self.db.execute(changed_stmt).scalars().all())
        else:
            rm_map = {}
            cost_map = {}
            changed_rm_ids = set()

        results = []
        for fg in fgs:
            bom_lines = bom_by_fg.get(fg.id, [])
            if not bom_lines:
                continue

            total_cogs = Decimal("0")
            top_cost = Decimal("0")
            top_cost_driver = "N/A"
            cost_changed = False

            for bom in bom_lines:
                supplier_cost = cost_map.get(bom.rm_id)
                if supplier_cost is None:
                    continue

                line_cost = (bom.quantity_per_unit / bom.yield_factor) * supplier_cost
                total_cogs += line_cost

                if line_cost > top_cost:
                    top_cost = line_cost
                    rm = rm_map.get(bom.rm_id)
                    top_cost_driver = rm.rm_name if rm else f"RM-{bom.rm_id}"

                if bom.rm_id in changed_rm_ids:
                    cost_changed = True

            margin = fg.selling_price - total_cogs
            margin_pct = (margin / fg.selling_price * 100) if fg.selling_price > 0 else Decimal("0")

            results.append(ProductMarginItem(
                fg_id=fg.id,
                fg_sku=fg.fg_sku,
                fg_name=fg.fg_name,
                category=fg.category,
                selling_price=fg.selling_price,
                unit_cogs=total_cogs.quantize(Decimal("0.01")),
                unit_margin=margin.quantize(Decimal("0.01")),
                margin_pct=margin_pct.quantize(Decimal("0.01")),
                top_cost_driver=top_cost_driver,
                cost_change_flag=cost_changed,
            ))

        return results

    def compute_aop_variance(
        self,
        fg_id: Optional[int] = None,
        fiscal_year: int = 2026,
    ) -> List[AOPVarianceItem]:
        """Compare AOP targets vs latest forecast + actuals.

        Status: On Track (>= -5% qty), At Risk (-5 to -15%), Behind (< -15%)
        """
        stmt = select(AOPTarget).where(AOPTarget.fiscal_year == fiscal_year)
        if fg_id:
            stmt = stmt.where(AOPTarget.fg_id == fg_id)
        targets = list(self.db.execute(stmt).scalars().all())

        today = date.today()
        fy_start = date(fiscal_year, 1, 1)

        results = []
        for target in targets:
            # Get forecast for this period
            forecast_qty = self._get_period_forecast(
                target.fg_id, target.period_start, target.period_end
            )

            # Get actual sales for this period (if in the past)
            actual_qty = None
            if target.period_start <= today:
                actual_end = min(target.period_end, today)
                actual_qty = self._get_period_actuals(
                    target.fg_id, target.period_start, actual_end
                )

            # Compute variances
            qty_variance = forecast_qty - target.target_qty
            qty_variance_pct = (
                Decimal(str(qty_variance)) / Decimal(str(target.target_qty)) * 100
                if target.target_qty > 0 else Decimal("0")
            )

            # Revenue calculations
            fg = self.db.get(FinishedGood, target.fg_id) if target.fg_id else None
            price = fg.selling_price if fg else Decimal("0")
            forecast_revenue = Decimal(str(forecast_qty)) * price
            actual_revenue = Decimal(str(actual_qty)) * price if actual_qty is not None else None

            revenue_variance_pct = (
                (forecast_revenue - target.target_revenue) / target.target_revenue * 100
                if target.target_revenue > 0 else Decimal("0")
            )

            # Margin (from product margin if available)
            fg_name = fg.fg_name if fg else None
            category = fg.category if fg else target.category

            # Status
            if qty_variance_pct >= Decimal("-5"):
                status = "On Track"
            elif qty_variance_pct >= Decimal("-15"):
                status = "At Risk"
            else:
                status = "Behind"

            # YTD tracking
            ytd_actual = None
            ytd_target = None
            ytd_attainment = None
            if target.fg_id and fy_start <= today:
                ytd_actual = self._get_period_actuals(
                    target.fg_id, fy_start, today
                )
                # Sum all targets for this FG from fy_start to current period
                ytd_target = self._get_ytd_target(target.fg_id, fiscal_year, today)
                if ytd_target and ytd_target > 0 and ytd_actual is not None:
                    ytd_attainment = Decimal(str(ytd_actual)) / Decimal(str(ytd_target)) * 100

            results.append(AOPVarianceItem(
                fg_id=target.fg_id,
                fg_name=fg_name,
                category=category,
                period_start=target.period_start,
                period_end=target.period_end,
                target_qty=target.target_qty,
                forecast_qty=forecast_qty,
                actual_qty=actual_qty,
                qty_variance=qty_variance,
                qty_variance_pct=qty_variance_pct.quantize(Decimal("0.01")),
                target_revenue=target.target_revenue,
                forecast_revenue=forecast_revenue.quantize(Decimal("0.01")),
                actual_revenue=actual_revenue.quantize(Decimal("0.01")) if actual_revenue is not None else None,
                revenue_variance_pct=revenue_variance_pct.quantize(Decimal("0.01")),
                target_margin_pct=target.target_margin_pct,
                status=status,
                ytd_actual_qty=ytd_actual,
                ytd_target_qty=ytd_target,
                ytd_attainment_pct=ytd_attainment.quantize(Decimal("0.01")) if ytd_attainment else None,
            ))

        return results

    def _get_period_forecast(self, fg_id: Optional[int], start: date, end: date) -> int:
        if not fg_id:
            return 0
        # Get latest forecast per week within period
        sub = (
            select(
                Forecast.fg_id,
                Forecast.week_start_date,
                func.max(Forecast.created_at).label("max_created"),
            )
            .where(
                Forecast.fg_id == fg_id,
                Forecast.week_start_date >= start,
                Forecast.week_start_date <= end,
            )
            .group_by(Forecast.fg_id, Forecast.week_start_date)
            .subquery()
        )
        stmt = (
            select(func.coalesce(func.sum(Forecast.forecasted_qty), 0))
            .join(
                sub,
                (Forecast.fg_id == sub.c.fg_id)
                & (Forecast.week_start_date == sub.c.week_start_date)
                & (Forecast.created_at == sub.c.max_created),
            )
        )
        return self.db.execute(stmt).scalar() or 0

    def _get_period_actuals(self, fg_id: Optional[int], start: date, end: date) -> Optional[int]:
        if not fg_id:
            return None
        stmt = (
            select(func.coalesce(func.sum(SalesHistory.quantity_sold), 0))
            .where(
                SalesHistory.fg_id == fg_id,
                SalesHistory.sale_date >= start,
                SalesHistory.sale_date <= end,
            )
        )
        return self.db.execute(stmt).scalar() or 0

    def _get_ytd_target(self, fg_id: int, fiscal_year: int, current_date: date) -> Optional[int]:
        stmt = (
            select(func.coalesce(func.sum(AOPTarget.target_qty), 0))
            .where(
                AOPTarget.fg_id == fg_id,
                AOPTarget.fiscal_year == fiscal_year,
                AOPTarget.period_start <= current_date,
            )
        )
        return self.db.execute(stmt).scalar() or 0
