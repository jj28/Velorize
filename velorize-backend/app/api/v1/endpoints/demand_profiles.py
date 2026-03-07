from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.demand_profile import DemandProfile
from app.schemas.demand_profile import DemandProfileCreate, DemandProfileUpdate, DemandProfileResponse

router = APIRouter()


@router.get("/", response_model=List[DemandProfileResponse])
def list_demand_profiles(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve demand profiles."""
    query = db.query(DemandProfile)
    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=DemandProfileResponse)
def get_demand_profile(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single demand profile by ID."""
    item = db.query(DemandProfile).filter(DemandProfile.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Demand profile not found")
    return item


@router.post("/", response_model=DemandProfileResponse, status_code=201)
def create_demand_profile(
    payload: DemandProfileCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new demand profile."""
    item = DemandProfile(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=DemandProfileResponse)
def update_demand_profile(
    id: int,
    payload: DemandProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing demand profile."""
    item = db.query(DemandProfile).filter(DemandProfile.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Demand profile not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_demand_profile(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a demand profile."""
    item = db.query(DemandProfile).filter(DemandProfile.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Demand profile not found")

    db.delete(item)
    db.commit()
    return {"message": "Demand profile deleted successfully"}
