from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.storage_location import StorageLocation
from app.schemas.storage_location import (
    StorageLocationCreate, StorageLocationUpdate, StorageLocationResponse,
)

router = APIRouter()


@router.get("/", response_model=List[StorageLocationResponse])
def list_storage_locations(
    db: Session = Depends(get_db),
    active_only: Optional[bool] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve all storage locations, optionally filtered by active status."""
    query = db.query(StorageLocation)
    if active_only is not None:
        query = query.filter(StorageLocation.is_active == active_only)
    return query.order_by(StorageLocation.name).all()


@router.get("/{id}", response_model=StorageLocationResponse)
def get_storage_location(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single storage location by ID."""
    item = db.query(StorageLocation).filter(StorageLocation.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Storage location not found")
    return item


@router.post("/", response_model=StorageLocationResponse, status_code=201)
def create_storage_location(
    payload: StorageLocationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new storage location."""
    existing = db.query(StorageLocation).filter(StorageLocation.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=409, detail="Storage location with this name already exists")
    item = StorageLocation(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=StorageLocationResponse)
def update_storage_location(
    id: int,
    payload: StorageLocationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing storage location."""
    item = db.query(StorageLocation).filter(StorageLocation.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Storage location not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_storage_location(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a storage location."""
    item = db.query(StorageLocation).filter(StorageLocation.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Storage location not found")

    db.delete(item)
    db.commit()
    return {"message": "Storage location deleted successfully"}
