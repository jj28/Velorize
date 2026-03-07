from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.supplier import Supplier
from app.schemas.supplier import SupplierCreate, SupplierUpdate, SupplierResponse

router = APIRouter()


@router.get("/", response_model=List[SupplierResponse])
def list_suppliers(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    is_active: Optional[bool] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve suppliers with optional filters."""
    query = db.query(Supplier)

    if is_active is not None:
        query = query.filter(Supplier.is_active == is_active)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=SupplierResponse)
def get_supplier(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single supplier by ID."""
    item = db.query(Supplier).filter(Supplier.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Supplier not found")
    return item


@router.post("/", response_model=SupplierResponse, status_code=201)
def create_supplier(
    payload: SupplierCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new supplier."""
    item = Supplier(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=SupplierResponse)
def update_supplier(
    id: int,
    payload: SupplierUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing supplier."""
    item = db.query(Supplier).filter(Supplier.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Supplier not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_supplier(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a supplier."""
    item = db.query(Supplier).filter(Supplier.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Supplier not found")

    db.delete(item)
    db.commit()
    return {"message": "Supplier deleted successfully"}
