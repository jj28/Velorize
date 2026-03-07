from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Optional, List
from datetime import date, datetime
from decimal import Decimal


class AOPTargetBase(BaseModel):
    fg_id: Optional[int] = None
    category: Optional[str] = Field(default=None, max_length=50)
    period_type: str = Field(max_length=10)
    period_start: date
    period_end: date
    target_qty: int = Field(ge=0)
    target_revenue: Decimal = Field(ge=0)
    target_cogs: Optional[Decimal] = None
    target_margin_pct: Optional[Decimal] = None
    fiscal_year: int
    notes: Optional[str] = None


class AOPTargetCreate(AOPTargetBase):
    pass


class AOPTargetUpdate(BaseModel):
    fg_id: Optional[int] = None
    category: Optional[str] = Field(default=None, max_length=50)
    period_type: Optional[str] = Field(default=None, max_length=10)
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    target_qty: Optional[int] = Field(default=None, ge=0)
    target_revenue: Optional[Decimal] = Field(default=None, ge=0)
    target_cogs: Optional[Decimal] = None
    target_margin_pct: Optional[Decimal] = None
    fiscal_year: Optional[int] = None
    notes: Optional[str] = None


class AOPTargetResponse(AOPTargetBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
