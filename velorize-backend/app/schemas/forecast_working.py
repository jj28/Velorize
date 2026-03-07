from pydantic import BaseModel, Field, computed_field
from typing import Optional, List
from datetime import date, datetime


class ForecastWorkingResponse(BaseModel):
    id: int
    fg_id: int
    week_start_date: date
    forecasted_qty: int
    statistical_qty: int
    source: str
    last_edited_by: Optional[str] = None
    last_edited_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def is_edited(self) -> bool:
        return self.source != "statistical"

    class Config:
        from_attributes = True


class ForecastWorkingBulkUpdateItem(BaseModel):
    fg_id: int
    week_start_date: date
    forecasted_qty: int = Field(ge=0)
    notes: Optional[str] = None


class ForecastWorkingBulkUpdate(BaseModel):
    items: List[ForecastWorkingBulkUpdateItem]


class ForecastWorkingGenerateRequest(BaseModel):
    fg_id: Optional[int] = None
    horizon_weeks: int = Field(default=12, ge=1, le=52)
