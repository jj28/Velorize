from decimal import Decimal
from typing import Optional
from sqlalchemy import Boolean, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class DemandProfile(Base):
    """Daily demand distribution profiles (Mon-Sun %). Global or event-linked."""

    __tablename__ = "demand_profiles"

    profile_code: Mapped[str] = mapped_column(
        String(30), unique=True, index=True, nullable=False
    )
    profile_name: Mapped[str] = mapped_column(String(100), nullable=False)
    mon_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    tue_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    wed_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    thu_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    fri_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    sat_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    sun_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    def __repr__(self) -> str:
        return f"<DemandProfile(code={self.profile_code}, name={self.profile_name})>"
