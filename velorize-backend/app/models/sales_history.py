from datetime import date
from typing import Optional
from sqlalchemy import Date, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class SalesHistory(Base):
    """Actual sales by product by day. Primary input for forecast generation.

    sale_date is the actual date of sale. week_start_date is auto-computed
    (Monday of that week) for service/forecast compatibility.
    event_id auto-mapped when a sales week overlaps a registered demand event.
    """

    __tablename__ = "sales_history"

    fg_id: Mapped[int] = mapped_column(
        ForeignKey("finished_goods.id"), index=True, nullable=False
    )
    sale_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    week_start_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    quantity_sold: Mapped[int] = mapped_column(Integer, nullable=False)
    event_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("demand_events.id"), nullable=True
    )

    __table_args__ = (
        UniqueConstraint(
            "fg_id", "sale_date", name="uix_sales_fg_date"
        ),
    )

    def __repr__(self) -> str:
        return f"<SalesHistory(fg_id={self.fg_id}, date={self.sale_date}, qty={self.quantity_sold})>"
