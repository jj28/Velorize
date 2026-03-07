from typing import Optional
from sqlalchemy import Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class Supplier(Base):
    """Supplier master. One supplier -> many RMs via rm_suppliers."""

    __tablename__ = "suppliers"

    supplier_name: Mapped[str] = mapped_column(String(100), nullable=False)
    supplier_code: Mapped[str] = mapped_column(
        String(20), unique=True, index=True, nullable=False
    )
    contact_person: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    payment_terms: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    delivery_days: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    def __repr__(self) -> str:
        return f"<Supplier(code={self.supplier_code}, name={self.supplier_name})>"
