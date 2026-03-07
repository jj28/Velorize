from datetime import date
from decimal import Decimal
from typing import Optional
from sqlalchemy import Boolean, Date, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .base import Base


class BOM(Base):
    """Bill of Materials / Recipes. Each row = one FG-to-RM mapping.

    yield_factor: 0.85 = 15% waste. Gross = qty_per_unit / yield_factor.
    """

    __tablename__ = "bom"

    fg_id: Mapped[int] = mapped_column(
        ForeignKey("finished_goods.id"), index=True, nullable=False
    )
    rm_id: Mapped[int] = mapped_column(
        ForeignKey("raw_materials.id"), index=True, nullable=False
    )
    quantity_per_unit: Mapped[Decimal] = mapped_column(
        Numeric(10, 4), nullable=False
    )
    yield_factor: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=1.00, nullable=False
    )
    is_optional: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    effective_to: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    finished_good = relationship("FinishedGood")
    raw_material = relationship("RawMaterial")

    def __repr__(self) -> str:
        return f"<BOM(fg_id={self.fg_id}, rm_id={self.rm_id}, qty={self.quantity_per_unit})>"
