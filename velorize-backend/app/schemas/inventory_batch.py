from pydantic import BaseModel, Field
from typing import Optional
from datetime import date, datetime
from decimal import Decimal


class InventoryBatchBase(BaseModel):
    rm_id: int
    supplier_id: Optional[int] = None
    po_line_id: Optional[int] = None
    quantity_received: Decimal = Field(..., gt=0)
    quantity_remaining: Decimal = Field(..., ge=0)
    received_date: date
    expiry_date: Optional[date] = None
    batch_cost: Optional[Decimal] = Field(None, ge=0)
    stock_category: str = Field(default="Unrestricted", max_length=20)
    storage_location: str = Field(..., max_length=50)
    disposed_qty: Decimal = Decimal("0")
    disposed_date: Optional[date] = None
    disposal_reason: Optional[str] = Field(None, max_length=100)


class InventoryBatchCreate(BaseModel):
    """Create request — batch_code is auto-generated, not user-provided."""
    rm_id: int
    supplier_id: Optional[int] = None
    po_line_id: Optional[int] = None
    quantity_received: Decimal = Field(..., gt=0)
    quantity_remaining: Decimal = Field(..., ge=0)
    received_date: date
    expiry_date: Optional[date] = None
    batch_cost: Optional[Decimal] = Field(None, ge=0)
    stock_category: str = Field(default="Unrestricted", max_length=20)
    storage_location: str = Field(..., max_length=50)


class InventoryBatchUpdate(BaseModel):
    quantity_remaining: Optional[Decimal] = Field(None, ge=0)
    stock_category: Optional[str] = Field(None, max_length=20)
    storage_location: Optional[str] = Field(None, max_length=50)
    disposed_qty: Optional[Decimal] = None
    disposed_date: Optional[date] = None
    disposal_reason: Optional[str] = Field(None, max_length=100)


class InventoryBatchResponse(InventoryBatchBase):
    id: int
    batch_code: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ── Stock Movement ─────────────────────────────────────────────

class StockMoveRequest(BaseModel):
    target_category: str = Field(max_length=20)
    target_location: Optional[str] = Field(None, max_length=50)
    quantity: Decimal = Field(gt=0)
    reason: str = Field(max_length=200)
