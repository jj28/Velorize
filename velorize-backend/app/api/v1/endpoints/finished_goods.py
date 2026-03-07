from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.finished_good import FinishedGood
from app.schemas.finished_good import FinishedGoodCreate, FinishedGoodUpdate, FinishedGoodResponse

router = APIRouter()


@router.get("/", response_model=List[FinishedGoodResponse])
def list_finished_goods(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    category: Optional[str] = None,
    is_active: Optional[bool] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve finished goods with optional filters."""
    query = db.query(FinishedGood)

    if category is not None:
        query = query.filter(FinishedGood.category == category)
    if is_active is not None:
        query = query.filter(FinishedGood.is_active == is_active)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=FinishedGoodResponse)
def get_finished_good(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single finished good by ID."""
    item = db.query(FinishedGood).filter(FinishedGood.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Finished good not found")
    return item


@router.post("/", response_model=FinishedGoodResponse, status_code=201)
def create_finished_good(
    payload: FinishedGoodCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new finished good."""
    item = FinishedGood(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=FinishedGoodResponse)
def update_finished_good(
    id: int,
    payload: FinishedGoodUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing finished good."""
    item = db.query(FinishedGood).filter(FinishedGood.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Finished good not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_finished_good(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a finished good."""
    item = db.query(FinishedGood).filter(FinishedGood.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Finished good not found")

    db.delete(item)
    db.commit()
    return {"message": "Finished good deleted successfully"}
