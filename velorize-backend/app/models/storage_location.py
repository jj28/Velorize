from typing import Optional
from sqlalchemy import Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class StorageLocation(Base):
    """Master data for warehouse storage locations (Dry Store, Cold Room, etc.)."""

    __tablename__ = "storage_locations"

    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    def __repr__(self) -> str:
        return f"<StorageLocation(name={self.name}, active={self.is_active})>"
