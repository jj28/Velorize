from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class ShortageItem(BaseModel):
    rm_id: int
    rm_name: str
    required_qty: float
    available_qty: float


class ConsumptionApprovalResponse(BaseModel):
    id: int
    sales_history_id: Optional[int] = None
    fg_id: int
    quantity_sold: int
    status: str
    shortages_json: Optional[list] = None
    requested_by: int
    approved_by: Optional[int] = None
    approved_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ConsumptionApproveRequest(BaseModel):
    notes: Optional[str] = None


class ConsumptionRejectRequest(BaseModel):
    notes: Optional[str] = None


class ConsumptionCheckResponse(BaseModel):
    sufficient: bool
    shortages: List[ShortageItem] = []
    sales_history_id: Optional[int] = None
    approval_id: Optional[int] = None
