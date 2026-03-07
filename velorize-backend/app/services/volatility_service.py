"""P7: Demand Volatility — CV analysis for FGs and derived RM volatility."""

from datetime import date, timedelta
from decimal import Decimal
from typing import List, Optional
from collections import defaultdict
import statistics

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.finished_good import FinishedGood
from app.models.raw_material import RawMaterial
from app.models.sales_history import SalesHistory
from app.models.bom import BOM
from app.schemas.computed import DemandVolatilityFGItem, DemandVolatilityRMItem
from .base import BaseService


class VolatilityService(BaseService):
    """Compute demand volatility at FG and RM levels."""

    def compute_fg_volatility(
        self,
        fg_id: Optional[int] = None,
        lookback_weeks: Optional[int] = None,
    ) -> List[DemandVolatilityFGItem]:
        """FG-level volatility: mean, stddev, CV, trend.

        CV > threshold → HIGH volatility flag.
        Trend: simple comparison of first-half vs second-half average.
        """
        if lookback_weeks is None:
            lookback_weeks = self.get_parameter_int("volatility_lookback_weeks", default=12)

        cv_threshold = self.get_parameter_float("volatility_cv_threshold", default=0.25)

        today = date.today()
        cutoff = today - timedelta(weeks=lookback_weeks)

        # Get FGs
        if fg_id:
            fgs = [self.db.get(FinishedGood, fg_id)]
            fgs = [fg for fg in fgs if fg]
        else:
            stmt = select(FinishedGood).where(FinishedGood.is_active == True)
            fgs = list(self.db.execute(stmt).scalars().all())

        results = []
        for fg in fgs:
            stmt = (
                select(SalesHistory)
                .where(
                    SalesHistory.fg_id == fg.id,
                    SalesHistory.week_start_date >= cutoff,
                )
                .order_by(SalesHistory.week_start_date)
            )
            sales = list(self.db.execute(stmt).scalars().all())

            if len(sales) < 2:
                continue

            qtys = [float(s.quantity_sold) for s in sales]
            avg = statistics.mean(qtys)
            stddev = statistics.stdev(qtys) if len(qtys) > 1 else 0.0
            cv = stddev / avg if avg > 0 else 0.0

            # Trend: first half vs second half
            mid = len(qtys) // 2
            first_half_avg = statistics.mean(qtys[:mid]) if mid > 0 else avg
            second_half_avg = statistics.mean(qtys[mid:]) if mid > 0 else avg

            if second_half_avg > first_half_avg * 1.05:
                trend = "Increasing"
            elif second_half_avg < first_half_avg * 0.95:
                trend = "Decreasing"
            else:
                trend = "Stable"

            flag = "HIGH" if cv > cv_threshold else "NORMAL"

            results.append(DemandVolatilityFGItem(
                fg_id=fg.id,
                fg_name=fg.fg_name,
                lookback_weeks=lookback_weeks,
                avg_weekly_sales=Decimal(str(round(avg, 2))),
                stddev_weekly_sales=Decimal(str(round(stddev, 2))),
                cv=Decimal(str(round(cv, 4))),
                volatility_flag=flag,
                trend_direction=trend,
            ))

        return results

    def compute_rm_volatility(
        self,
        lookback_weeks: Optional[int] = None,
    ) -> List[DemandVolatilityRMItem]:
        """RM-level volatility: aggregate FG volatility through BOM."""
        if lookback_weeks is None:
            lookback_weeks = self.get_parameter_int("volatility_lookback_weeks", default=12)

        cv_threshold = self.get_parameter_float("volatility_cv_threshold", default=0.25)
        today = date.today()
        cutoff = today - timedelta(weeks=lookback_weeks)

        # Get current BOM
        stmt = select(BOM).where(BOM.effective_to.is_(None), BOM.is_optional == False)
        bom_lines = list(self.db.execute(stmt).scalars().all())

        # Build RM -> [FG] mapping
        rm_fgs: dict = defaultdict(list)
        rm_bom: dict = defaultdict(list)
        for bom in bom_lines:
            rm_fgs[bom.rm_id].append(bom.fg_id)
            rm_bom[bom.rm_id].append(bom)

        results = []
        for rm_id in rm_fgs:
            rm = self.db.get(RawMaterial, rm_id)
            if not rm:
                continue

            # Compute weekly RM usage from sales history × BOM
            weekly_usage: dict = defaultdict(Decimal)
            fg_names = set()

            for bom in rm_bom[rm_id]:
                fg = self.db.get(FinishedGood, bom.fg_id)
                if fg:
                    fg_names.add(fg.fg_name)

                stmt = (
                    select(SalesHistory)
                    .where(
                        SalesHistory.fg_id == bom.fg_id,
                        SalesHistory.week_start_date >= cutoff,
                    )
                )
                sales = self.db.execute(stmt).scalars().all()
                for s in sales:
                    usage = (
                        Decimal(str(s.quantity_sold))
                        * bom.quantity_per_unit
                        / bom.yield_factor
                    )
                    weekly_usage[s.week_start_date] += usage

            if len(weekly_usage) < 2:
                continue

            usage_vals = [float(v) for v in weekly_usage.values()]
            avg = statistics.mean(usage_vals)
            stddev = statistics.stdev(usage_vals) if len(usage_vals) > 1 else 0.0
            cv = stddev / avg if avg > 0 else 0.0

            flag = "HIGH" if cv > cv_threshold else "NORMAL"

            current_buffer = self.get_parameter_float(
                "safety_buffer_pct",
                scope_type="category",
                scope_id=rm.category,
                default=self.get_parameter_float("safety_buffer_pct", default=10.0),
            )
            recommended_buffer = max(current_buffer, cv * 100) if flag == "HIGH" else current_buffer

            results.append(DemandVolatilityRMItem(
                rm_id=rm_id,
                rm_name=rm.rm_name,
                contributing_fgs=sorted(fg_names),
                avg_weekly_usage=Decimal(str(round(avg, 3))),
                stddev_weekly_usage=Decimal(str(round(stddev, 3))),
                cv=Decimal(str(round(cv, 4))),
                volatility_flag=flag,
                current_buffer_pct=Decimal(str(current_buffer)),
                recommended_buffer_pct=Decimal(str(round(recommended_buffer, 2))),
            ))

        return results
