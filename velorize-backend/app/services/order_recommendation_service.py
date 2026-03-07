"""P5: Order Recommendations — suggest POs based on net requirements."""

from datetime import date, timedelta
from decimal import Decimal, ROUND_UP
from typing import List, Optional
import math

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.raw_material import RawMaterial
from app.models.rm_supplier import RMSupplier
from app.schemas.computed import OrderRecommendationItem
from .base import BaseService
from .bom_explosion_service import BOMExplosionService


class OrderRecommendationService(BaseService):
    """Generate purchase order recommendations from net requirements."""

    def recommend(
        self,
        rm_id: Optional[int] = None,
        weeks: Optional[int] = None,
    ) -> List[OrderRecommendationItem]:
        """Build order recommendations.

        1. Get net requirements from BOM explosion (P2/P3)
        2. Find preferred rm_supplier for each RM
        3. Round up to order_increment, enforce min_order_qty
        4. Calculate order_by_date = week_start - lead_time_days - buffer
        5. Classify urgency: URGENT / PLAN / FUTURE
        """
        today = date.today()
        lead_buffer = self.get_parameter_int("order_lead_buffer_days", default=1)

        # Get net requirements
        bom_svc = BOMExplosionService(self.db)
        requirements = bom_svc.explode(weeks=weeks)

        if rm_id is not None:
            requirements = [r for r in requirements if r.rm_id == rm_id]

        # Filter to only those with positive net requirement
        requirements = [r for r in requirements if r.net_requirement > 0]

        results = []
        for req in requirements:
            # Find preferred supplier
            supplier_link = self._get_preferred_supplier(req.rm_id)
            if not supplier_link:
                continue

            net = req.net_requirement

            # Round up to order_increment
            if supplier_link.order_increment and supplier_link.order_increment > 0:
                increment = supplier_link.order_increment
                raw_order = net
                # Ceil to nearest increment
                units = (net / increment).quantize(Decimal("1"), rounding=ROUND_UP)
                final_order = units * increment
            else:
                raw_order = net
                final_order = net

            # Enforce min_order_qty
            if final_order < supplier_link.min_order_qty:
                final_order = supplier_link.min_order_qty

            line_total = final_order * supplier_link.unit_cost

            # Order-by date
            order_by = req.week_start_date - timedelta(
                days=supplier_link.lead_time_days + lead_buffer
            )

            # Urgency
            if order_by <= today:
                urgency = "URGENT"
            elif order_by <= today + timedelta(days=3):
                urgency = "PLAN"
            else:
                urgency = "FUTURE"

            results.append(OrderRecommendationItem(
                supplier_id=supplier_link.supplier_id,
                supplier_name=supplier_link.supplier.supplier_name,
                rm_id=req.rm_id,
                rm_name=req.rm_name,
                net_requirement=net.quantize(Decimal("0.001")),
                raw_order_qty=raw_order.quantize(Decimal("0.001")),
                final_order_qty=final_order.quantize(Decimal("0.001")),
                unit_cost=supplier_link.unit_cost,
                line_total=line_total.quantize(Decimal("0.01")),
                order_by_date=order_by,
                urgency=urgency,
            ))

        return results

    def _get_preferred_supplier(self, rm_id: int) -> Optional[RMSupplier]:
        """Get preferred active supplier for an RM."""
        stmt = (
            select(RMSupplier)
            .where(
                RMSupplier.rm_id == rm_id,
                RMSupplier.is_preferred == True,
                RMSupplier.effective_to.is_(None),
            )
            .limit(1)
        )
        return self.db.execute(stmt).scalar_one_or_none()
