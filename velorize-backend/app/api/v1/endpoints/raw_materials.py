from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.raw_material import RawMaterial
from app.schemas.raw_material import RawMaterialCreate, RawMaterialUpdate, RawMaterialResponse

router = APIRouter()


@router.get("/", response_model=List[RawMaterialResponse])
def list_raw_materials(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    category: Optional[str] = None,
    storage_type: Optional[str] = None,
    is_active: Optional[bool] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve raw materials with optional filters."""
    query = db.query(RawMaterial)

    if category is not None:
        query = query.filter(RawMaterial.category == category)
    if storage_type is not None:
        query = query.filter(RawMaterial.storage_type == storage_type)
    if is_active is not None:
        query = query.filter(RawMaterial.is_active == is_active)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=RawMaterialResponse)
def get_raw_material(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single raw material by ID."""
    item = db.query(RawMaterial).filter(RawMaterial.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Raw material not found")
    return item


@router.post("/", response_model=RawMaterialResponse, status_code=201)
def create_raw_material(
    payload: RawMaterialCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new raw material."""
    item = RawMaterial(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=RawMaterialResponse)
def update_raw_material(
    id: int,
    payload: RawMaterialUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing raw material."""
    item = db.query(RawMaterial).filter(RawMaterial.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Raw material not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_raw_material(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a raw material."""
    item = db.query(RawMaterial).filter(RawMaterial.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Raw material not found")

    db.delete(item)
    db.commit()
    return {"message": "Raw material deleted successfully"}
