"""Dashboard KPIs, trends, YOY comparison, and Pareto SKU analysis."""

from datetime import date, timedelta
from decimal import Decimal
from typing import List, Optional
from collections import defaultdict

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.finished_good import FinishedGood
from app.models.sales_history import SalesHistory
from app.models.aop import AOPTarget
from app.models.bom import BOM
from app.schemas.computed import (
    DashboardKPIs, DashboardKPIItem,
    DailySalesTrendItem, YOYComparisonItem,
    ParetoSKUs, ParetoSKUItem, PromotionSuggestion,
    ExecutiveFinancialKPIs, RevenueKPIs,
    MonthlyRevenueTrendItem, CategoryPerformanceItem,
    ABCProductItem, DisposalTrendItem,
)
from .base import BaseService


class DashboardService(BaseService):
    """Dashboard analytics: KPIs, trends, YOY, and Pareto analysis."""

    def compute_dashboard_kpis(self, reference_date: Optional[date] = None) -> DashboardKPIs:
        """Compute 4 dashboard KPI cards: YTD, MTD, MOM, YOY vs AOP."""
        ref = reference_date or date.today()
        year = ref.year

        # ── YTD vs AOP ──
        ytd_start = date(year, 1, 1)
        ytd_actual = self._sum_sales(ytd_start, ref)
        ytd_target = self._sum_aop_target(ytd_start, ref, year)
        ytd_attainment = (
            Decimal(str(ytd_actual)) / Decimal(str(ytd_target)) * 100
            if ytd_target > 0 else Decimal("0")
        )

        # ── MTD vs AOP ──
        mtd_start = date(year, ref.month, 1)
        mtd_actual = self._sum_sales(mtd_start, ref)
        # Proportional monthly target: monthly target * (days elapsed / days in month)
        month_target = self._sum_aop_target(mtd_start, self._month_end(ref), year)
        days_in_month = (self._month_end(ref) - mtd_start).days + 1
        days_elapsed = (ref - mtd_start).days + 1
        proportional_target = (
            Decimal(str(month_target)) * Decimal(str(days_elapsed)) / Decimal(str(days_in_month))
            if days_in_month > 0 else Decimal("0")
        )
        mtd_attainment = (
            Decimal(str(mtd_actual)) / proportional_target * 100
            if proportional_target > 0 else Decimal("0")
        )

        # ── MOM Change ──
        # This month total vs last month total
        if ref.month == 1:
            last_month_start = date(year - 1, 12, 1)
            last_month_end = date(year - 1, 12, 31)
        else:
            last_month_start = date(year, ref.month - 1, 1)
            last_month_end = self._month_end(date(year, ref.month - 1, 15))

        this_month_total = self._sum_sales(mtd_start, ref)
        last_month_total = self._sum_sales(last_month_start, last_month_end)
        mom_change = (
            (Decimal(str(this_month_total)) - Decimal(str(last_month_total)))
            / Decimal(str(last_month_total)) * 100
            if last_month_total > 0 else Decimal("0")
        )

        # ── YOY Change ──
        prior_ytd_start = date(year - 1, 1, 1)
        prior_ytd_end = date(year - 1, ref.month, ref.day)
        prior_ytd_actual = self._sum_sales(prior_ytd_start, prior_ytd_end)
        yoy_change = (
            (Decimal(str(ytd_actual)) - Decimal(str(prior_ytd_actual)))
            / Decimal(str(prior_ytd_actual)) * 100
            if prior_ytd_actual > 0 else Decimal("0")
        )

        return DashboardKPIs(
            ytd_vs_aop=DashboardKPIItem(
                label="YTD vs AOP",
                value=Decimal(str(ytd_actual)),
                target=Decimal(str(ytd_target)),
                attainment_pct=ytd_attainment.quantize(Decimal("0.1")),
                direction="up" if ytd_actual >= ytd_target else "down",
            ),
            mtd_vs_aop=DashboardKPIItem(
                label="MTD vs AOP",
                value=Decimal(str(mtd_actual)),
                target=proportional_target.quantize(Decimal("0.1")),
                attainment_pct=mtd_attainment.quantize(Decimal("0.1")),
                direction="up" if mtd_actual >= float(proportional_target) else "down",
            ),
            mom_change=DashboardKPIItem(
                label="MOM Change",
                value=Decimal(str(this_month_total)),
                change_pct=mom_change.quantize(Decimal("0.1")),
                direction="up" if mom_change >= 0 else "down",
            ),
            yoy_change=DashboardKPIItem(
                label="YOY Change",
                value=Decimal(str(ytd_actual)),
                change_pct=yoy_change.quantize(Decimal("0.1")),
                direction="up" if yoy_change >= 0 else "down",
            ),
        )

    def compute_daily_sales_trend(
        self,
        start_date: date,
        end_date: date,
        fg_id: Optional[int] = None,
    ) -> List[DailySalesTrendItem]:
        """Daily sales + AOP daily target for trend chart."""
        # Get daily sales
        stmt = (
            select(
                SalesHistory.sale_date,
                func.sum(SalesHistory.quantity_sold).label("total"),
            )
            .where(
                SalesHistory.sale_date >= start_date,
                SalesHistory.sale_date <= end_date,
            )
            .group_by(SalesHistory.sale_date)
            .order_by(SalesHistory.sale_date)
        )
        if fg_id:
            stmt = stmt.where(SalesHistory.fg_id == fg_id)

        rows = self.db.execute(stmt).all()
        daily_map = {row[0]: int(row[1]) for row in rows}

        # AOP daily target: quarterly target / days in quarter
        year = start_date.year
        aop_daily = self._get_aop_daily_target(year, fg_id)

        results = []
        current = start_date
        while current <= end_date:
            results.append(DailySalesTrendItem(
                date=current,
                total_sold=daily_map.get(current, 0),
                aop_daily_target=aop_daily,
            ))
            current += timedelta(days=1)

        return results

    def compute_yoy_comparison(
        self,
        start_date: date,
        end_date: date,
        fg_id: Optional[int] = None,
    ) -> List[YOYComparisonItem]:
        """Current year vs prior year sales comparison."""
        # Current year daily
        current_daily = self._get_daily_sales(start_date, end_date, fg_id)

        # Prior year: same date range minus 1 year
        prior_start = date(start_date.year - 1, start_date.month, start_date.day)
        prior_end = date(end_date.year - 1, end_date.month, end_date.day)
        prior_daily = self._get_daily_sales(prior_start, prior_end, fg_id)

        results = []
        current = start_date
        prior_current = prior_start
        while current <= end_date:
            results.append(YOYComparisonItem(
                date=current,
                current_year_sales=current_daily.get(current, 0),
                prior_year_sales=prior_daily.get(prior_current, 0),
            ))
            current += timedelta(days=1)
            prior_current += timedelta(days=1)

        return results

    def compute_pareto_skus(self) -> ParetoSKUs:
        """Top sellers historical, MTD, and promotion suggestions."""
        today = date.today()
        mtd_start = date(today.year, today.month, 1)

        # Top 10 historical
        historical = self._top_sellers(limit=10)

        # Top 10 MTD
        mtd = self._top_sellers(start_date=mtd_start, end_date=today, limit=10)

        # Promotion suggestions: expiring RM -> FGs using them -> sort by margin
        suggestions = self._get_promotion_suggestions()

        return ParetoSKUs(
            top_sellers_historical=historical,
            top_sellers_mtd=mtd,
            promotion_suggestions=suggestions,
        )

    # ── Helpers ────────────────────────────────────────────────────

    def _sum_sales(self, start: date, end: date) -> int:
        stmt = (
            select(func.coalesce(func.sum(SalesHistory.quantity_sold), 0))
            .where(
                SalesHistory.sale_date >= start,
                SalesHistory.sale_date <= end,
            )
        )
        return self.db.execute(stmt).scalar() or 0

    def _sum_aop_target(self, start: date, end: date, year: int) -> int:
        stmt = (
            select(func.coalesce(func.sum(AOPTarget.target_qty), 0))
            .where(
                AOPTarget.fiscal_year == year,
                AOPTarget.period_start <= end,
                AOPTarget.period_end >= start,
            )
        )
        return self.db.execute(stmt).scalar() or 0

    def _month_end(self, d: date) -> date:
        if d.month == 12:
            return date(d.year + 1, 1, 1) - timedelta(days=1)
        return date(d.year, d.month + 1, 1) - timedelta(days=1)

    def _get_aop_daily_target(self, year: int, fg_id: Optional[int] = None) -> Decimal:
        """Get AOP daily target = total annual target / 365."""
        stmt = (
            select(func.coalesce(func.sum(AOPTarget.target_qty), 0))
            .where(AOPTarget.fiscal_year == year)
        )
        if fg_id:
            stmt = stmt.where(AOPTarget.fg_id == fg_id)
        total = self.db.execute(stmt).scalar() or 0
        return (Decimal(str(total)) / Decimal("365")).quantize(Decimal("0.1"))

    def _get_daily_sales(self, start: date, end: date, fg_id: Optional[int] = None) -> dict:
        stmt = (
            select(
                SalesHistory.sale_date,
                func.sum(SalesHistory.quantity_sold).label("total"),
            )
            .where(
                SalesHistory.sale_date >= start,
                SalesHistory.sale_date <= end,
            )
            .group_by(SalesHistory.sale_date)
        )
        if fg_id:
            stmt = stmt.where(SalesHistory.fg_id == fg_id)
        rows = self.db.execute(stmt).all()
        return {row[0]: int(row[1]) for row in rows}

    def _top_sellers(
        self,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        limit: int = 10,
    ) -> List[ParetoSKUItem]:
        stmt = (
            select(
                SalesHistory.fg_id,
                func.sum(SalesHistory.quantity_sold).label("total"),
            )
            .group_by(SalesHistory.fg_id)
            .order_by(func.sum(SalesHistory.quantity_sold).desc())
            .limit(limit)
        )
        if start_date:
            stmt = stmt.where(SalesHistory.sale_date >= start_date)
        if end_date:
            stmt = stmt.where(SalesHistory.sale_date <= end_date)

        rows = self.db.execute(stmt).all()
        results = []
        for rank, row in enumerate(rows, 1):
            fg = self.db.get(FinishedGood, row[0])
            if fg:
                results.append(ParetoSKUItem(
                    fg_id=fg.id,
                    fg_name=fg.fg_name,
                    fg_sku=fg.fg_sku,
                    total_qty=int(row[1]),
                    rank=rank,
                ))
        return results

    def _get_promotion_suggestions(self) -> List[PromotionSuggestion]:
        """Find FGs using expiring RMs, sorted by margin for promotion ideas."""
        from app.models.inventory_batch import InventoryBatch
        from app.models.raw_material import RawMaterial

        today = date.today()
        horizon = today + timedelta(days=30)

        # Get expiring batches
        stmt = (
            select(InventoryBatch)
            .where(
                InventoryBatch.stock_category == "Unrestricted",
                InventoryBatch.quantity_remaining > 0,
                InventoryBatch.expiry_date.isnot(None),
                InventoryBatch.expiry_date <= horizon,
                InventoryBatch.expiry_date > today,
            )
        )
        expiring = list(self.db.execute(stmt).scalars().all())

        if not expiring:
            return []

        # Group by RM
        rm_expiry: dict = {}
        for batch in expiring:
            if batch.rm_id not in rm_expiry:
                rm = self.db.get(RawMaterial, batch.rm_id)
                rm_expiry[batch.rm_id] = {
                    "rm_name": rm.rm_name if rm else f"RM-{batch.rm_id}",
                    "days_to_expiry": (batch.expiry_date - today).days,
                    "waste_qty": Decimal("0"),
                }
            rm_expiry[batch.rm_id]["waste_qty"] += batch.quantity_remaining

        # Find FGs using these RMs via BOM
        from .aop_margin_service import AOPMarginService
        margin_svc = AOPMarginService(self.db)
        margins = margin_svc.compute_product_margin()
        margin_map = {m.fg_id: m for m in margins}

        suggestions = []
        seen_fgs = set()

        for rm_id, info in rm_expiry.items():
            stmt = select(BOM).where(
                BOM.rm_id == rm_id,
                BOM.effective_to.is_(None),
            )
            bom_lines = list(self.db.execute(stmt).scalars().all())

            for bom in bom_lines:
                if bom.fg_id in seen_fgs:
                    continue
                seen_fgs.add(bom.fg_id)

                fg = self.db.get(FinishedGood, bom.fg_id)
                if not fg:
                    continue

                margin = margin_map.get(fg.id)
                margin_pct = margin.margin_pct if margin else Decimal("0")

                suggestions.append(PromotionSuggestion(
                    fg_id=fg.id,
                    fg_name=fg.fg_name,
                    fg_sku=fg.fg_sku,
                    margin_pct=margin_pct,
                    expiring_rm_name=info["rm_name"],
                    days_to_expiry=info["days_to_expiry"],
                    waste_risk_qty=info["waste_qty"],
                ))

        # Sort by margin DESC (highest margin first = best to promote)
        suggestions.sort(key=lambda x: x.margin_pct, reverse=True)
        return suggestions[:10]

    # ── Executive Dashboard Methods ────────────────────────────────

    def compute_executive_financial_kpis(self) -> ExecutiveFinancialKPIs:
        """Inventory value, at-risk stock, and disposal waste costs."""
        from app.models.inventory_batch import InventoryBatch

        today = date.today()
        at_risk_horizon = today + timedelta(days=30)
        year_start = date(today.year, 1, 1)
        month_start = date(today.year, today.month, 1)

        inv_stmt = (
            select(func.coalesce(
                func.sum(InventoryBatch.quantity_remaining * func.coalesce(InventoryBatch.batch_cost, 0)), 0
            ))
            .where(
                InventoryBatch.stock_category == "Unrestricted",
                InventoryBatch.quantity_remaining > 0,
            )
        )
        inventory_value = self.db.execute(inv_stmt).scalar() or 0

        at_risk_stmt = (
            select(func.coalesce(
                func.sum(InventoryBatch.quantity_remaining * func.coalesce(InventoryBatch.batch_cost, 0)), 0
            ))
            .where(
                InventoryBatch.stock_category == "Unrestricted",
                InventoryBatch.quantity_remaining > 0,
                InventoryBatch.expiry_date.isnot(None),
                InventoryBatch.expiry_date <= at_risk_horizon,
                InventoryBatch.expiry_date > today,
            )
        )
        at_risk_value = self.db.execute(at_risk_stmt).scalar() or 0

        mtd_disposal_stmt = (
            select(func.coalesce(
                func.sum(InventoryBatch.disposed_qty * func.coalesce(InventoryBatch.batch_cost, 0)), 0
            ))
            .where(
                InventoryBatch.disposed_qty > 0,
                InventoryBatch.disposed_date >= month_start,
                InventoryBatch.disposed_date <= today,
            )
        )
        mtd_disposal_value = self.db.execute(mtd_disposal_stmt).scalar() or 0

        ytd_disposal_stmt = (
            select(func.coalesce(
                func.sum(InventoryBatch.disposed_qty * func.coalesce(InventoryBatch.batch_cost, 0)), 0
            ))
            .where(
                InventoryBatch.disposed_qty > 0,
                InventoryBatch.disposed_date >= year_start,
                InventoryBatch.disposed_date <= today,
            )
        )
        ytd_disposal_value = self.db.execute(ytd_disposal_stmt).scalar() or 0

        return ExecutiveFinancialKPIs(
            inventory_value=Decimal(str(inventory_value)).quantize(Decimal("0.01")),
            at_risk_value=Decimal(str(at_risk_value)).quantize(Decimal("0.01")),
            mtd_disposal_value=Decimal(str(mtd_disposal_value)).quantize(Decimal("0.01")),
            ytd_disposal_value=Decimal(str(ytd_disposal_value)).quantize(Decimal("0.01")),
        )

    def compute_revenue_kpis(self) -> RevenueKPIs:
        """MTD/YTD revenue vs AOP, MOM and YOY growth rates."""
        today = date.today()
        year = today.year
        month_start = date(year, today.month, 1)
        year_start = date(year, 1, 1)

        mtd_revenue = self._sum_revenue(month_start, today)
        ytd_revenue = self._sum_revenue(year_start, today)

        mtd_target = self._sum_aop_revenue(month_start, self._month_end(today), year)
        ytd_target = self._sum_aop_revenue(year_start, date(year, 12, 31), year)

        mtd_attainment = (
            mtd_revenue / mtd_target * 100 if mtd_target > 0 else Decimal("0")
        )
        ytd_attainment = (
            ytd_revenue / ytd_target * 100 if ytd_target > 0 else Decimal("0")
        )

        if today.month == 1:
            last_month_start = date(year - 1, 12, 1)
            last_month_end = date(year - 1, 12, 31)
        else:
            last_month_start = date(year, today.month - 1, 1)
            last_month_end = self._month_end(date(year, today.month - 1, 15))

        last_month_revenue = self._sum_revenue(last_month_start, last_month_end)
        this_month_revenue = self._sum_revenue(month_start, today)
        mom_change = (
            (this_month_revenue - last_month_revenue) / last_month_revenue * 100
            if last_month_revenue > 0 else Decimal("0")
        )

        prior_ytd_start = date(year - 1, 1, 1)
        prior_ytd_end = date(year - 1, today.month, today.day)
        prior_ytd_revenue = self._sum_revenue(prior_ytd_start, prior_ytd_end)
        yoy_change = (
            (ytd_revenue - prior_ytd_revenue) / prior_ytd_revenue * 100
            if prior_ytd_revenue > 0 else Decimal("0")
        )

        return RevenueKPIs(
            mtd_revenue=mtd_revenue.quantize(Decimal("0.01")),
            mtd_target_revenue=mtd_target.quantize(Decimal("0.01")),
            mtd_attainment_pct=mtd_attainment.quantize(Decimal("0.1")),
            ytd_revenue=ytd_revenue.quantize(Decimal("0.01")),
            ytd_target_revenue=ytd_target.quantize(Decimal("0.01")),
            ytd_attainment_pct=ytd_attainment.quantize(Decimal("0.1")),
            mom_change_pct=mom_change.quantize(Decimal("0.1")),
            yoy_change_pct=yoy_change.quantize(Decimal("0.1")),
            mom_direction="up" if mom_change >= 0 else "down",
            yoy_direction="up" if yoy_change >= 0 else "down",
        )

    def compute_monthly_revenue_trend(self, fiscal_year: int) -> List[MonthlyRevenueTrendItem]:
        """12-month revenue chart: actual vs AOP target vs prior year."""
        today = date.today()
        results = []

        for month in range(1, 13):
            month_start = date(fiscal_year, month, 1)
            month_end = self._month_end(month_start)
            is_future = month_start > today

            if is_future:
                actual_revenue = Decimal("0")
            else:
                effective_end = min(month_end, today)
                actual_revenue = self._sum_revenue(month_start, effective_end)

            aop_target = self._sum_aop_revenue(month_start, month_end, fiscal_year)

            prior_start = date(fiscal_year - 1, month, 1)
            prior_end = self._month_end(prior_start)
            prior_revenue = self._sum_revenue(prior_start, prior_end)

            results.append(MonthlyRevenueTrendItem(
                month=month_start.strftime("%b %Y"),
                month_start=month_start,
                actual_revenue=actual_revenue.quantize(Decimal("0.01")),
                aop_target_revenue=aop_target.quantize(Decimal("0.01")),
                prior_year_revenue=prior_revenue.quantize(Decimal("0.01")),
                is_future=is_future,
            ))

        return results

    def compute_sales_by_category(self) -> List[CategoryPerformanceItem]:
        """MTD/YTD revenue, units, and MOM change per product category."""
        today = date.today()
        year = today.year
        month_start = date(year, today.month, 1)
        year_start = date(year, 1, 1)

        cat_stmt = select(FinishedGood.category).where(FinishedGood.category.isnot(None)).distinct()
        categories = [row[0] for row in self.db.execute(cat_stmt).all() if row[0]]

        if today.month == 1:
            last_month_start = date(year - 1, 12, 1)
            last_month_end = date(year - 1, 12, 31)
        else:
            last_month_start = date(year, today.month - 1, 1)
            last_month_end = self._month_end(date(year, today.month - 1, 15))

        results = []
        for cat in categories:
            mtd_rev = self._sum_revenue_by_category(month_start, today, cat)
            ytd_rev = self._sum_revenue_by_category(year_start, today, cat)
            mtd_units = self._sum_units_by_category(month_start, today, cat)
            last_rev = self._sum_revenue_by_category(last_month_start, last_month_end, cat)

            mom_change = (
                (mtd_rev - last_rev) / last_rev * 100 if last_rev > 0 else Decimal("0")
            )

            mtd_target = self._sum_aop_revenue_by_category(month_start, self._month_end(today), year, cat)
            mtd_attainment = (
                mtd_rev / mtd_target * 100 if mtd_target > 0 else Decimal("0")
            )

            results.append(CategoryPerformanceItem(
                category=cat,
                mtd_revenue=mtd_rev.quantize(Decimal("0.01")),
                ytd_revenue=ytd_rev.quantize(Decimal("0.01")),
                mtd_units=int(mtd_units),
                mtd_aop_attainment_pct=mtd_attainment.quantize(Decimal("0.1")),
                mom_change_pct=mom_change.quantize(Decimal("0.1")),
            ))

        results.sort(key=lambda x: x.ytd_revenue, reverse=True)
        return results

    def compute_abc_performance(self) -> List[ABCProductItem]:
        """ABC classification by YTD revenue with MTD/MOM metrics."""
        today = date.today()
        year = today.year
        year_start = date(year, 1, 1)
        month_start = date(year, today.month, 1)

        stmt = (
            select(
                SalesHistory.fg_id,
                func.sum(SalesHistory.quantity_sold * FinishedGood.selling_price).label("ytd_rev"),
            )
            .join(FinishedGood, SalesHistory.fg_id == FinishedGood.id)
            .where(SalesHistory.sale_date >= year_start, SalesHistory.sale_date <= today)
            .group_by(SalesHistory.fg_id)
            .order_by(func.sum(SalesHistory.quantity_sold * FinishedGood.selling_price).desc())
        )
        rows = self.db.execute(stmt).all()

        if not rows:
            return []

        grand_total = sum(Decimal(str(row[1])) for row in rows)

        from .aop_margin_service import AOPMarginService
        margin_svc = AOPMarginService(self.db)
        margins = margin_svc.compute_product_margin()
        margin_map = {m.fg_id: m.margin_pct for m in margins}

        if today.month == 1:
            last_start = date(year - 1, 12, 1)
            last_end = date(year - 1, 12, 31)
        else:
            last_start = date(year, today.month - 1, 1)
            last_end = self._month_end(date(year, today.month - 1, 15))

        results = []
        cumulative = Decimal("0")

        for row in rows:
            fg_id = row[0]
            ytd_rev = Decimal(str(row[1]))
            prev_cumulative_pct = (cumulative / grand_total * 100) if grand_total > 0 else Decimal("0")
            cumulative += ytd_rev
            cumulative_pct = (cumulative / grand_total * 100) if grand_total > 0 else Decimal("0")

            if prev_cumulative_pct < Decimal("80"):
                abc_class = "A"
            elif prev_cumulative_pct < Decimal("95"):
                abc_class = "B"
            else:
                abc_class = "C"

            mtd_rev = self._sum_revenue_for_fg(month_start, today, fg_id)
            last_rev = self._sum_revenue_for_fg(last_start, last_end, fg_id)
            mom_change = (
                (mtd_rev - last_rev) / last_rev * 100 if last_rev > 0 else Decimal("0")
            )

            fg = self.db.get(FinishedGood, fg_id)
            if not fg:
                continue

            results.append(ABCProductItem(
                fg_id=fg_id,
                fg_name=fg.fg_name,
                fg_sku=fg.fg_sku,
                abc_class=abc_class,
                cumulative_revenue_pct=cumulative_pct.quantize(Decimal("0.1")),
                mtd_revenue=mtd_rev.quantize(Decimal("0.01")),
                ytd_revenue=ytd_rev.quantize(Decimal("0.01")),
                margin_pct=margin_map.get(fg_id, Decimal("0")),
                mom_change_pct=mom_change.quantize(Decimal("0.1")),
            ))

        return results

    def compute_disposal_trend(self, months: int = 6) -> List[DisposalTrendItem]:
        """Monthly disposal waste value and quantity for last N months."""
        from app.models.inventory_batch import InventoryBatch

        today = date.today()
        results = []

        for i in range(months - 1, -1, -1):
            month = today.month - i
            year = today.year
            while month <= 0:
                month += 12
                year -= 1

            month_start = date(year, month, 1)
            month_end = self._month_end(month_start)

            stmt = (
                select(
                    func.coalesce(
                        func.sum(InventoryBatch.disposed_qty * func.coalesce(InventoryBatch.batch_cost, 0)), 0
                    ).label("disposal_value"),
                    func.coalesce(func.sum(InventoryBatch.disposed_qty), 0).label("disposal_qty"),
                    func.count(InventoryBatch.id).label("batch_count"),
                )
                .where(
                    InventoryBatch.disposed_qty > 0,
                    InventoryBatch.disposed_date >= month_start,
                    InventoryBatch.disposed_date <= month_end,
                )
            )
            row = self.db.execute(stmt).first()

            results.append(DisposalTrendItem(
                month=month_start.strftime("%b %Y"),
                month_start=month_start,
                disposal_value=Decimal(str(row[0])).quantize(Decimal("0.01")) if row else Decimal("0"),
                disposal_qty=Decimal(str(row[1])).quantize(Decimal("0.001")) if row else Decimal("0"),
                batch_count=int(row[2]) if row else 0,
            ))

        return results

    # ── Executive helpers ───────────────────────────────────────────

    def _sum_revenue(self, start: date, end: date) -> Decimal:
        stmt = (
            select(func.coalesce(func.sum(SalesHistory.quantity_sold * FinishedGood.selling_price), 0))
            .join(FinishedGood, SalesHistory.fg_id == FinishedGood.id)
            .where(SalesHistory.sale_date >= start, SalesHistory.sale_date <= end)
        )
        result = self.db.execute(stmt).scalar()
        return Decimal(str(result)) if result else Decimal("0")

    def _sum_aop_revenue(self, start: date, end: date, year: int) -> Decimal:
        stmt = (
            select(func.coalesce(func.sum(AOPTarget.target_revenue), 0))
            .where(
                AOPTarget.fiscal_year == year,
                AOPTarget.period_start <= end,
                AOPTarget.period_end >= start,
            )
        )
        result = self.db.execute(stmt).scalar()
        return Decimal(str(result)) if result else Decimal("0")

    def _sum_revenue_by_category(self, start: date, end: date, category: str) -> Decimal:
        stmt = (
            select(func.coalesce(func.sum(SalesHistory.quantity_sold * FinishedGood.selling_price), 0))
            .join(FinishedGood, SalesHistory.fg_id == FinishedGood.id)
            .where(
                SalesHistory.sale_date >= start,
                SalesHistory.sale_date <= end,
                FinishedGood.category == category,
            )
        )
        result = self.db.execute(stmt).scalar()
        return Decimal(str(result)) if result else Decimal("0")

    def _sum_units_by_category(self, start: date, end: date, category: str) -> int:
        stmt = (
            select(func.coalesce(func.sum(SalesHistory.quantity_sold), 0))
            .join(FinishedGood, SalesHistory.fg_id == FinishedGood.id)
            .where(
                SalesHistory.sale_date >= start,
                SalesHistory.sale_date <= end,
                FinishedGood.category == category,
            )
        )
        return self.db.execute(stmt).scalar() or 0

    def _sum_aop_revenue_by_category(self, start: date, end: date, year: int, category: str) -> Decimal:
        stmt = (
            select(func.coalesce(func.sum(AOPTarget.target_revenue), 0))
            .where(
                AOPTarget.fiscal_year == year,
                AOPTarget.category == category,
                AOPTarget.period_start <= end,
                AOPTarget.period_end >= start,
            )
        )
        result = self.db.execute(stmt).scalar()
        return Decimal(str(result)) if result else Decimal("0")

    def _sum_revenue_for_fg(self, start: date, end: date, fg_id: int) -> Decimal:
        stmt = (
            select(func.coalesce(func.sum(SalesHistory.quantity_sold * FinishedGood.selling_price), 0))
            .join(FinishedGood, SalesHistory.fg_id == FinishedGood.id)
            .where(
                SalesHistory.sale_date >= start,
                SalesHistory.sale_date <= end,
                SalesHistory.fg_id == fg_id,
            )
        )
        result = self.db.execute(stmt).scalar()
        return Decimal(str(result)) if result else Decimal("0")
