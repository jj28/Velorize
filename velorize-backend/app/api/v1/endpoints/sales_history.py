import csv
import io
from datetime import date, datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User, UserRole
from app.models.sales_history import SalesHistory
from app.models.finished_good import FinishedGood
from app.models.inventory_transaction import InventoryTransaction
from app.models.consumption_approval import ConsumptionApproval
from app.schemas.sales_history import (
    SalesHistoryCreate, SalesHistoryBulkCreate, SalesHistoryResponse,
    SalesHistoryCSVUploadResponse,
)
from app.schemas.consumption_approval import (
    ConsumptionApprovalResponse, ConsumptionApproveRequest,
    ConsumptionRejectRequest,
)
from app.schemas.inventory_transaction import InventoryTransactionResponse
from app.services.inventory_consumption_service import (
    check_availability, consume_inventory,
)

router = APIRouter()


def _monday_of(d: date) -> date:
    """Return the Monday of the week containing date d."""
    return d - timedelta(days=d.weekday())


@router.get("/", response_model=List[SalesHistoryResponse])
def list_sales_history(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    fg_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve sales history records with optional filters."""
    query = db.query(SalesHistory)

    if fg_id is not None:
        query = query.filter(SalesHistory.fg_id == fg_id)
    if start_date is not None:
        query = query.filter(SalesHistory.sale_date >= start_date)
    if end_date is not None:
        query = query.filter(SalesHistory.sale_date <= end_date)

    return query.order_by(SalesHistory.sale_date.desc()).offset(skip).limit(limit).all()


@router.get("/pending-approvals", response_model=List[ConsumptionApprovalResponse])
def list_pending_approvals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """List consumption approvals with status='pending'."""
    return (
        db.query(ConsumptionApproval)
        .filter(ConsumptionApproval.status == "pending")
        .order_by(ConsumptionApproval.created_at.desc())
        .all()
    )


@router.get("/consumption-log", response_model=List[InventoryTransactionResponse])
def list_consumption_log(
    db: Session = Depends(get_db),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_active_user),
):
    """List recent inventory transactions (consumption log)."""
    return (
        db.query(InventoryTransaction)
        .order_by(InventoryTransaction.created_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/{id}", response_model=SalesHistoryResponse)
def get_sales_history(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single sales history record by ID."""
    item = db.query(SalesHistory).filter(SalesHistory.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Sales history record not found")
    return item


@router.post("/", status_code=201)
def create_sales_history(
    payload: SalesHistoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create or upsert a sales history record. Auto-consumes inventory via BOM.

    - If (fg_id, sale_date) already exists, returns 409 with existing record details
      so the frontend can prompt the user to confirm an update.
    - After insert: checks RM availability and auto-consumes if sufficient.
    - If insufficient: creates a ConsumptionApproval and returns 409 with shortage details.
    """
    # Check for existing record (same product + same date)
    existing = (
        db.query(SalesHistory)
        .filter(
            SalesHistory.fg_id == payload.fg_id,
            SalesHistory.sale_date == payload.sale_date,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=409,
            detail={
                "type": "duplicate",
                "message": f"Record already exists for this product on {payload.sale_date}",
                "existing_id": existing.id,
                "existing_qty": existing.quantity_sold,
            },
        )

    # Create the sales record
    item = SalesHistory(
        fg_id=payload.fg_id,
        sale_date=payload.sale_date,
        week_start_date=_monday_of(payload.sale_date),
        quantity_sold=payload.quantity_sold,
        event_id=payload.event_id,
    )
    db.add(item)
    db.flush()

    # Check RM availability and auto-consume
    result = check_availability(db, payload.fg_id, payload.quantity_sold)

    if result["sufficient"]:
        consume_inventory(
            db, payload.fg_id, payload.quantity_sold,
            sales_history_id=item.id, user_id=current_user.id,
            transaction_type="auto_consumption",
        )
        db.commit()
        db.refresh(item)
        return item
    else:
        # Create pending approval
        approval = ConsumptionApproval(
            sales_history_id=item.id,
            fg_id=payload.fg_id,
            quantity_sold=payload.quantity_sold,
            status="pending",
            shortages_json=result["shortages"],
            requested_by=current_user.id,
        )
        db.add(approval)
        db.commit()
        db.refresh(item)
        db.refresh(approval)

        raise HTTPException(
            status_code=409,
            detail={
                "type": "insufficient_stock",
                "message": "Insufficient raw material stock for this sale",
                "sales_history_id": item.id,
                "approval_id": approval.id,
                "shortages": result["shortages"],
            },
        )


@router.post("/{id}/approve-consumption", response_model=ConsumptionApprovalResponse)
def approve_consumption(
    id: int,
    payload: ConsumptionApproveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Approve consumption for a sale with insufficient stock. Admin/SOP Leader only."""
    if current_user.role not in (UserRole.ADMIN, UserRole.SOP_LEADER):
        raise HTTPException(status_code=403, detail="Only admin or SOP leader can approve consumption")

    approval = db.query(ConsumptionApproval).filter(ConsumptionApproval.id == id).first()
    if not approval:
        raise HTTPException(status_code=404, detail="Consumption approval not found")
    if approval.status != "pending":
        raise HTTPException(status_code=400, detail=f"Approval is already {approval.status}")

    # Consume inventory despite shortage
    consume_inventory(
        db, approval.fg_id, approval.quantity_sold,
        sales_history_id=approval.sales_history_id,
        user_id=current_user.id,
        transaction_type="approved_consumption",
    )

    approval.status = "approved"
    approval.approved_by = current_user.id
    approval.approved_at = datetime.utcnow()
    approval.notes = payload.notes

    db.commit()
    db.refresh(approval)
    return approval


@router.post("/{id}/reject-consumption", response_model=ConsumptionApprovalResponse)
def reject_consumption(
    id: int,
    payload: ConsumptionRejectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Reject consumption for a sale with insufficient stock."""
    if current_user.role not in (UserRole.ADMIN, UserRole.SOP_LEADER):
        raise HTTPException(status_code=403, detail="Only admin or SOP leader can reject consumption")

    approval = db.query(ConsumptionApproval).filter(ConsumptionApproval.id == id).first()
    if not approval:
        raise HTTPException(status_code=404, detail="Consumption approval not found")
    if approval.status != "pending":
        raise HTTPException(status_code=400, detail=f"Approval is already {approval.status}")

    approval.status = "rejected"
    approval.approved_by = current_user.id
    approval.approved_at = datetime.utcnow()
    approval.notes = payload.notes

    db.commit()
    db.refresh(approval)
    return approval


@router.post("/bulk", response_model=List[SalesHistoryResponse], status_code=201)
def create_sales_history_bulk(
    payload: SalesHistoryBulkCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Bulk-create sales history records."""
    items = []
    for entry in payload.items:
        item = SalesHistory(
            fg_id=entry.fg_id,
            sale_date=entry.sale_date,
            week_start_date=_monday_of(entry.sale_date),
            quantity_sold=entry.quantity_sold,
            event_id=entry.event_id,
        )
        db.add(item)
        items.append(item)

    db.commit()
    for item in items:
        db.refresh(item)

    return items


@router.post("/upload-csv", response_model=SalesHistoryCSVUploadResponse)
async def upload_sales_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Upload CSV with columns: fg_sku, sale_date, quantity_sold.

    Resolves fg_sku to fg_id, auto-computes week_start_date, upserts on (fg_id, sale_date).
    """
    if not file.filename or not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    content = await file.read()
    text = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))

    # Build SKU -> FG lookup
    fgs = db.query(FinishedGood).all()
    sku_map = {fg.fg_sku: fg.id for fg in fgs}

    inserted = 0
    updated = 0
    errors = []

    for row_num, row in enumerate(reader, start=2):
        try:
            fg_sku = row.get("fg_sku", "").strip()
            sale_date_str = row.get("sale_date", "").strip()
            qty_str = row.get("quantity_sold", "").strip()

            if not fg_sku or not sale_date_str or not qty_str:
                errors.append(f"Row {row_num}: missing required field")
                continue

            fg_id = sku_map.get(fg_sku)
            if not fg_id:
                errors.append(f"Row {row_num}: unknown SKU '{fg_sku}'")
                continue

            sale_dt = date.fromisoformat(sale_date_str)
            qty = int(qty_str)
            week_start = _monday_of(sale_dt)

            # Upsert on (fg_id, sale_date)
            existing = (
                db.query(SalesHistory)
                .filter(
                    SalesHistory.fg_id == fg_id,
                    SalesHistory.sale_date == sale_dt,
                )
                .first()
            )
            if existing:
                existing.quantity_sold = qty
                existing.week_start_date = week_start
                updated += 1
            else:
                item = SalesHistory(
                    fg_id=fg_id,
                    sale_date=sale_dt,
                    week_start_date=week_start,
                    quantity_sold=qty,
                )
                db.add(item)
                inserted += 1

        except Exception as e:
            errors.append(f"Row {row_num}: {str(e)}")

    db.commit()
    return SalesHistoryCSVUploadResponse(inserted=inserted, updated=updated, errors=errors)


@router.put("/{id}", response_model=SalesHistoryResponse)
def update_sales_history(
    id: int,
    payload: SalesHistoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing sales history record."""
    item = db.query(SalesHistory).filter(SalesHistory.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Sales history record not found")

    item.fg_id = payload.fg_id
    item.sale_date = payload.sale_date
    item.week_start_date = _monday_of(payload.sale_date)
    item.quantity_sold = payload.quantity_sold
    item.event_id = payload.event_id

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_sales_history(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a sales history record."""
    item = db.query(SalesHistory).filter(SalesHistory.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Sales history record not found")

    db.delete(item)
    db.commit()
    return {"message": "Sales history record deleted successfully"}
