"""Inventory consumption service — deducts RM batches when FG is sold."""

from datetime import date
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.bom import BOM
from app.models.raw_material import RawMaterial
from app.models.inventory_batch import InventoryBatch
from app.models.inventory_transaction import InventoryTransaction


def check_availability(
    db: Session, fg_id: int, quantity_sold: int
) -> dict:
    """Check if sufficient RM stock exists to fulfill a sale.

    Returns:
        {
            "sufficient": bool,
            "shortages": [{"rm_id": int, "rm_name": str, "required_qty": float, "available_qty": float}],
            "requirements": [{"rm_id": int, "gross_qty": Decimal}]
        }
    """
    bom_lines = _get_current_bom(db, fg_id)
    if not bom_lines:
        return {"sufficient": True, "shortages": [], "requirements": []}

    shortages = []
    requirements = []

    for bom in bom_lines:
        # gross = quantity_sold × qty_per_unit ÷ yield_factor
        gross = (
            Decimal(str(quantity_sold))
            * bom.quantity_per_unit
            / bom.yield_factor
        )
        requirements.append({"rm_id": bom.rm_id, "gross_qty": gross})

        available = _get_available_stock(db, bom.rm_id)

        if available < gross:
            rm = db.get(RawMaterial, bom.rm_id)
            rm_name = rm.rm_name if rm else f"RM#{bom.rm_id}"
            shortages.append({
                "rm_id": bom.rm_id,
                "rm_name": rm_name,
                "required_qty": float(gross.quantize(Decimal("0.001"))),
                "available_qty": float(available.quantize(Decimal("0.001"))),
            })

    return {
        "sufficient": len(shortages) == 0,
        "shortages": shortages,
        "requirements": requirements,
    }


def consume_inventory(
    db: Session,
    fg_id: int,
    quantity_sold: int,
    sales_history_id: Optional[int],
    user_id: Optional[int],
    transaction_type: str = "auto_consumption",
) -> List[InventoryTransaction]:
    """FIFO deduction of RM batches for a sale. Returns created transaction records."""
    bom_lines = _get_current_bom(db, fg_id)
    if not bom_lines:
        return []

    transactions = []

    for bom in bom_lines:
        gross = (
            Decimal(str(quantity_sold))
            * bom.quantity_per_unit
            / bom.yield_factor
        )
        remaining_to_deduct = gross

        # FIFO: earliest expiry first
        batches = (
            db.query(InventoryBatch)
            .filter(
                InventoryBatch.rm_id == bom.rm_id,
                InventoryBatch.stock_category == "Unrestricted",
                InventoryBatch.quantity_remaining > 0,
            )
            .filter(
                (InventoryBatch.expiry_date.is_(None))
                | (InventoryBatch.expiry_date > date.today())
            )
            .order_by(InventoryBatch.expiry_date.asc().nulls_last())
            .all()
        )

        for batch in batches:
            if remaining_to_deduct <= 0:
                break

            deduct = min(batch.quantity_remaining, remaining_to_deduct)
            batch.quantity_remaining -= deduct
            remaining_to_deduct -= deduct

            txn = InventoryTransaction(
                transaction_type=transaction_type,
                fg_id=fg_id,
                rm_id=bom.rm_id,
                batch_id=batch.id,
                quantity_consumed=deduct,
                sales_history_id=sales_history_id,
                approved_by=user_id if transaction_type == "approved_consumption" else None,
            )
            db.add(txn)
            transactions.append(txn)

    db.flush()
    return transactions


def _get_current_bom(db: Session, fg_id: int) -> list:
    """Get active BOM lines (effective_to IS NULL, not optional)."""
    stmt = select(BOM).where(
        BOM.fg_id == fg_id,
        BOM.effective_to.is_(None),
        BOM.is_optional == False,
    )
    return list(db.execute(stmt).scalars().all())


def _get_available_stock(db: Session, rm_id: int) -> Decimal:
    """Sum Unrestricted, non-expired batch quantity_remaining."""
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
    return Decimal(str(db.execute(stmt).scalar()))
