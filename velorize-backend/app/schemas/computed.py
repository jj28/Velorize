"""Response schemas for the 10 computed views (service layer outputs)."""

from datetime import date
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel


# P2: BOM Explosion output
class RMRequirementItem(BaseModel):
    rm_id: int
    rm_name: str
    rm_sku: str
    unit_of_measure: str
    week_start_date: date
    gross_requirement: Decimal
    safety_buffer: Decimal
    total_requirement: Decimal
    available_stock: Decimal
    in_transit_qty: Decimal
    net_requirement: Decimal


# P4: Coverage status
class CoverageStatusItem(BaseModel):
    rm_id: int
    rm_name: str
    rm_sku: str = ""
    category: str = ""
    available_stock: Decimal
    weekly_requirement: Decimal
    daily_usage_today: Decimal
    coverage_days: int
    git_qty: Decimal = Decimal("0")
    coverage_after_git_days: int = 0
    lead_time_days: int
    status: str  # CRITICAL / LOW / OK
    earliest_expiry: Optional[date] = None


# P4: Coverage weekly projection
class CoverageWeekItem(BaseModel):
    week_label: str  # "Current", "Week+1", "Week+2"
    week_start_date: date
    available_stock: Decimal
    weekly_requirement: Decimal
    coverage_days: int
    git_qty: Decimal = Decimal("0")
    coverage_after_git_days: int = 0
    status: str


class CoverageWeeklyView(BaseModel):
    rm_id: int
    rm_name: str
    rm_sku: str
    category: str
    lead_time_days: int
    earliest_expiry: Optional[date] = None
    weeks: List[CoverageWeekItem]


# P5: Order recommendations
class OrderRecommendationItem(BaseModel):
    supplier_id: int
    supplier_name: str
    rm_id: int
    rm_name: str
    net_requirement: Decimal
    raw_order_qty: Decimal
    final_order_qty: Decimal
    unit_cost: Decimal
    line_total: Decimal
    order_by_date: date
    urgency: str  # URGENT / PLAN / FUTURE


# P6: Expiry alerts
class ExpiryAlertItem(BaseModel):
    batch_id: int
    batch_code: str
    rm_id: int
    rm_name: str
    quantity_remaining: Decimal
    expiry_date: date
    days_until_expiry: int
    projected_usage: Decimal
    will_consume_before_expiry: bool
    waste_risk_qty: Decimal
    disposed_qty: Decimal
    disposed_date: Optional[date] = None
    disposal_reason: Optional[str] = None
    recommended_action: str


# P5.5: Forecast accuracy
class ForecastAccuracyItem(BaseModel):
    fg_id: int
    fg_name: str
    week_start_date: date
    forecasted_qty: int
    actual_qty: int
    absolute_error: int
    pct_error: Decimal
    bias: int
    mape_4wk: Optional[Decimal] = None
    event_id: Optional[int] = None


# 5.6: Inventory report (MB52 style)
class InventoryReportItem(BaseModel):
    rm_id: int
    rm_sku: str
    rm_name: str
    category: str
    batch_code: str
    stock_category: str
    storage_location: str
    quantity_remaining: Decimal
    unit_of_measure: str
    batch_cost: Optional[Decimal] = None
    batch_value: Optional[Decimal] = None
    received_date: date
    expiry_date: Optional[date] = None
    days_to_expiry: Optional[int] = None
    aging_bucket: str
    supplier_name: Optional[str] = None
    po_number: Optional[str] = None


# P7: Demand volatility
class DemandVolatilityFGItem(BaseModel):
    fg_id: int
    fg_name: str
    lookback_weeks: int
    avg_weekly_sales: Decimal
    stddev_weekly_sales: Decimal
    cv: Decimal
    volatility_flag: str  # HIGH / NORMAL
    trend_direction: str  # Increasing / Stable / Decreasing


class DemandVolatilityRMItem(BaseModel):
    rm_id: int
    rm_name: str
    contributing_fgs: List[str]
    avg_weekly_usage: Decimal
    stddev_weekly_usage: Decimal
    cv: Decimal
    volatility_flag: str
    current_buffer_pct: Decimal
    recommended_buffer_pct: Decimal


# 5.8: Inventory history
class InventoryHistoryItem(BaseModel):
    rm_id: int
    rm_name: str
    week_start_date: date
    active_stock_qty: Decimal
    active_stock_value: Decimal
    expiring_stock_qty: Decimal
    expired_blocked_qty: Decimal
    disposed_qty_this_week: Decimal
    disposed_value_this_week: Decimal
    total_batches_active: int
    oldest_batch_age_days: int


# P8: Product margin
class ProductMarginItem(BaseModel):
    fg_id: int
    fg_sku: str
    fg_name: str
    category: str
    selling_price: Decimal
    unit_cogs: Decimal
    unit_margin: Decimal
    margin_pct: Decimal
    top_cost_driver: str
    cost_change_flag: bool


