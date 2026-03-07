from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import date, datetime


class SalesHistoryBase(BaseModel):
    fg_id: int
    sale_date: date
    quantity_sold: int = Field(..., ge=0)
    event_id: Optional[int] = None


class SalesHistoryCreate(SalesHistoryBase):
    pass


class SalesHistoryBulkCreate(BaseModel):
    items: List[SalesHistoryCreate]


class SalesHistoryResponse(SalesHistoryBase):
    id: int
    week_start_date: date
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ── CSV Upload ─────────────────────────────────────────────────

class SalesHistoryCSVUploadResponse(BaseModel):
    inserted: int
    updated: int
    errors: List[str] = []
