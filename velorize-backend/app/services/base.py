"""Base service with shared helpers (parameter resolution, etc.)."""

from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.models.planning_parameter import PlanningParameter

# Sentinel for "not in cache" (None is a valid cached value)
_MISSING = object()


class BaseService:
    """All services inherit from this. Provides db session and parameter lookup."""

    def __init__(self, db: Session):
        self.db = db
        self._param_cache: dict[tuple[str, str, Optional[str]], Optional[str]] = {}
        self._params_preloaded = False

    def _preload_parameters(self) -> None:
        """Load ALL planning parameters into cache in a single query.
        Call once before loops that resolve many parameters.
        """
        if self._params_preloaded:
            return
        stmt = select(PlanningParameter)
        params = self.db.execute(stmt).scalars().all()
        for p in params:
            self._param_cache[(p.param_key, p.scope_type, p.scope_id)] = p.param_value
        self._params_preloaded = True

    def get_parameter(
        self,
        key: str,
        scope_type: str = "global",
        scope_id: Optional[str] = None,
        default: Optional[str] = None,
    ) -> Optional[str]:
        """Resolve a planning parameter with scope hierarchy:
        material-specific -> category-specific -> global -> default.
        Uses per-request cache to avoid repeated DB hits.
        """
        # If preloaded, resolve entirely from cache
        if self._params_preloaded:
            if scope_type != "global" and scope_id:
                val = self._param_cache.get((key, scope_type, scope_id))
                if val is not None:
                    return val
            val = self._param_cache.get((key, "global", None))
            if val is not None:
                return val
            return default

        # Try exact scope first
        if scope_type != "global" and scope_id:
            cache_key = (key, scope_type, scope_id)
            cached = self._param_cache.get(cache_key, _MISSING)
            if cached is not _MISSING:
                if cached is not None:
                    return cached
            else:
                stmt = select(PlanningParameter).where(
                    PlanningParameter.param_key == key,
                    PlanningParameter.scope_type == scope_type,
                    PlanningParameter.scope_id == scope_id,
                )
                param = self.db.execute(stmt).scalar_one_or_none()
                val = param.param_value if param else None
                self._param_cache[cache_key] = val
                if val is not None:
                    return val

        # Fallback to global
        global_key = (key, "global", None)
        cached = self._param_cache.get(global_key, _MISSING)
        if cached is not _MISSING:
            return cached if cached is not None else default

        stmt = select(PlanningParameter).where(
            PlanningParameter.param_key == key,
            PlanningParameter.scope_type == "global",
        )
        param = self.db.execute(stmt).scalar_one_or_none()
        val = param.param_value if param else None
        self._param_cache[global_key] = val
        return val if val is not None else default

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