# P8: AOP vs Forecast
class AOPVarianceItem(BaseModel):
    fg_id: Optional[int] = None
    fg_name: Optional[str] = None
    category: Optional[str] = None
    period_start: date
    period_end: date
    target_qty: int
    forecast_qty: int
    actual_qty: Optional[int] = None
    qty_variance: int
    qty_variance_pct: Decimal
    target_revenue: Decimal
    forecast_revenue: Decimal
    actual_revenue: Optional[Decimal] = None
    revenue_variance_pct: Decimal
    target_margin_pct: Optional[Decimal] = None
    forecast_margin_pct: Optional[Decimal] = None
    margin_variance_pp: Optional[Decimal] = None
    status: str  # On Track / At Risk / Behind
    ytd_actual_qty: Optional[int] = None
    ytd_target_qty: Optional[int] = None
    ytd_attainment_pct: Optional[Decimal] = None


# ── Dashboard KPIs ─────────────────────────────────────────────

class DashboardKPIItem(BaseModel):
    label: str
    value: Decimal
    target: Optional[Decimal] = None
    attainment_pct: Optional[Decimal] = None
    change_pct: Optional[Decimal] = None
    direction: Optional[str] = None  # "up" / "down" / "flat"


class DashboardKPIs(BaseModel):
    ytd_vs_aop: DashboardKPIItem
    mtd_vs_aop: DashboardKPIItem
    mom_change: DashboardKPIItem
    yoy_change: DashboardKPIItem


class DailySalesTrendItem(BaseModel):
    date: date
    total_sold: int
    aop_daily_target: Decimal


class YOYComparisonItem(BaseModel):
    date: date
    current_year_sales: int
    prior_year_sales: int


class ParetoSKUItem(BaseModel):
    fg_id: int
    fg_name: str
    fg_sku: str
    total_qty: int
    rank: int


class PromotionSuggestion(BaseModel):
    fg_id: int
    fg_name: str
    fg_sku: str
    margin_pct: Decimal
    expiring_rm_name: str
    days_to_expiry: int
    waste_risk_qty: Decimal


class ParetoSKUs(BaseModel):
    top_sellers_historical: List[ParetoSKUItem]
    top_sellers_mtd: List[ParetoSKUItem]
    promotion_suggestions: List[PromotionSuggestion]


# ── Safety Stock ───────────────────────────────────────────────

class SafetyStockItem(BaseModel):
    rm_id: int
    rm_name: str
    rm_sku: str
    category: str
    unit_of_measure: str
    is_perishable: bool
    shelf_life_months: Optional[int] = None
    avg_weekly_usage: Decimal
    stddev_weekly_usage: Decimal
    cv: Decimal
    lead_time_days: int
    service_level_z: Decimal
    service_level_pct: str  # e.g. "95%"
    calculated_safety_stock: Decimal
    perishable_cap: Optional[Decimal] = None
    is_capped: bool = False
    final_safety_stock: Decimal
    equivalent_buffer_pct: Decimal
    current_soh: Decimal
    gap: Decimal  # soh - safety_stock (positive = above, negative = below)
    status: str  # ABOVE / BELOW / CRITICAL


class SafetyStockSaveItem(BaseModel):
    rm_id: int
    safety_stock_qty: Decimal
    notes: Optional[str] = None


class SafetyStockSaveRequest(BaseModel):
    items: List[SafetyStockSaveItem]


class SafetyStockSaveResponse(BaseModel):
    updated_count: int


# ── Executive Dashboard ─────────────────────────────────────────────

class ExecutiveFinancialKPIs(BaseModel):
    inventory_value: Decimal
    at_risk_value: Decimal
    mtd_disposal_value: Decimal
    ytd_disposal_value: Decimal


class RevenueKPIs(BaseModel):
    mtd_revenue: Decimal
    mtd_target_revenue: Decimal
    mtd_attainment_pct: Decimal
    ytd_revenue: Decimal
    ytd_target_revenue: Decimal
    ytd_attainment_pct: Decimal
    mom_change_pct: Decimal
    yoy_change_pct: Decimal
    mom_direction: str  # "up" / "down"
    yoy_direction: str


class MonthlyRevenueTrendItem(BaseModel):
    month: str  # e.g. "Jan 2026"
    month_start: date
    actual_revenue: Decimal
    aop_target_revenue: Decimal
    prior_year_revenue: Decimal
    is_future: bool


class CategoryPerformanceItem(BaseModel):
    category: str
    mtd_revenue: Decimal
    ytd_revenue: Decimal
    mtd_units: int
    mtd_aop_attainment_pct: Decimal
    mom_change_pct: Decimal


class ABCProductItem(BaseModel):
    fg_id: int
    fg_name: str
    fg_sku: str
    abc_class: str  # "A", "B", "C"
    cumulative_revenue_pct: Decimal
    mtd_revenue: Decimal
    ytd_revenue: Decimal
    margin_pct: Decimal
    mom_change_pct: Decimal


class DisposalTrendItem(BaseModel):
    month: str
    month_start: date
    disposal_value: Decimal
    disposal_qty: Decimal
    batch_count: int
