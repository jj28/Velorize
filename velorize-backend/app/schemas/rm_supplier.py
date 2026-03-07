from pydantic import BaseModel, Field
from typing import Optional
from datetime import date, datetime
from decimal import Decimal


class RMSupplierBase(BaseModel):
    rm_id: int
    supplier_id: int
    unit_cost: Decimal = Field(..., gt=0)
    lead_time_days: int = Field(..., ge=0)
    min_order_qty: Decimal = Field(default=Decimal("1.0"), ge=0)
    order_increment: Optional[Decimal] = Field(None, ge=0)
    is_preferred: bool = False
    effective_from: date
    effective_to: Optional[date] = None
    notes: Optional[str] = None


class RMSupplierCreate(RMSupplierBase):
    pass


class RMSupplierUpdate(BaseModel):
    rm_id: int
    supplier_id: int
    unit_cost: Optional[Decimal] = Field(None, gt=0)
    lead_time_days: Optional[int] = Field(None, ge=0)
    min_order_qty: Optional[Decimal] = Field(None, ge=0)
    order_increment: Optional[Decimal] = Field(None, ge=0)
    is_preferred: Optional[bool] = None
    effective_from: Optional[date] = None
    effective_to: Optional[date] = None
    notes: Optional[str] = None


class RMSupplierResponse(RMSupplierBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
