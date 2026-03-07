from typing import Optional
from sqlalchemy import Boolean, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class RawMaterial(Base):
    """Ingredients. Supplier-specific data lives in rm_suppliers. Buffer policy in planning_parameters."""

    __tablename__ = "raw_materials"

    rm_name: Mapped[str] = mapped_column(String(100), nullable=False)
    rm_sku: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    sub_category: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    unit_of_measure: Mapped[str] = mapped_column(String(20), nullable=False)
    is_perishable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    default_shelf_life_months: Mapped[Optional[int]] = mapped_column(
        Integer, nullable=True
    )
    storage_type: Mapped[str] = mapped_column(String(30), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    def __repr__(self) -> str:
        return f"<RawMaterial(sku={self.rm_sku}, name={self.rm_name})>"
