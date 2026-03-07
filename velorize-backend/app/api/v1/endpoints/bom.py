from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.bom import BOM
from app.schemas.bom import BOMCreate, BOMUpdate, BOMResponse

router = APIRouter()


@router.get("/", response_model=List[BOMResponse])
def list_boms(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    fg_id: Optional[int] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve BOMs with optional filters."""
    query = db.query(BOM)

    if fg_id is not None:
        query = query.filter(BOM.fg_id == fg_id)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=BOMResponse)
def get_bom(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single BOM by ID."""
    item = db.query(BOM).filter(BOM.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="BOM not found")
    return item


@router.post("/", response_model=BOMResponse, status_code=201)
def create_bom(
    payload: BOMCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new BOM."""
    item = BOM(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=BOMResponse)
def update_bom(
    id: int,
    payload: BOMUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing BOM."""
    item = db.query(BOM).filter(BOM.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="BOM not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_bom(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a BOM."""
    item = db.query(BOM).filter(BOM.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="BOM not found")

    db.delete(item)
    db.commit()
    return {"message": "BOM deleted successfully"}
