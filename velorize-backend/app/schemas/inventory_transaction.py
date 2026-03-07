from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from decimal import Decimal


class InventoryTransactionResponse(BaseModel):
    id: int
    transaction_type: str
    fg_id: Optional[int] = None
    rm_id: int
    batch_id: int
    quantity_consumed: Decimal
    sales_history_id: Optional[int] = None
    approved_by: Optional[int] = None
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
