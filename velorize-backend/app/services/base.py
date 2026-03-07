"""Base service with shared helpers (parameter resolution, etc.)."""

from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.models.planning_parameter import PlanningParameter


class BaseService:
    """All services inherit from this. Provides db session and parameter lookup."""

    def __init__(self, db: Session):
        self.db = db

    def get_parameter(
        self,
        key: str,
        scope_type: str = "global",
        scope_id: Optional[str] = None,
        default: Optional[str] = None,
    ) -> Optional[str]:
        """Resolve a planning parameter with scope hierarchy:
        material-specific -> category-specific -> global -> default.
        """
        # Try exact scope first
        if scope_type != "global" and scope_id:
            stmt = select(PlanningParameter).where(
                PlanningParameter.param_key == key,
                PlanningParameter.scope_type == scope_type,
                PlanningParameter.scope_id == scope_id,
            )
            param = self.db.execute(stmt).scalar_one_or_none()
            if param:
                return param.param_value

        # Fallback to global
        if scope_type != "global":
            stmt = select(PlanningParameter).where(
                PlanningParameter.param_key == key,
                PlanningParameter.scope_type == "global",
            )
            param = self.db.execute(stmt).scalar_one_or_none()
            if param:
                return param.param_value

        # If already global scope or nothing found
        if scope_type == "global":
            stmt = select(PlanningParameter).where(
                PlanningParameter.param_key == key,
                PlanningParameter.scope_type == "global",
            )
            param = self.db.execute(stmt).scalar_one_or_none()
            if param:
                return param.param_value

        return default

    def get_parameter_float(
        self,
        key: str,
        scope_type: str = "global",
        scope_id: Optional[str] = None,
        default: float = 0.0,
    ) -> float:
        val = self.get_parameter(key, scope_type, scope_id)
        if val is None:
            return default
        return float(val)

    def get_parameter_int(
        self,
        key: str,
        scope_type: str = "global",
        scope_id: Optional[str] = None,
        default: int = 0,
    ) -> int:
        val = self.get_parameter(key, scope_type, scope_id)
        if val is None:
            return default
        return int(val)
