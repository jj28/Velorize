from datetime import date
from typing import Optional
from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class Forecast(Base):
    """Weekly forecasts by product. Version-stamped via created_at.

    Current forecast = latest created_at per (fg_id, week_start_date).
    """

    __tablename__ = "forecast"

    fg_id: Mapped[int] = mapped_column(
        ForeignKey("finished_goods.id"), index=True, nullable=False
    )
    week_start_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    forecasted_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    confidence_level: Mapped[str] = mapped_column(String(10), nullable=False)
    forecast_method: Mapped[str] = mapped_column(String(30), nullable=False)
    is_manual_override: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    created_by: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<Forecast(fg_id={self.fg_id}, week={self.week_start_date}, qty={self.forecasted_qty})>"
