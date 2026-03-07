"""P6: Expiry Risk Detection — identify batches at risk of expiring before use."""

from datetime import date, timedelta
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.raw_material import RawMaterial
from app.models.inventory_batch import InventoryBatch
from app.schemas.computed import ExpiryAlertItem
from .base import BaseService
from .bom_explosion_service import BOMExplosionService
from .profile_service import ProfileService


class ExpiryRiskService(BaseService):
    """Detect batches at risk of expiring before they can be consumed."""

    def detect_risks(
        self,
        horizon_days: Optional[int] = None,
    ) -> List[ExpiryAlertItem]:
        """Scan for batches expiring within horizon.

        1. Query Unrestricted batches with expiry_date within horizon
        2. Estimate projected daily consumption via BOM explosion + profile
        3. waste_risk_qty = MAX(0, quantity_remaining - projected_usage)
        4. Recommend action: use in special, discount, donate, or dispose
        """
        today = date.today()
        if horizon_days is None:
            horizon_days = self.get_parameter_int("expiry_alert_horizon_days", default=30)

        cutoff = today + timedelta(days=horizon_days)

        # Get batches expiring within horizon (or already expired but still has stock)
        stmt = (
            select(InventoryBatch)
            .where(
                InventoryBatch.expiry_date.isnot(None),
                InventoryBatch.expiry_date <= cutoff,
                InventoryBatch.quantity_remaining > 0,
            )
            .order_by(InventoryBatch.expiry_date.asc())
        )
        batches = self.db.execute(stmt).scalars().all()

        if not batches:
            return []

        # Build daily demand map per RM
        rm_daily_demand = self._get_rm_daily_demand()

        results = []
        for batch in batches:
            rm = self.db.get(RawMaterial, batch.rm_id)
            rm_name = rm.rm_name if rm else f"RM-{batch.rm_id}"

            days_until = (batch.expiry_date - today).days
            daily_demand = rm_daily_demand.get(batch.rm_id, Decimal("0"))

            # Projected usage = daily_demand × days_until_expiry
            if days_until > 0:
                projected_usage = daily_demand * Decimal(str(days_until))
            else:
                projected_usage = Decimal("0")

            will_consume = projected_usage >= batch.quantity_remaining
            waste_risk = max(Decimal("0"), batch.quantity_remaining - projected_usage)

            # Recommend action
            if days_until <= 0:
                action = "DISPOSE — expired"
            elif days_until <= 2 and waste_risk > 0:
                action = "USE IMMEDIATELY — expiring within 2 days"
            elif waste_risk > 0:
                action = "PRIORITIZE USAGE — risk of waste"
            else:
                action = "ON TRACK — will consume before expiry"

            results.append(ExpiryAlertItem(
                batch_id=batch.id,
                batch_code=batch.batch_code,
                rm_id=batch.rm_id,
                rm_name=rm_name,
                quantity_remaining=batch.quantity_remaining,
                expiry_date=batch.expiry_date,
                days_until_expiry=max(0, days_until),
                projected_usage=projected_usage.quantize(Decimal("0.001")),
                will_consume_before_expiry=will_consume,
                waste_risk_qty=waste_risk.quantize(Decimal("0.001")),
                disposed_qty=batch.disposed_qty,
                disposed_date=batch.disposed_date,
                disposal_reason=batch.disposal_reason,
                recommended_action=action,
            ))

        return results

    def _get_rm_daily_demand(self) -> dict:
        """Get average daily demand per RM from BOM explosion (first week / 7)."""
        bom_svc = BOMExplosionService(self.db)
        results = bom_svc.explode(weeks=1)

        rm_demand = {}
        for r in results:
            weekly = r.total_requirement
            rm_demand[r.rm_id] = weekly / Decimal("7")
        return rm_demand
