from datetime import date
from decimal import Decimal
from typing import Optional
from sqlalchemy import Date, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class AOPTarget(Base):
    """Annual Operating Plan targets by product by period."""

    __tablename__ = "aop_targets"

    fg_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("finished_goods.id"), index=True, nullable=True
    )
    category: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    period_type: Mapped[str] = mapped_column(String(10), nullable=False)
    period_start: Mapped[date] = mapped_column(Date, nullable=False)
    period_end: Mapped[date] = mapped_column(Date, nullable=False)
    target_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    target_revenue: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    target_cogs: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(12, 2), nullable=True
    )
    target_margin_pct: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(5, 2), nullable=True
    )
    fiscal_year: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (
        UniqueConstraint(
            "fg_id", "category", "period_start", name="uix_aop_fg_cat_period"
        ),
    )

    def __repr__(self) -> str:
        return f"<AOPTarget(fg_id={self.fg_id}, period={self.period_start}, qty={self.target_qty})>"
