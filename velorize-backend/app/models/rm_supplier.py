from datetime import date
from decimal import Decimal
from typing import Optional
from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .base import Base


class RMSupplier(Base):
    """Links raw materials to suppliers with pricing, lead time, MOQ.

    Price history accumulates naturally. Current pricing: effective_to IS NULL.
    """

    __tablename__ = "rm_suppliers"

    rm_id: Mapped[int] = mapped_column(
        ForeignKey("raw_materials.id"), index=True, nullable=False
    )
    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id"), index=True, nullable=False
    )
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False)
    min_order_qty: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=1.0, nullable=False
    )
    order_increment: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    is_preferred: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    effective_to: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (
        UniqueConstraint(
            "rm_id", "supplier_id", "effective_from",
            name="uix_rm_supplier_effective",
        ),
    )

    # Relationships
    raw_material = relationship("RawMaterial")
    supplier = relationship("Supplier")

    def __repr__(self) -> str:
        return f"<RMSupplier(rm_id={self.rm_id}, supplier_id={self.supplier_id}, cost={self.unit_cost})>"
