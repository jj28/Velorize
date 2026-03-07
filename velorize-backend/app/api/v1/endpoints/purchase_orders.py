from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.purchase_order import PurchaseOrder, POLineItem
from app.models.inventory_batch import InventoryBatch
from app.models.raw_material import RawMaterial
from app.schemas.purchase_order import (
    POCreate, POUpdate, POResponse,
    POReceiveRequest, POShortageRequest, POCloseRequest,
)

router = APIRouter()


def _generate_batch_code(db: Session, rm_id: int, received_date: date) -> str:
    """Auto-generate batch code: {RM_SHORT}-{YYYYMMDD}-{SEQ}."""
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


@router.get("/", response_model=List[POResponse])
def list_purchase_orders(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    status: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve purchase orders with optional status filter."""
    query = db.query(PurchaseOrder)
    if status is not None:
        query = query.filter(PurchaseOrder.status == status)
    return query.order_by(PurchaseOrder.order_date.desc()).offset(skip).limit(limit).all()


@router.get("/{id}", response_model=POResponse)
def get_purchase_order(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single purchase order by ID."""
    item = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    return item


@router.post("/", response_model=POResponse, status_code=201)
def create_purchase_order(
    payload: POCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new purchase order with line items."""
    # Generate PO number
    count = db.query(func.count(PurchaseOrder.id)).scalar() or 0
    po_number = f"PO-{count + 1:06d}"

    po = PurchaseOrder(
        po_number=po_number,
        supplier_id=payload.supplier_id,
        order_date=payload.order_date,
        expected_delivery=payload.expected_delivery,
        notes=payload.notes,
        status="draft",
    )

    total = Decimal("0")
    for li in payload.line_items:
        line = POLineItem(
            rm_id=li.rm_id,
            ordered_qty=li.ordered_qty,
            unit_cost=li.unit_cost,
        )
        total += li.ordered_qty * li.unit_cost
        po.line_items.append(line)

    po.total_cost = total
    db.add(po)
    db.commit()
    db.refresh(po)
    return po


@router.put("/{id}", response_model=POResponse)
def update_purchase_order(
    id: int,
    payload: POUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing purchase order."""
    item = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_purchase_order(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a purchase order."""
    item = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    db.delete(item)
    db.commit()
    return {"message": "Purchase order deleted successfully"}


# ---------------------------------------------------------------------------
# Workflow endpoints
# ---------------------------------------------------------------------------


@router.post("/{po_id}/submit", response_model=POResponse)
def submit_purchase_order(
    po_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Submit a draft purchase order (draft -> submitted)."""
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    if po.status != "draft":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot submit a purchase order with status '{po.status}'. Must be 'draft'.",
        )

    po.status = "submitted"
    db.commit()
    db.refresh(po)
    return po


@router.post("/{po_id}/confirm", response_model=POResponse)
def confirm_purchase_order(
    po_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Confirm a submitted purchase order (submitted -> confirmed)."""
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    if po.status != "submitted":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot confirm a purchase order with status '{po.status}'. Must be 'submitted'.",
        )

    po.status = "confirmed"
    db.commit()
    db.refresh(po)
    return po


@router.post("/{po_id}/receive", response_model=POResponse)
def receive_purchase_order(
    po_id: int,
    payload: POReceiveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Receive goods against a confirmed purchase order.

    For each line:
    - Updates POLineItem.received_qty and line_status
    - Auto-generates batch_code if not provided
    - Creates an InventoryBatch record
    """
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    if po.status not in ("confirmed", "submitted"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot receive against a purchase order with status '{po.status}'.",
        )

    for line_req in payload.line_items:
        line_item = (
            db.query(POLineItem)
            .filter(POLineItem.id == line_req.po_line_id, POLineItem.po_id == po_id)
            .first()
        )
        if not line_item:
            raise HTTPException(
                status_code=404,
                detail=f"PO line item {line_req.po_line_id} not found for this purchase order",
            )

        # Update received quantity on the line item
        line_item.received_qty = (line_item.received_qty or 0) + line_req.qty_received

        # Update line status based on received vs ordered
        if line_item.received_qty >= line_item.ordered_qty:
            line_item.line_status = "received"
        else:
            line_item.line_status = "partial"

        # Auto-generate batch code if not provided
        batch_code = line_req.batch_code or _generate_batch_code(
            db, line_item.rm_id, payload.actual_delivery
        )

        # Create an InventoryBatch for the received goods
        batch = InventoryBatch(
            batch_code=batch_code,
            rm_id=line_item.rm_id,
            supplier_id=po.supplier_id,
            po_line_id=line_item.id,
            quantity_received=line_req.qty_received,
            quantity_remaining=line_req.qty_received,
            received_date=payload.actual_delivery,
            expiry_date=line_req.expiry_date,
            batch_cost=line_item.unit_cost,
            storage_location=line_req.storage_location,
        )
        db.add(batch)

    # Update PO-level delivery date
    po.actual_delivery = payload.actual_delivery

    # Determine if all lines are fully received
    all_lines = (
        db.query(POLineItem).filter(POLineItem.po_id == po_id).all()
    )
    all_received = all(
        (line.received_qty or 0) >= line.ordered_qty for line in all_lines
    )

    if all_received:
        po.status = "delivered"

    db.commit()
    db.refresh(po)
    return po


@router.post("/{po_id}/close", response_model=POResponse)
def close_purchase_order(
    po_id: int,
    payload: Optional[POCloseRequest] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Close a PO — auto-calculates shortage per line where received < ordered."""
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    if po.status not in ("confirmed", "submitted", "delivered"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot close a purchase order with status '{po.status}'.",
        )

    # Auto-calculate shortage per line
    for line in po.line_items:
        received = line.received_qty or Decimal("0")
        if received < line.ordered_qty:
            line.shortage_qty = line.ordered_qty - received
            if not line.shortage_reason:
                line.shortage_reason = "Auto-calculated on PO close"
            line.line_status = "partial"
        else:
            line.line_status = "received"

    po.status = "closed"
    if payload and payload.notes:
        po.notes = (po.notes or "") + f"\n[Close note] {payload.notes}"

    db.commit()
    db.refresh(po)
    return po


@router.put("/{po_id}/lines/{line_id}/shortage", response_model=POResponse)
def record_shortage(
    po_id: int,
    line_id: int,
    payload: POShortageRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Record shortage + reason + notes on a single PO line item."""
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    line_item = (
        db.query(POLineItem)
        .filter(POLineItem.id == line_id, POLineItem.po_id == po_id)
        .first()
    )
    if not line_item:
        raise HTTPException(
            status_code=404,
            detail=f"PO line item {line_id} not found for this purchase order",
        )

    line_item.shortage_qty = payload.shortage_qty
    line_item.shortage_reason = payload.shortage_reason
    line_item.shortage_notes = payload.shortage_notes

    db.commit()
    db.refresh(po)
    return po
