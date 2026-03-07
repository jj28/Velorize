"""P3: Net Requirements — available stock + in-transit vs total requirement."""

from datetime import date, timedelta
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.raw_material import RawMaterial
from app.models.inventory_batch import InventoryBatch
from app.models.purchase_order import PurchaseOrder, POLineItem
from app.schemas.computed import RMRequirementItem
from .base import BaseService
from .bom_explosion_service import BOMExplosionService


class NetRequirementsService(BaseService):
    """Compute net RM requirements after deducting stock and in-transit."""

    def compute(
        self,
        rm_id: Optional[int] = None,
        weeks: Optional[int] = None,
    ) -> List[RMRequirementItem]:
        """Return net requirements per RM per week.

        This delegates to BOMExplosionService.explode() which already
        computes gross -> safety -> total -> available -> in_transit -> net.

        If rm_id is specified, filters results to that RM only.
        """
        bom_service = BOMExplosionService(self.db)
        results = bom_service.explode(fg_id=None, weeks=weeks)

        if rm_id is not None:
            results = [r for r in results if r.rm_id == rm_id]

        return results

    def get_stock_summary(self, rm_id: int) -> dict:
        """Quick stock position for a single RM."""
        today = date.today()

        # Available (Unrestricted, not expired)
        available_stmt = (
            select(func.coalesce(func.sum(InventoryBatch.quantity_remaining), 0))
            .where(
                InventoryBatch.rm_id == rm_id,
                InventoryBatch.stock_category == "Unrestricted",
                InventoryBatch.quantity_remaining > 0,
            )
            .where(
                (InventoryBatch.expiry_date.is_(None))
                | (InventoryBatch.expiry_date > today)
            )
        )
        available = Decimal(str(self.db.execute(available_stmt).scalar()))

        # In-transit
        transit_stmt = (
            select(
                func.coalesce(
                    func.sum(
                        POLineItem.ordered_qty
                        - func.coalesce(POLineItem.received_qty, 0)
                    ),
                    0,
                )
            )
            .join(PurchaseOrder, POLineItem.po_id == PurchaseOrder.id)
            .where(
                POLineItem.rm_id == rm_id,
                PurchaseOrder.status.in_(["submitted", "confirmed"]),
                POLineItem.line_status.in_(["ordered", "partial"]),
            )
        )
        in_transit = Decimal(str(self.db.execute(transit_stmt).scalar()))

        # Blocked/QC stock
        blocked_stmt = (
            select(func.coalesce(func.sum(InventoryBatch.quantity_remaining), 0))
            .where(
                InventoryBatch.rm_id == rm_id,
                InventoryBatch.stock_category.in_(["Blocked", "Quality Check"]),
                InventoryBatch.quantity_remaining > 0,
            )
        )
        blocked = Decimal(str(self.db.execute(blocked_stmt).scalar()))

        return {
            "rm_id": rm_id,
            "available_stock": available,
            "in_transit": in_transit,
            "blocked_stock": blocked,
            "total_position": available + in_transit,
        }
