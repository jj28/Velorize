from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class RawMaterialBase(BaseModel):
    rm_name: str = Field(..., max_length=100)
    rm_sku: str = Field(..., max_length=30)
    category: str = Field(..., max_length=50)
    sub_category: Optional[str] = Field(None, max_length=50)
    unit_of_measure: str = Field(..., max_length=20)
    is_perishable: bool = True
    default_shelf_life_months: Optional[int] = None
    storage_type: str = Field(..., max_length=30)
    is_active: bool = True


class RawMaterialCreate(RawMaterialBase):
    pass


class RawMaterialUpdate(BaseModel):
    rm_name: Optional[str] = Field(None, max_length=100)
    rm_sku: Optional[str] = Field(None, max_length=30)
    category: Optional[str] = Field(None, max_length=50)
    sub_category: Optional[str] = Field(None, max_length=50)
    unit_of_measure: Optional[str] = Field(None, max_length=20)
    is_perishable: Optional[bool] = None
    default_shelf_life_months: Optional[int] = None
    storage_type: Optional[str] = Field(None, max_length=30)
    is_active: Optional[bool] = None


class RawMaterialResponse(RawMaterialBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
