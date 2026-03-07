"""Editable working forecast — the user's active planning layer.

One row per (fg_id, week_start_date). Overwrites in place when user edits.
Statistical forecast history is preserved in the separate `forecast` table.
"""

from datetime import date, datetime
from typing import Optional
from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class ForecastWorking(Base):
    __tablename__ = "forecast_working"

    fg_id: Mapped[int] = mapped_column(
        ForeignKey("finished_goods.id"), index=True, nullable=False
    )
    week_start_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    forecasted_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    statistical_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    source: Mapped[str] = mapped_column(
        String(20), nullable=False, default="statistical"
    )  # statistical | manual_edit | import
    last_edited_by: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    last_edited_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (
        UniqueConstraint("fg_id", "week_start_date", name="uq_forecast_working_fg_week"),
    )

    def __repr__(self) -> str:
        return (
            f"<ForecastWorking(fg_id={self.fg_id}, "
            f"week={self.week_start_date}, qty={self.forecasted_qty}, "
            f"source={self.source})>"
        )
