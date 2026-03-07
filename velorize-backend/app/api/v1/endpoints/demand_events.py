from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Optional

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.models.demand_event import DemandEvent
from app.schemas.demand_event import DemandEventCreate, DemandEventUpdate, DemandEventResponse

router = APIRouter()


@router.get("/", response_model=List[DemandEventResponse])
def list_demand_events(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    event_type: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
):
    """Retrieve demand events with optional filters."""
    query = db.query(DemandEvent)

    if event_type is not None:
        query = query.filter(DemandEvent.event_type == event_type)

    return query.offset(skip).limit(limit).all()


@router.get("/{id}", response_model=DemandEventResponse)
def get_demand_event(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get a single demand event by ID."""
    item = db.query(DemandEvent).filter(DemandEvent.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Demand event not found")
    return item


@router.post("/", response_model=DemandEventResponse, status_code=201)
def create_demand_event(
    payload: DemandEventCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new demand event."""
    item = DemandEvent(**payload.dict())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{id}", response_model=DemandEventResponse)
def update_demand_event(
    id: int,
    payload: DemandEventUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update an existing demand event."""
    item = db.query(DemandEvent).filter(DemandEvent.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Demand event not found")

    update_data = payload.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{id}")
def delete_demand_event(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a demand event."""
    item = db.query(DemandEvent).filter(DemandEvent.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Demand event not found")

    db.delete(item)
    db.commit()
    return {"message": "Demand event deleted successfully"}
