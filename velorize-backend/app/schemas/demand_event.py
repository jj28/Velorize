from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Optional, List
from datetime import date, datetime
from decimal import Decimal


class DemandEventBase(BaseModel):
    event_name: str = Field(max_length=100)
    event_type: str = Field(max_length=30)
    start_date: date
    end_date: date
    adjustment_factor: Decimal = Field(ge=0)
    affected_fg_id: Optional[int] = None
    demand_profile_id: Optional[int] = None
    is_recurring: bool = False
    notes: Optional[str] = None


class DemandEventCreate(DemandEventBase):
    pass


class DemandEventUpdate(BaseModel):
    event_name: Optional[str] = Field(default=None, max_length=100)
    event_type: Optional[str] = Field(default=None, max_length=30)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    adjustment_factor: Optional[Decimal] = Field(default=None, ge=0)
    affected_fg_id: Optional[int] = None
    demand_profile_id: Optional[int] = None
    is_recurring: Optional[bool] = None
    notes: Optional[str] = None


class DemandEventResponse(DemandEventBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
