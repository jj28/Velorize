from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Optional, List
from datetime import date, datetime
from decimal import Decimal


class PlanningParameterBase(BaseModel):
    param_key: str = Field(max_length=50)
    param_value: str = Field(max_length=200)
    scope_type: str = Field(default="global", max_length=20)
    scope_id: Optional[str] = Field(default=None, max_length=50)
    description: Optional[str] = None


class PlanningParameterCreate(PlanningParameterBase):
    pass


class PlanningParameterUpdate(BaseModel):
    param_value: Optional[str] = Field(default=None, max_length=200)
    description: Optional[str] = None


class PlanningParameterResponse(PlanningParameterBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
