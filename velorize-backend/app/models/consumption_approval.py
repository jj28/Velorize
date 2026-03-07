from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, JSON
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class ConsumptionApproval(Base):
    """Tracks approval workflow when sales consume more RM than available."""

    __tablename__ = "consumption_approvals"

    sales_history_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("sales_history.id"), nullable=True
    )
    fg_id: Mapped[int] = mapped_column(
        ForeignKey("finished_goods.id"), index=True, nullable=False
    )
    quantity_sold: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="pending", nullable=False
    )  # pending | approved | rejected
    shortages_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    requested_by: Mapped[int] = mapped_column(
        ForeignKey("users.id"), nullable=False
    )
    approved_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<ConsumptionApproval(fg={self.fg_id}, status={self.status}, qty={self.quantity_sold})>"
