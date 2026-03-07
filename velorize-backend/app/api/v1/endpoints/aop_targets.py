from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.aop import AOPTarget
from app.schemas.aop import AOPTargetCreate, AOPTargetUpdate, AOPTargetResponse

router = APIRouter()


@router.get("/", response_model=List[AOPTargetResponse])
def list_aop_targets(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    fg_id: Optional[int] = None,
    fiscal_year: Optional[int] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve AOP targets with optional filters."""
    query = db.query(AOPTarget)

    if fg_id is not None:
        query = query.filter(AOPTarget.fg_id == fg_id)
    if fiscal_year is not None:
        query = query.filter(AOPTarget.fiscal_year == fiscal_year)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=AOPTargetResponse)
def get_aop_target(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single AOP target by ID."""
    item = db.query(AOPTarget).filter(AOPTarget.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="AOP target not found")
    return item


@router.post("/", response_model=AOPTargetResponse, status_code=201)
def create_aop_target(
    payload: AOPTargetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new AOP target."""
    item = AOPTarget(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=AOPTargetResponse)
def update_aop_target(
    id: int,
    payload: AOPTargetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing AOP target."""
    item = db.query(AOPTarget).filter(AOPTarget.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="AOP target not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_aop_target(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete an AOP target."""
    item = db.query(AOPTarget).filter(AOPTarget.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="AOP target not found")

    db.delete(item)
    db.commit()
    return {"message": "AOP target deleted successfully"}
