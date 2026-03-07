from typing import Optional
from sqlalchemy import String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .base import Base


class PlanningParameter(Base):
    """Configurable planning policies. Scoped: global -> category -> material."""

    __tablename__ = "planning_parameters"

    param_key: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    param_value: Mapped[str] = mapped_column(String(200), nullable=False)
    scope_type: Mapped[str] = mapped_column(
        String(20), default="global", nullable=False
    )
    scope_id: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (
        UniqueConstraint(
            "param_key", "scope_type", "scope_id", name="uix_param_key_scope"
        ),
    )

    def __repr__(self) -> str:
        return f"<PlanningParameter(key={self.param_key}, scope={self.scope_type}:{self.scope_id})>"
