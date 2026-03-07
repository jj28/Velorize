from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Optional, List
from datetime import date, datetime
from decimal import Decimal


class ForecastBase(BaseModel):
    fg_id: int
    week_start_date: date
    forecasted_qty: int = Field(ge=0)
    confidence_level: str = Field(max_length=10)
    forecast_method: str = Field(max_length=30)
    is_manual_override: bool = False
    created_by: Optional[str] = Field(default=None, max_length=50)
    notes: Optional[str] = None


class ForecastCreate(ForecastBase):
    pass


class ForecastResponse(ForecastBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ForecastGenerateRequest(BaseModel):
    fg_id: Optional[int] = None
    horizon_weeks: int = Field(default=8, ge=1, le=52)
