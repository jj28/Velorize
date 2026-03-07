"""Working forecast service — manages the editable planning layer."""

from datetime import date, datetime, timedelta
from typing import List, Optional

from sqlalchemy import select, delete
from sqlalchemy.orm import Session

from app.models.forecast_working import ForecastWorking
from app.models.finished_good import FinishedGood
from .base import BaseService
from .forecast_service import ForecastService


def _monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


class ForecastWorkingService(BaseService):
    """Manage the editable working forecast layer."""

    def get_working_forecast(
        self,
        fg_id: Optional[int] = None,
        weeks: int = 12,
    ) -> List[ForecastWorking]:
        """Get working forecast rows for display in the grid."""
        today = date.today()
        start = _monday_of(today)
        end = start + timedelta(weeks=weeks)

        stmt = select(ForecastWorking).where(
            ForecastWorking.week_start_date >= start,
            ForecastWorking.week_start_date < end,
        ).order_by(ForecastWorking.fg_id, ForecastWorking.week_start_date)

        if fg_id:
            stmt = stmt.where(ForecastWorking.fg_id == fg_id)

        return list(self.db.execute(stmt).scalars().all())

    def bulk_update(
        self,
        items: list,
        edited_by: str = "user",
    ) -> List[ForecastWorking]:
        """Upsert working forecast cells — called when user saves edits."""
        now = datetime.utcnow()
        results = []

        for item in items:
            stmt = select(ForecastWorking).where(
                ForecastWorking.fg_id == item.fg_id,
                ForecastWorking.week_start_date == item.week_start_date,
            )
            existing = self.db.execute(stmt).scalar_one_or_none()

            if existing:
                existing.forecasted_qty = item.forecasted_qty
                existing.source = "manual_edit"
                existing.last_edited_by = edited_by
                existing.last_edited_at = now
                if item.notes is not None:
                    existing.notes = item.notes
                results.append(existing)
            else:
                row = ForecastWorking(
                    fg_id=item.fg_id,
                    week_start_date=item.week_start_date,
                    forecasted_qty=item.forecasted_qty,
                    statistical_qty=item.forecasted_qty,
                    source="manual_edit",
                    last_edited_by=edited_by,
                    last_edited_at=now,
                    notes=item.notes,
                )
                self.db.add(row)
                results.append(row)

        self.db.flush()
        return results

    def generate_and_overwrite(
        self,
        fg_id: Optional[int] = None,
        horizon_weeks: int = 12,
        generated_by: str = "system",
    ) -> List[ForecastWorking]:
        """Run statistical forecast (P1) and overwrite the working table.

        1. Generate statistical forecasts into the `forecast` table (audit trail).
        2. Upsert results into `forecast_working` with source='statistical'.
        """
        forecast_svc = ForecastService(self.db)

        if fg_id:
            forecasts = forecast_svc.generate_forecast(fg_id, horizon_weeks)
        else:
            forecasts = forecast_svc.generate_all_forecasts(horizon_weeks)

        now = datetime.utcnow()
        results = []

        for f in forecasts:
            stmt = select(ForecastWorking).where(
                ForecastWorking.fg_id == f.fg_id,
                ForecastWorking.week_start_date == f.week_start_date,
            )
            existing = self.db.execute(stmt).scalar_one_or_none()

            if existing:
                existing.forecasted_qty = f.forecasted_qty
                existing.statistical_qty = f.forecasted_qty
                existing.source = "statistical"
                existing.last_edited_by = generated_by
                existing.last_edited_at = now
                existing.notes = None
                results.append(existing)
            else:
                row = ForecastWorking(
                    fg_id=f.fg_id,
                    week_start_date=f.week_start_date,
                    forecasted_qty=f.forecasted_qty,
                    statistical_qty=f.forecasted_qty,
                    source="statistical",
                    last_edited_by=generated_by,
                    last_edited_at=now,
                )
                self.db.add(row)
                results.append(row)

        self.db.flush()
        return results
