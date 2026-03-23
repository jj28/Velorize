"""P4: Coverage & Status — FIFO day-stepping to compute coverage days."""

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.raw_material import RawMaterial
from app.models.inventory_batch import InventoryBatch
from app.models.purchase_order import PurchaseOrder, POLineItem
from app.models.rm_supplier import RMSupplier
from app.schemas.computed import CoverageStatusItem, CoverageWeekItem, CoverageWeeklyView
from .base import BaseService
from .bom_explosion_service import BOMExplosionService
from .profile_service import ProfileService


class CoverageService(BaseService):
    """Compute how many days each RM's stock will last using FIFO day-stepping."""

    def compute_all(self) -> List[CoverageStatusItem]:
        """Coverage status for all active RMs — batch-optimized.

        Runs BOM explosion once and batch-fetches GIT + lead times
        instead of per-RM queries.
        """
        stmt = select(RawMaterial).where(RawMaterial.is_active == True)
        rms = list(self.db.execute(stmt).scalars().all())
        if not rms:
            return []

        today = date.today()
        rm_ids = [rm.id for rm in rms]

        # Single BOM explosion for week 1 — build per-RM lookup
        bom_svc = BOMExplosionService(self.db)
        all_reqs = bom_svc.explode(weeks=1)
        weekly_req_map: dict[int, Decimal] = defaultdict(Decimal)
        for r in all_reqs:
            weekly_req_map[r.rm_id] += r.total_requirement

        # Batch-fetch GIT quantities
        git_map = self._get_git_qty_batch(rm_ids)

        # Batch-fetch lead times
        lead_time_map = self._get_lead_time_batch(rm_ids)

        # Preload parameters for status classification
        self._preload_parameters()

        profile_svc = ProfileService(self.db)
        profile = profile_svc.resolve_profile(today)

        results = []
        for rm in rms:
            batches = self._get_available_batches(rm.id, today)
            total_available = sum((b.quantity_remaining for b in batches), Decimal("0"))
            weekly_req = weekly_req_map.get(rm.id, Decimal("0"))
            git_qty = git_map.get(rm.id, Decimal("0"))
            lead_time = lead_time_map.get(rm.id, 0)
            earliest_expiry = self._find_earliest_expiry(batches)

            if weekly_req <= 0:
                results.append(CoverageStatusItem(
                    rm_id=rm.id, rm_name=rm.rm_name, rm_sku=rm.rm_sku,
                    category=rm.category, available_stock=total_available,
                    weekly_requirement=Decimal("0"), daily_usage_today=Decimal("0"),
                    coverage_days=999, git_qty=git_qty, coverage_after_git_days=999,
                    lead_time_days=lead_time, status="OK",
                    earliest_expiry=earliest_expiry,
                ))
                continue

            daily_usage = weekly_req * profile.get(today.weekday(), Decimal("1") / Decimal("7"))
            coverage_days = self._fifo_day_step(batches, weekly_req, today, profile_svc)

            coverage_after_git = coverage_days
            if git_qty > 0:
                coverage_after_git = self._fifo_day_step_with_git(
                    batches, weekly_req, today, profile_svc, git_qty
                )

            critical_days = self.get_parameter_int(
                "coverage_critical_days", scope_type="category",
                scope_id=rm.category, default=1,
            )
            low_days = self.get_parameter_int(
                "coverage_low_days", scope_type="category",
                scope_id=rm.category, default=3,
            )

            if coverage_days <= critical_days:
                status = "CRITICAL"
            elif coverage_days <= low_days:
                status = "LOW"
            else:
                status = "OK"

            results.append(CoverageStatusItem(
                rm_id=rm.id, rm_name=rm.rm_name, rm_sku=rm.rm_sku,
                category=rm.category, available_stock=total_available,
                weekly_requirement=weekly_req.quantize(Decimal("0.001")),
                daily_usage_today=daily_usage.quantize(Decimal("0.001")),
                coverage_days=coverage_days, git_qty=git_qty,
                coverage_after_git_days=coverage_after_git,
                lead_time_days=lead_time, status=status,
                earliest_expiry=earliest_expiry,
            ))

        return results

    def compute_weekly(self, weeks: int = 3) -> List[CoverageWeeklyView]:
        """Rolling multi-week coverage projection per RM.

        For each RM, project N weeks using per-week forecast requirements:
        - Week 0: current stock, current week's requirement
        - Week 1+: carry forward stock minus prior week consumption + GIT arriving that week
        """
        stmt = select(RawMaterial).where(RawMaterial.is_active == True)
        rms = self.db.execute(stmt).scalars().all()

        today = date.today()
        monday = today - timedelta(days=today.weekday())

        # Single BOM explosion across all weeks — build per-(rm_id, week_start) lookup
        bom_svc = BOMExplosionService(self.db)
        all_reqs = bom_svc.explode(weeks=weeks)
        req_lookup: dict[tuple[int, date], Decimal] = defaultdict(Decimal)
        for r in all_reqs:
            req_lookup[(r.rm_id, r.week_start_date)] += r.total_requirement

        rm_ids = [rm.id for rm in rms]
        git_map = self._get_git_qty_batch(rm_ids)
        lead_time_map = self._get_lead_time_batch(rm_ids)
        self._preload_parameters()

        results = []
        for rm in rms:
            batches = self._get_available_batches(rm.id, today)
            total_stock = sum((b.quantity_remaining for b in batches), Decimal("0"))
            git_total = git_map.get(rm.id, Decimal("0"))
            lead_time = lead_time_map.get(rm.id, 0)
            earliest_expiry = self._find_earliest_expiry(batches)

            week_items = []
            running_stock = total_stock

            for w in range(weeks):
                week_start = monday + timedelta(weeks=w)
                label = "Current" if w == 0 else f"Week+{w}"

                # Per-week requirement from BOM explosion
                weekly_req = req_lookup.get((rm.id, week_start), Decimal("0"))

                # GIT arriving this week (simplified: spread evenly across weeks)
                git_this_week = git_total / Decimal(str(weeks)) if git_total > 0 else Decimal("0")

                # Coverage days for this week's stock
                if weekly_req > 0:
                    coverage = int(running_stock / (weekly_req / Decimal("7")))
                    coverage_after_git = int((running_stock + git_this_week) / (weekly_req / Decimal("7")))
                else:
                    coverage = 999
                    coverage_after_git = 999

                # Status
                critical_days = self.get_parameter_int(
                    "coverage_critical_days",
                    scope_type="category", scope_id=rm.category, default=1,
                )
                low_days = self.get_parameter_int(
                    "coverage_low_days",
                    scope_type="category", scope_id=rm.category, default=3,
                )

                if coverage <= critical_days:
                    week_status = "CRITICAL"
                elif coverage <= low_days:
                    week_status = "LOW"
                else:
                    week_status = "OK"

                week_items.append(CoverageWeekItem(
                    week_label=label,
                    week_start_date=week_start,
                    available_stock=running_stock.quantize(Decimal("0.001")),
                    weekly_requirement=weekly_req.quantize(Decimal("0.001")),
                    coverage_days=min(coverage, 999),
                    git_qty=git_this_week.quantize(Decimal("0.001")),
                    coverage_after_git_days=min(coverage_after_git, 999),
                    status=week_status,
                ))

                # Carry forward: reduce stock by this week's consumption, add GIT
                running_stock = max(Decimal("0"), running_stock - weekly_req + git_this_week)

            results.append(CoverageWeeklyView(
                rm_id=rm.id,
                rm_name=rm.rm_name,
                rm_sku=rm.rm_sku,
                category=rm.category,
                lead_time_days=lead_time,
                earliest_expiry=earliest_expiry,
                weeks=week_items,
            ))

        return results

    # ── Helpers ────────────────────────────────────────────────────

    def _get_available_batches(self, rm_id: int, ref_date: date) -> list:
        """Get Unrestricted batches ordered by expiry_date ASC (FIFO)."""
        stmt = (
            select(InventoryBatch)
            .where(
                InventoryBatch.rm_id == rm_id,
                InventoryBatch.stock_category == "Unrestricted",
                InventoryBatch.quantity_remaining > 0,
            )
            .where(
                (InventoryBatch.expiry_date.is_(None))
                | (InventoryBatch.expiry_date > ref_date)
            )
            .order_by(
                InventoryBatch.expiry_date.asc().nulls_last(),
                InventoryBatch.received_date.asc(),
            )
        )
        return list(self.db.execute(stmt).scalars().all())

    def _get_git_qty_batch(self, rm_ids: list[int]) -> dict[int, Decimal]:
        """Batch-fetch GIT quantities for multiple RMs in one query."""
        if not rm_ids:
            return {}
        stmt = (
            select(
                POLineItem.rm_id,
                func.coalesce(
                    func.sum(POLineItem.ordered_qty - func.coalesce(POLineItem.received_qty, 0)),
                    0,
                ),
            )
            .join(PurchaseOrder, POLineItem.po_id == PurchaseOrder.id)
            .where(
                POLineItem.rm_id.in_(rm_ids),
                PurchaseOrder.status.in_(["submitted", "confirmed"]),
                POLineItem.line_status.in_(["ordered", "partial"]),
            )
            .group_by(POLineItem.rm_id)
        )
        rows = self.db.execute(stmt).all()
        return {rm_id: Decimal(str(total)) for rm_id, total in rows}

    def _fifo_day_step(self, batches, weekly_req, today, profile_svc, extra_stock=Decimal("0")) -> int:
        """FIFO day-stepping: count days until stock exhausted."""
        batch_remaining = [Decimal(str(b.quantity_remaining)) for b in batches]
        if extra_stock > 0:
            batch_remaining.append(extra_stock)
        batch_expiry = [b.expiry_date for b in batches]
        if extra_stock > 0:
            batch_expiry.append(None)

        coverage_days = 0
        max_days = 365

        for day_offset in range(max_days):
            current_date = today + timedelta(days=day_offset)
            weekday = current_date.weekday()

            day_profile = profile_svc.resolve_profile(current_date)
            day_demand = weekly_req * day_profile.get(weekday, Decimal("1") / Decimal("7"))

            if day_demand <= 0:
                coverage_days += 1
                continue

            remaining_demand = day_demand

            for i in range(len(batch_remaining)):
                if batch_remaining[i] <= 0:
                    continue
                if i < len(batches) and batch_expiry[i] and batch_expiry[i] <= current_date:
                    batch_remaining[i] = Decimal("0")
                    continue

                consume = min(batch_remaining[i], remaining_demand)
                batch_remaining[i] -= consume
                remaining_demand -= consume

                if remaining_demand <= 0:
                    break

            if remaining_demand > 0:
                break

            coverage_days += 1

        return coverage_days

    def _fifo_day_step_with_git(self, batches, weekly_req, today, profile_svc, git_qty) -> int:
        """FIFO day-stepping including GIT as extra stock."""
        return self._fifo_day_step(batches, weekly_req, today, profile_svc, extra_stock=git_qty)

    def _find_earliest_expiry(self, batches) -> Optional[date]:
        for b in batches:
            if b.expiry_date:
                return b.expiry_date
        return None

    def _get_lead_time_batch(self, rm_ids: list[int]) -> dict[int, int]:
        """Batch-fetch preferred supplier lead times for multiple RMs."""
        if not rm_ids:
            return {}
        stmt = (
            select(RMSupplier.rm_id, RMSupplier.lead_time_days)
            .where(
                RMSupplier.rm_id.in_(rm_ids),
                RMSupplier.is_preferred == True,
                RMSupplier.effective_to.is_(None),
            )
        )
        rows = self.db.execute(stmt).all()
        return {rm_id: lt for rm_id, lt in rows}
