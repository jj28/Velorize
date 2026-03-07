from datetime import date
from decimal import Decimal
from typing import Optional
from sqlalchemy import Boolean, Date, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class DemandEvent(Base):
    """Events, holidays, and seasonal factors that affect demand."""

    __tablename__ = "demand_events"

    event_name: Mapped[str] = mapped_column(String(100), nullable=False)
    event_type: Mapped[str] = mapped_column(String(30), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    adjustment_factor: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False
    )
    affected_fg_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("finished_goods.id"), nullable=True
    )
    demand_profile_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("demand_profiles.id"), nullable=True
    )
    is_recurring: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<DemandEvent(name={self.event_name}, factor={self.adjustment_factor})>"
