from decimal import Decimal
from typing import Optional
from sqlalchemy import ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class InventoryTransaction(Base):
    """Audit log for inventory consumption (auto, approved, manual adjustment)."""

    __tablename__ = "inventory_transactions"

    transaction_type: Mapped[str] = mapped_column(
        String(30), nullable=False
    )  # auto_consumption | approved_consumption | manual_adjustment
    fg_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("finished_goods.id"), nullable=True
    )
    rm_id: Mapped[int] = mapped_column(
        ForeignKey("raw_materials.id"), index=True, nullable=False
    )
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("inventory_batches.id"), index=True, nullable=False
    )
    quantity_consumed: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    sales_history_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("sales_history.id"), nullable=True
    )
    approved_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<InventoryTransaction(type={self.transaction_type}, rm={self.rm_id}, qty={self.quantity_consumed})>"
