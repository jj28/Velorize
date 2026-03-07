from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class StorageLocationBase(BaseModel):
    name: str
    description: Optional[str] = None
    is_active: bool = True


class StorageLocationCreate(StorageLocationBase):
    pass


class StorageLocationUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class StorageLocationResponse(StorageLocationBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
