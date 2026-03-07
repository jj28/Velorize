from pydantic import BaseModel, Field
from typing import Optional
from datetime import date, datetime
from decimal import Decimal


class BOMBase(BaseModel):
    fg_id: int
    rm_id: int
    quantity_per_unit: Decimal = Field(..., gt=0)
    yield_factor: Decimal = Field(default=Decimal("1.00"), gt=0, le=Decimal("1.00"))
    is_optional: bool = False
    effective_from: date
    effective_to: Optional[date] = None
    notes: Optional[str] = None


class BOMCreate(BOMBase):
    pass


class BOMUpdate(BaseModel):
    fg_id: int
    rm_id: int
    quantity_per_unit: Optional[Decimal] = Field(None, gt=0)
    yield_factor: Optional[Decimal] = Field(None, gt=0, le=Decimal("1.00"))
    is_optional: Optional[bool] = None
    effective_from: Optional[date] = None
    effective_to: Optional[date] = None
    notes: Optional[str] = None


class BOMResponse(BOMBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
