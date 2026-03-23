"""Shared utility functions used across services and endpoints."""

from datetime import date, timedelta

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.inventory_batch import InventoryBatch
from app.models.raw_material import RawMaterial


def monday_of(d: date) -> date:
    """Return the Monday of the week containing date d."""
    return d - timedelta(days=d.weekday())


def generate_batch_code(db: Session, rm_id: int, received_date: date) -> str:
    """Auto-generate batch code: {RM_SHORT}-{YYYYMMDD}-{SEQ}.

    Extracts short code from RM SKU: RM-SAL-001 -> SAL
    """
    rm = db.query(RawMaterial).filter(RawMaterial.id == rm_id).first()
    if rm:
        parts = rm.rm_sku.split("-")
        short = parts[1] if len(parts) > 1 else parts[0]
    else:
        short = "UNK"

    date_str = received_date.strftime("%Y%m%d")

    count = (
        db.query(func.count(InventoryBatch.id))
        .filter(
            InventoryBatch.rm_id == rm_id,
            InventoryBatch.received_date == received_date,
        )
        .scalar()
    ) or 0

    seq = count + 1
    return f"{short}-{date_str}-{seq:03d}"
