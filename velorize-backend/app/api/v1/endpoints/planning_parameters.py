from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.planning_parameter import PlanningParameter
from app.schemas.planning_parameter import PlanningParameterCreate, PlanningParameterUpdate, PlanningParameterResponse

router = APIRouter()


@router.get("/", response_model=List[PlanningParameterResponse])
def list_planning_parameters(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    scope_type: Optional[str] = None,
    param_key: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve planning parameters with optional filters."""
    query = db.query(PlanningParameter)

    if scope_type is not None:
        query = query.filter(PlanningParameter.scope_type == scope_type)
    if param_key is not None:
        query = query.filter(PlanningParameter.param_key == param_key)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=PlanningParameterResponse)
def get_planning_parameter(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single planning parameter by ID."""
    item = db.query(PlanningParameter).filter(PlanningParameter.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Planning parameter not found")
    return item


@router.post("/", response_model=PlanningParameterResponse, status_code=201)
def create_planning_parameter(
    payload: PlanningParameterCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new planning parameter."""
    item = PlanningParameter(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=PlanningParameterResponse)
def update_planning_parameter(
    id: int,
    payload: PlanningParameterUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing planning parameter."""
    item = db.query(PlanningParameter).filter(PlanningParameter.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Planning parameter not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_planning_parameter(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a planning parameter."""
    item = db.query(PlanningParameter).filter(PlanningParameter.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Planning parameter not found")

    db.delete(item)
    db.commit()
    return {"message": "Planning parameter deleted successfully"}
