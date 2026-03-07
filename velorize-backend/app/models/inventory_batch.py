from datetime import date
from decimal import Decimal
from typing import Optional
from sqlalchemy import Date, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class InventoryBatch(Base):
    """Batch-level stock tracking. Every receipt creates a new row.

    FIFO: Available = stock_category='Unrestricted' AND not expired.
    Consume earliest expiry_date first.
    """

    __tablename__ = "inventory_batches"

    batch_code: Mapped[str] = mapped_column(
        String(30), unique=True, index=True, nullable=False
    )
    rm_id: Mapped[int] = mapped_column(
        ForeignKey("raw_materials.id"), index=True, nullable=False
    )
    supplier_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("suppliers.id"), nullable=True
    )
    po_line_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("po_line_items.id"), nullable=True
    )
    quantity_received: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    quantity_remaining: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    received_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[Optional[date]] = mapped_column(
        Date, index=True, nullable=True
    )
    batch_cost: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    stock_category: Mapped[str] = mapped_column(
        String(20), default="Unrestricted", nullable=False
    )
    storage_location: Mapped[str] = mapped_column(String(50), nullable=False)
    disposed_qty: Mapped[Decimal] = mapped_column(
        Numeric(10, 3), default=0, nullable=False
    )
    disposed_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    disposal_reason: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    def __repr__(self) -> str:
        return f"<InventoryBatch(code={self.batch_code}, rm_id={self.rm_id}, remaining={self.quantity_remaining})>"
