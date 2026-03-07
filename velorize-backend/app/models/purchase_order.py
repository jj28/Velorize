from datetime import date
from decimal import Decimal
from typing import List, Optional
from sqlalchemy import Date, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .base import Base


class PurchaseOrder(Base):
    """PO header. In-transit stock from open POs is deducted from net requirements."""

    __tablename__ = "purchase_orders"

    po_number: Mapped[str] = mapped_column(
        String(30), unique=True, index=True, nullable=False
    )
    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id"), index=True, nullable=False
    )
    order_date: Mapped[date] = mapped_column(Date, nullable=False)
    expected_delivery: Mapped[date] = mapped_column(Date, nullable=False)
    actual_delivery: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20), default="draft", nullable=False
    )
    total_cost: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(12, 2), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    line_items: Mapped[List["POLineItem"]] = relationship(
        back_populates="purchase_order", cascade="all, delete-orphan"
    )
    supplier = relationship("Supplier")

    def __repr__(self) -> str:
        return f"<PurchaseOrder(po={self.po_number}, status={self.status})>"


class POLineItem(Base):
    """PO line items. On delivery, received_qty is recorded."""

    __tablename__ = "po_line_items"

    po_id: Mapped[int] = mapped_column(
        ForeignKey("purchase_orders.id"), index=True, nullable=False
    )
    rm_id: Mapped[int] = mapped_column(
        ForeignKey("raw_materials.id"), index=True, nullable=False
    )
    ordered_qty: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    received_qty: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(10, 3), nullable=True
    )
    line_status: Mapped[str] = mapped_column(
        String(20), default="ordered", nullable=False
    )
    shortage_qty: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(10, 3), nullable=True
    )
    shortage_reason: Mapped[Optional[str]] = mapped_column(
        String(200), nullable=True
    )
    shortage_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    purchase_order = relationship("PurchaseOrder", back_populates="line_items")
    raw_material = relationship("RawMaterial")

    def __repr__(self) -> str:
        return f"<POLineItem(po_id={self.po_id}, rm_id={self.rm_id}, qty={self.ordered_qty})>"
