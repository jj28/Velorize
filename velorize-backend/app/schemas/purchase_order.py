from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List
from datetime import date, datetime
from decimal import Decimal


# ── PO Line Items ──────────────────────────────────────────────

class POLineItemBase(BaseModel):
    rm_id: int
    ordered_qty: Decimal = Field(gt=0)
    unit_cost: Decimal = Field(gt=0)


class POLineItemCreate(POLineItemBase):
    pass


class POLineItemResponse(POLineItemBase):
    id: int
    po_id: int
    received_qty: Optional[Decimal] = None
    line_status: str
    shortage_qty: Optional[Decimal] = None
    shortage_reason: Optional[str] = None
    shortage_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Purchase Order ─────────────────────────────────────────────

class POBase(BaseModel):
    supplier_id: int
    order_date: date
    expected_delivery: date
    notes: Optional[str] = None


class POCreate(POBase):
    line_items: List[POLineItemCreate]


class POUpdate(BaseModel):
    expected_delivery: Optional[date] = None
    notes: Optional[str] = None
    status: Optional[str] = None


class POResponse(POBase):
    id: int
    po_number: str
    status: str
    actual_delivery: Optional[date] = None
    total_cost: Optional[Decimal] = None
    line_items: List[POLineItemResponse] = []
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Receiving ──────────────────────────────────────────────────

class POReceiveLineRequest(BaseModel):
    po_line_id: int
    qty_received: Decimal = Field(gt=0)
    batch_code: Optional[str] = Field(None, max_length=30)
    expiry_date: Optional[date] = None
    storage_location: str = Field(max_length=50)


class POReceiveRequest(BaseModel):
    actual_delivery: date
    line_items: List[POReceiveLineRequest]


# ── Shortage ───────────────────────────────────────────────────

class POShortageRequest(BaseModel):
    shortage_qty: Decimal = Field(gt=0)
    shortage_reason: str = Field(max_length=200)
    shortage_notes: Optional[str] = None


# ── Close PO ───────────────────────────────────────────────────

class POCloseRequest(BaseModel):
    notes: Optional[str] = None
