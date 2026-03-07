"""Safety Stock calculation: Z × σ_daily × √(lead_time_days) with perishable cap."""

import math
from datetime import date
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.raw_material import RawMaterial
from app.models.rm_supplier import RMSupplier
from app.models.inventory_batch import InventoryBatch
from app.models.planning_parameter import PlanningParameter
from app.schemas.computed import SafetyStockItem, SafetyStockSaveResponse
from .base import BaseService
from .volatility_service import VolatilityService


# Service level Z factors
Z_TABLE = {
    "2.33": "99%",
    "1.96": "97.5%",
    "1.65": "95%",
    "1.28": "90%",
    "1.04": "85%",
}


class SafetyStockService(BaseService):
    """Compute optimal safety stock quantities per RM."""

    def compute_safety_stock(
        self,
        rm_id: Optional[int] = None,
    ) -> List[SafetyStockItem]:
        """Safety Stock = Z × σ_daily × √(lead_time_days).

        With perishable cap: max_ss = avg_daily_usage × shelf_life_days.
        """
        if rm_id:
            rms = [self.db.get(RawMaterial, rm_id)]
            rms = [r for r in rms if r]
        else:
            stmt = select(RawMaterial).where(RawMaterial.is_active == True)
            rms = list(self.db.execute(stmt).scalars().all())

        # Get RM volatility data (reuse existing service)
        vol_svc = VolatilityService(self.db)
        rm_volatility = vol_svc.compute_rm_volatility()
        vol_map = {v.rm_id: v for v in rm_volatility}

        results = []
        for rm in rms:
            vol = vol_map.get(rm.id)

            # Get weekly usage stats
            if vol:
                avg_weekly = float(vol.avg_weekly_usage)
                stddev_weekly = float(vol.stddev_weekly_usage)
                cv = float(vol.cv)
            else:
                avg_weekly = 0.0
                stddev_weekly = 0.0
                cv = 0.0

            # Convert to daily
            avg_daily = avg_weekly / 7.0
            stddev_daily = stddev_weekly / math.sqrt(7) if stddev_weekly > 0 else 0.0

            # Get lead time from preferred supplier
            lead_time = self._get_lead_time(rm.id)

            # Get service level Z factor (category -> global)
            z_str = self.get_parameter(
                "service_level_z",
                scope_type="category",
                scope_id=rm.category,
                default=self.get_parameter("service_level_z", default="1.65"),
            )
            z = float(z_str)
            z_pct = Z_TABLE.get(z_str, f"{self._z_to_pct(z)}%")

            # Calculate safety stock
            if stddev_daily > 0 and lead_time > 0:
                calculated_ss = z * stddev_daily * math.sqrt(lead_time)
            else:
                calculated_ss = 0.0

            # Perishable cap
            perishable_cap = None
            is_capped = False
            final_ss = calculated_ss

            if rm.is_perishable and rm.default_shelf_life_months is not None:
                shelf_life_days = rm.default_shelf_life_months * 30
                max_ss = avg_daily * shelf_life_days
                perishable_cap = max_ss
                if calculated_ss > max_ss:
                    final_ss = max_ss
                    is_capped = True

            # Current SOH (Unrestricted, not expired)
            current_soh = self._get_current_soh(rm.id)

            # Gap: positive = above SS, negative = below
            gap = float(current_soh) - final_ss

            # Equivalent buffer %
            if avg_daily > 0:
                equiv_buffer = (final_ss / (avg_daily * 7)) * 100
            else:
                equiv_buffer = 0.0

            # Status
            if gap < 0 and abs(gap) > final_ss * 0.5:
                status = "CRITICAL"
            elif gap < 0:
                status = "BELOW"
            else:
                status = "ABOVE"

            results.append(SafetyStockItem(
                rm_id=rm.id,
                rm_name=rm.rm_name,
                rm_sku=rm.rm_sku,
                category=rm.category,
                unit_of_measure=rm.unit_of_measure,
                is_perishable=rm.is_perishable,
                shelf_life_months=rm.default_shelf_life_months,
                avg_weekly_usage=Decimal(str(round(avg_weekly, 3))),
                stddev_weekly_usage=Decimal(str(round(stddev_weekly, 3))),
                cv=Decimal(str(round(cv, 4))),
                lead_time_days=lead_time,
                service_level_z=Decimal(str(z)),
                service_level_pct=z_pct,
                calculated_safety_stock=Decimal(str(round(calculated_ss, 3))),
                perishable_cap=Decimal(str(round(perishable_cap, 3))) if perishable_cap is not None else None,
                is_capped=is_capped,
                final_safety_stock=Decimal(str(round(final_ss, 3))),
                equivalent_buffer_pct=Decimal(str(round(equiv_buffer, 2))),
                current_soh=current_soh,
                gap=Decimal(str(round(gap, 3))),
                status=status,
            ))

        return results

    def save_safety_stocks(self, items: list) -> SafetyStockSaveResponse:
        """Save safety stock overrides to planning_parameters.

        For each RM:
        - Upsert safety_stock_qty (material scope)
        - Update safety_buffer_pct (material scope) for BOM explosion compatibility
        """
        updated = 0

        for item in items:
            rm = self.db.get(RawMaterial, item.rm_id)
            if not rm:
                continue

            ss_qty = float(item.safety_stock_qty)

            # Upsert safety_stock_qty
            self._upsert_parameter(
                "safety_stock_qty", "material", str(item.rm_id), str(round(ss_qty, 3))
            )

            # Compute equivalent buffer %
            vol_svc = VolatilityService(self.db)
            rm_vol = vol_svc.compute_rm_volatility()
            vol = next((v for v in rm_vol if v.rm_id == item.rm_id), None)
            avg_weekly = float(vol.avg_weekly_usage) if vol else 0.0
            avg_daily = avg_weekly / 7.0

            if avg_daily > 0:
                equiv_buffer = (ss_qty / (avg_daily * 7)) * 100
            else:
                equiv_buffer = 0.0

            # Upsert safety_buffer_pct per material
            self._upsert_parameter(
                "safety_buffer_pct", "material", str(item.rm_id), str(round(equiv_buffer, 2))
            )

            updated += 1

        self.db.commit()
        return SafetyStockSaveResponse(updated_count=updated)

    # ── Helpers ────────────────────────────────────────────────────

    def _get_lead_time(self, rm_id: int) -> int:
        stmt = (
            select(RMSupplier.lead_time_days)
            .where(
                RMSupplier.rm_id == rm_id,
                RMSupplier.is_preferred == True,
                RMSupplier.effective_to.is_(None),
            )
            .limit(1)
        )
        result = self.db.execute(stmt).scalar()
        return result or 0

    def _get_current_soh(self, rm_id: int) -> Decimal:
        """Sum of quantity_remaining for Unrestricted, non-expired batches."""
        today = date.today()
        stmt = (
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
        result = self.db.execute(stmt).scalar()
        return Decimal(str(result)) if result else Decimal("0")

    def _upsert_parameter(self, key: str, scope_type: str, scope_id: str, value: str):
        """Upsert a planning_parameter row."""
        stmt = select(PlanningParameter).where(
            PlanningParameter.param_key == key,
            PlanningParameter.scope_type == scope_type,
            PlanningParameter.scope_id == scope_id,
        )
        existing = self.db.execute(stmt).scalar_one_or_none()

        if existing:
            existing.param_value = value
        else:
            param = PlanningParameter(
                param_key=key,
                param_value=value,
                scope_type=scope_type,
                scope_id=scope_id,
                description=f"Auto-set by safety stock calculation for RM {scope_id}",
            )
            self.db.add(param)

    @staticmethod
    def _z_to_pct(z: float) -> str:
        """Approximate service level % from Z score."""
        # Common Z values
        z_map = {
            2.33: "99", 2.05: "98", 1.96: "97.5", 1.65: "95",
            1.28: "90", 1.04: "85", 0.84: "80",
        }
        for z_val, pct in z_map.items():
            if abs(z - z_val) < 0.05:
                return pct
        return f"~{round(z * 34 + 50)}"
