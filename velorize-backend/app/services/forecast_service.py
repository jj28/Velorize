"""P1: Forecast Generation — moving average with demand event adjustments."""

from datetime import date, timedelta
from typing import List, Optional

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.finished_good import FinishedGood
from app.models.sales_history import SalesHistory
from app.models.forecast import Forecast
from app.models.demand_event import DemandEvent
from .base import BaseService


def _monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


class ForecastService(BaseService):
    """Generate weekly demand forecasts using moving average + event adjustment."""

    def generate_forecast(
        self,
        fg_id: int,
        horizon_weeks: Optional[int] = None,
    ) -> List[Forecast]:
        """Generate forecast for a single FG.

        1. Pull last N weeks of sales (N = forecast_lookback_weeks, default 4)
        2. Base = average weekly sales
        3. For each horizon week, check overlapping demand_events -> multiply by adjustment_factor
        4. Confidence: High (8+ weeks history, stable), Medium (4-7 or event-adjusted), Low (<4)
        5. Insert new Forecast rows (versioned via created_at)
        """
        if horizon_weeks is None:
            horizon_weeks = self.get_parameter_int("forecast_horizon_weeks", default=8)

        lookback = self.get_parameter_int("forecast_lookback_weeks", default=4)

        # Get recent sales
        today = date.today()
        cutoff = _monday_of(today) - timedelta(weeks=lookback)

        stmt = (
            select(SalesHistory)
            .where(
                SalesHistory.fg_id == fg_id,
                SalesHistory.week_start_date >= cutoff,
            )
            .order_by(SalesHistory.week_start_date)
        )
        sales = self.db.execute(stmt).scalars().all()

        # Count total historical weeks available (for confidence)
        total_hist_stmt = (
            select(func.count())
            .select_from(SalesHistory)
            .where(SalesHistory.fg_id == fg_id)
        )
        total_hist_weeks = self.db.execute(total_hist_stmt).scalar() or 0

        if not sales:
            return []

        # Base forecast = simple moving average
        total_qty = sum(s.quantity_sold for s in sales)
        base_weekly = total_qty / len(sales)

        # Get demand events that could affect the horizon
        start_horizon = _monday_of(today)
        end_horizon = start_horizon + timedelta(weeks=horizon_weeks)

        stmt = (
            select(DemandEvent)
            .where(
                DemandEvent.start_date <= end_horizon,
                DemandEvent.end_date >= start_horizon,
            )
        )
        events = self.db.execute(stmt).scalars().all()

        # Generate forecasts
        forecasts = []
        for w in range(horizon_weeks):
            week_start = start_horizon + timedelta(weeks=w)
            week_end = week_start + timedelta(days=6)

            adjusted_qty = base_weekly
            event_adjusted = False

            # Check overlapping events
            for event in events:
                if event.start_date <= week_end and event.end_date >= week_start:
                    if event.affected_fg_id is None or event.affected_fg_id == fg_id:
                        adjusted_qty = adjusted_qty * float(event.adjustment_factor)
                        event_adjusted = True

            qty = max(1, round(adjusted_qty))

            # Confidence
            if total_hist_weeks >= 8 and not event_adjusted:
                confidence = "High"
            elif total_hist_weeks >= 4 or event_adjusted:
                confidence = "Medium"
            else:
                confidence = "Low"

            forecast = Forecast(
                fg_id=fg_id,
                week_start_date=week_start,
                forecasted_qty=qty,
                confidence_level=confidence,
                forecast_method="moving_average",
                is_manual_override=False,
                created_by="system",
            )
            forecasts.append(forecast)

        self.db.add_all(forecasts)
        self.db.flush()
        return forecasts

    def generate_all_forecasts(
        self,
        horizon_weeks: Optional[int] = None,
    ) -> List[Forecast]:
        """Generate forecasts for all active FGs."""
        stmt = select(FinishedGood).where(FinishedGood.is_active == True)
        fgs = self.db.execute(stmt).scalars().all()

        all_forecasts = []
        for fg in fgs:
            result = self.generate_forecast(fg.id, horizon_weeks)
            all_forecasts.extend(result)

        return all_forecasts
