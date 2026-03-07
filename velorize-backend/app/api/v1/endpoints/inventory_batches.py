from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.inventory_batch import InventoryBatch
from app.models.raw_material import RawMaterial
from app.schemas.inventory_batch import (
    InventoryBatchCreate, InventoryBatchUpdate, InventoryBatchResponse,
    StockMoveRequest,
)

router = APIRouter()


def _generate_batch_code(db: Session, rm_id: int, received_date: date) -> str:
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


@router.get("/", response_model=List[InventoryBatchResponse])
def list_inventory_batches(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    rm_id: Optional[int] = None,
    stock_category: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve inventory batches with optional filters."""
    query = db.query(InventoryBatch)

    if rm_id is not None:
        query = query.filter(InventoryBatch.rm_id == rm_id)
    if stock_category is not None:
        query = query.filter(InventoryBatch.stock_category == stock_category)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=InventoryBatchResponse)
def get_inventory_batch(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single inventory batch by ID."""
    item = db.query(InventoryBatch).filter(InventoryBatch.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Inventory batch not found")
    return item


@router.post("/", response_model=InventoryBatchResponse, status_code=201)
def create_inventory_batch(
    payload: InventoryBatchCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new inventory batch. Batch code is auto-generated."""
    batch_code = _generate_batch_code(db, payload.rm_id, payload.received_date)

    item = InventoryBatch(
        batch_code=batch_code,
        rm_id=payload.rm_id,
        supplier_id=payload.supplier_id,
        po_line_id=payload.po_line_id,
        quantity_received=payload.quantity_received,
        quantity_remaining=payload.quantity_remaining,
        received_date=payload.received_date,
        expiry_date=payload.expiry_date,
        batch_cost=payload.batch_cost,
        stock_category=payload.stock_category,
        storage_location=payload.storage_location,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=InventoryBatchResponse)
def update_inventory_batch(
    id: int,
    payload: InventoryBatchUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing inventory batch."""
    item = db.query(InventoryBatch).filter(InventoryBatch.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Inventory batch not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.post("/{id}/move", response_model=InventoryBatchResponse)
def move_stock(
    id: int,
    payload: StockMoveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Move stock between categories/locations.

    - Full qty + category-only change: update batch in-place
    - Partial qty or location change: split batch (reduce source, create new)
    """
    source = db.query(InventoryBatch).filter(InventoryBatch.id == id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Inventory batch not found")

    if payload.quantity > source.quantity_remaining:
        raise HTTPException(
            status_code=400,
            detail=f"Move qty ({payload.quantity}) exceeds remaining ({source.quantity_remaining})",
        )

    target_location = payload.target_location or source.storage_location
    is_full_move = payload.quantity == source.quantity_remaining
    is_same_location = target_location == source.storage_location

    if is_full_move and is_same_location:
        # Simple category change in-place
        source.stock_category = payload.target_category
        db.commit()
        db.refresh(source)
        return source

    if is_full_move and not is_same_location:
        # Full move to different location
        source.stock_category = payload.target_category
        source.storage_location = target_location
        db.commit()
        db.refresh(source)
        return source

    # Partial split: reduce source, create new batch at target
    source.quantity_remaining -= payload.quantity

    new_batch = InventoryBatch(
        batch_code=_generate_batch_code(db, source.rm_id, date.today()),
        rm_id=source.rm_id,
        supplier_id=source.supplier_id,
        po_line_id=source.po_line_id,
        quantity_received=payload.quantity,
        quantity_remaining=payload.quantity,
        received_date=source.received_date,
        expiry_date=source.expiry_date,
        batch_cost=source.batch_cost,
        stock_category=payload.target_category,
        storage_location=target_location,
    )
    db.add(new_batch)
    db.commit()
    db.refresh(new_batch)
    return new_batch


@router.delete("/{id}")
def delete_inventory_batch(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete an inventory batch."""
    item = db.query(InventoryBatch).filter(InventoryBatch.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Inventory batch not found")

    db.delete(item)
    db.commit()
    return {"message": "Inventory batch deleted successfully"}
