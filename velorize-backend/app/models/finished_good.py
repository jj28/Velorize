from decimal import Decimal
from sqlalchemy import Boolean, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class FinishedGood(Base):
    """Menu items (poke bowls). Sizing variants are separate rows with own BOM."""

    __tablename__ = "finished_goods"

    fg_name: Mapped[str] = mapped_column(String(100), nullable=False)
    fg_sku: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    size: Mapped[str] = mapped_column(String(20), default="Regular", nullable=False)
    selling_price: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    def __repr__(self) -> str:
        return f"<FinishedGood(sku={self.fg_sku}, name={self.fg_name})>"
