from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.rm_supplier import RMSupplier
from app.schemas.rm_supplier import RMSupplierCreate, RMSupplierUpdate, RMSupplierResponse

router = APIRouter()


@router.get("/", response_model=List[RMSupplierResponse])
def list_rm_suppliers(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    rm_id: Optional[int] = None,
    supplier_id: Optional[int] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve raw-material-to-supplier mappings with optional filters."""
    query = db.query(RMSupplier)

    if rm_id is not None:
        query = query.filter(RMSupplier.rm_id == rm_id)
    if supplier_id is not None:
        query = query.filter(RMSupplier.supplier_id == supplier_id)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=RMSupplierResponse)
def get_rm_supplier(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single RM-supplier mapping by ID."""
    item = db.query(RMSupplier).filter(RMSupplier.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="RM-supplier mapping not found")
    return item


@router.post("/", response_model=RMSupplierResponse, status_code=201)
def create_rm_supplier(
    payload: RMSupplierCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new RM-supplier mapping."""
    item = RMSupplier(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=RMSupplierResponse)
def update_rm_supplier(
    id: int,
    payload: RMSupplierUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing RM-supplier mapping."""
    item = db.query(RMSupplier).filter(RMSupplier.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="RM-supplier mapping not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_rm_supplier(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete an RM-supplier mapping."""
    item = db.query(RMSupplier).filter(RMSupplier.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="RM-supplier mapping not found")

    db.delete(item)
    db.commit()
    return {"message": "RM-supplier mapping deleted successfully"}
