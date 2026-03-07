"""Demand profile resolution: event-linked -> PRF-GLOBAL -> uniform 1/7."""

from datetime import date
from decimal import Decimal
from typing import Dict, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.demand_event import DemandEvent
from app.models.demand_profile import DemandProfile
from .base import BaseService


class ProfileService(BaseService):
    """Resolves daily demand distribution for a given date."""

    # Weekday index: 0=Mon, 1=Tue, ..., 6=Sun
    _DAY_FIELDS = [
        "mon_pct", "tue_pct", "wed_pct", "thu_pct",
        "fri_pct", "sat_pct", "sun_pct",
    ]

    def resolve_profile(
        self,
        target_date: date,
        fg_id: Optional[int] = None,
    ) -> Dict[int, Decimal]:
        """Return {0: mon_fraction, ..., 6: sun_fraction} for the given date.

        Resolution order:
        1. Demand event covering target_date (with optional fg_id filter)
           that has a linked demand_profile_id -> use that profile
        2. PRF-GLOBAL profile
        3. Uniform 1/7
        """
        # 1. Check demand events overlapping this date
        stmt = (
            select(DemandEvent)
            .where(
                DemandEvent.start_date <= target_date,
                DemandEvent.end_date >= target_date,
                DemandEvent.demand_profile_id.isnot(None),
            )
            .order_by(DemandEvent.start_date.desc())
        )
        events = self.db.execute(stmt).scalars().all()

        for event in events:
            # Match if event targets this FG or all FGs
            if event.affected_fg_id is None or event.affected_fg_id == fg_id:
                profile = self.db.get(DemandProfile, event.demand_profile_id)
                if profile:
                    return self._profile_to_dict(profile)

        # 2. Fallback to PRF-GLOBAL
        stmt = select(DemandProfile).where(
            DemandProfile.profile_code == "PRF-GLOBAL",
            DemandProfile.is_active == True,
        )
        global_profile = self.db.execute(stmt).scalar_one_or_none()
        if global_profile:
            return self._profile_to_dict(global_profile)

        # 3. Uniform
        uniform = Decimal("1") / Decimal("7")
        return {i: uniform for i in range(7)}

    def _profile_to_dict(self, profile: DemandProfile) -> Dict[int, Decimal]:
        """Convert profile day percentages to fractions {0: 0.12, ...}."""
        result = {}
        for i, field in enumerate(self._DAY_FIELDS):
            pct = getattr(profile, field)
            result[i] = pct / Decimal("100")
        return result
