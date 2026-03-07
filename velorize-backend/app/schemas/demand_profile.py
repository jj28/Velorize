from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Optional, List
from datetime import date, datetime
from decimal import Decimal


class DemandProfileBase(BaseModel):
    profile_code: str = Field(max_length=30)
    profile_name: str = Field(max_length=100)
    mon_pct: Decimal = Field(ge=0, le=100)
    tue_pct: Decimal = Field(ge=0, le=100)
    wed_pct: Decimal = Field(ge=0, le=100)
    thu_pct: Decimal = Field(ge=0, le=100)
    fri_pct: Decimal = Field(ge=0, le=100)
    sat_pct: Decimal = Field(ge=0, le=100)
    sun_pct: Decimal = Field(ge=0, le=100)
    description: Optional[str] = None
    is_active: bool = True

    @model_validator(mode="after")
    def check_pct_sum(self):
        total = (
            self.mon_pct + self.tue_pct + self.wed_pct + self.thu_pct
            + self.fri_pct + self.sat_pct + self.sun_pct
        )
        if total != Decimal("100"):
            raise ValueError(
                f"Sum of daily percentages must equal 100, got {total}"
            )
        return self


class DemandProfileCreate(DemandProfileBase):
    pass


class DemandProfileUpdate(BaseModel):
    profile_code: Optional[str] = Field(default=None, max_length=30)
    profile_name: Optional[str] = Field(default=None, max_length=100)
    mon_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    tue_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    wed_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    thu_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    fri_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    sat_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    sun_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    description: Optional[str] = None
    is_active: Optional[bool] = None


class DemandProfileResponse(DemandProfileBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
