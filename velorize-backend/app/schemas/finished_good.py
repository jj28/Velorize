from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from decimal import Decimal


class FinishedGoodBase(BaseModel):
    fg_name: str = Field(..., max_length=100)
    fg_sku: str = Field(..., max_length=30)
    category: str = Field(..., max_length=50)
    size: str = Field(default="Regular", max_length=20)
    selling_price: Decimal = Field(..., gt=0)
    is_active: bool = True


class FinishedGoodCreate(FinishedGoodBase):
    pass


class FinishedGoodUpdate(BaseModel):
    fg_name: Optional[str] = Field(None, max_length=100)
    fg_sku: Optional[str] = Field(None, max_length=30)
    category: Optional[str] = Field(None, max_length=50)
    size: Optional[str] = Field(None, max_length=20)
    selling_price: Optional[Decimal] = Field(None, gt=0)
    is_active: Optional[bool] = None


class FinishedGoodResponse(FinishedGoodBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
