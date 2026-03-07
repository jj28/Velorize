"""Computation endpoints — P1-P8 planning operations + dashboard + safety stock."""

from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.deps import get_db, get_current_active_user
from app.models.user import User
from app.schemas.computed import (
    RMRequirementItem,
    CoverageStatusItem,
    CoverageWeeklyView,
    OrderRecommendationItem,
    ExpiryAlertItem,
    ForecastAccuracyItem,
    InventoryReportItem,
    DemandVolatilityFGItem,
    DemandVolatilityRMItem,
    ProductMarginItem,
    AOPVarianceItem,
    DashboardKPIs,
    DailySalesTrendItem,
    YOYComparisonItem,
    ParetoSKUs,
    SafetyStockItem,
    SafetyStockSaveRequest,
    SafetyStockSaveResponse,
    ExecutiveFinancialKPIs,
    RevenueKPIs,
    MonthlyRevenueTrendItem,
    CategoryPerformanceItem,
    ABCProductItem,
    DisposalTrendItem,
)
from app.schemas.forecast import ForecastResponse, ForecastGenerateRequest
from app.schemas.forecast_working import (
    ForecastWorkingResponse,
    ForecastWorkingBulkUpdate,
    ForecastWorkingGenerateRequest,
)
from app.services.forecast_service import ForecastService
from app.services.forecast_working_service import ForecastWorkingService
from app.services.bom_explosion_service import BOMExplosionService
from app.services.net_requirements_service import NetRequirementsService
from app.services.coverage_service import CoverageService
from app.services.order_recommendation_service import OrderRecommendationService
from app.services.expiry_risk_service import ExpiryRiskService
from app.services.volatility_service import VolatilityService
from app.services.aop_margin_service import AOPMarginService
from app.services.dashboard_service import DashboardService
from app.services.safety_stock_service import SafetyStockService

router = APIRouter()


# ---- P1: Forecast Generation ----

@router.post("/forecast/generate", response_model=List[ForecastResponse])
def generate_forecast(
    request: ForecastGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Generate forecasts for one or all active FGs."""
    svc = ForecastService(db)
    if request.fg_id:
        forecasts = svc.generate_forecast(request.fg_id, request.horizon_weeks)
    else:
        forecasts = svc.generate_all_forecasts(request.horizon_weeks)
    db.commit()
    return forecasts


# ---- P1b: Working Forecast (editable layer) ----

@router.get("/forecast/working", response_model=List[ForecastWorkingResponse])
def get_working_forecast(
    fg_id: Optional[int] = Query(None, description="Filter by finished good"),
    weeks: int = Query(12, ge=1, le=52, description="Horizon weeks"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Get editable working forecast rows."""
    svc = ForecastWorkingService(db)
    return svc.get_working_forecast(fg_id=fg_id, weeks=weeks)


@router.put("/forecast/working/bulk", response_model=List[ForecastWorkingResponse])
def bulk_update_working_forecast(
    payload: ForecastWorkingBulkUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Bulk update working forecast cells (from AG Grid edits)."""
    svc = ForecastWorkingService(db)
    results = svc.bulk_update(payload.items, edited_by=current_user.username)
    db.commit()
    return results


@router.post("/forecast/working/generate-overwrite", response_model=List[ForecastWorkingResponse])
def generate_overwrite_working_forecast(
    request: ForecastWorkingGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Generate statistical forecast and overwrite working table."""
    svc = ForecastWorkingService(db)
    results = svc.generate_and_overwrite(
        fg_id=request.fg_id,
        horizon_weeks=request.horizon_weeks,
        generated_by=current_user.username,
    )
    db.commit()
    return results


# ---- P2: BOM Explosion ----

@router.get("/bom-explosion", response_model=List[RMRequirementItem])
def get_bom_explosion(
    fg_id: Optional[int] = Query(None, description="Filter by finished good"),
    weeks: Optional[int] = Query(None, description="Forecast horizon weeks"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Explode forecasts through BOM to get RM requirements."""
    svc = BOMExplosionService(db)
    return svc.explode(fg_id=fg_id, weeks=weeks)


# ---- P3: Net Requirements ----

@router.get("/net-requirements", response_model=List[RMRequirementItem])
def get_net_requirements(
    rm_id: Optional[int] = Query(None, description="Filter by raw material"),
    weeks: Optional[int] = Query(None, description="Forecast horizon weeks"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Compute net RM requirements (total - available - in_transit)."""
    svc = NetRequirementsService(db)
    return svc.compute(rm_id=rm_id, weeks=weeks)


# ---- P4: Coverage & Status ----

@router.get("/coverage", response_model=List[CoverageStatusItem])
def get_coverage(
    rm_id: Optional[int] = Query(None, description="Single RM or all"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """FIFO coverage analysis — how many days stock will last."""
    svc = CoverageService(db)
    if rm_id:
        item = svc.compute_coverage(rm_id)
        return [item] if item else []
    return svc.compute_all()


# ---- P5: Order Recommendations ----

@router.get("/order-recommendations", response_model=List[OrderRecommendationItem])
def get_order_recommendations(
    rm_id: Optional[int] = Query(None, description="Filter by raw material"),
    weeks: Optional[int] = Query(None, description="Forecast horizon weeks"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Generate purchase order recommendations from net requirements."""
    svc = OrderRecommendationService(db)
    return svc.recommend(rm_id=rm_id, weeks=weeks)


# ---- P6: Expiry Risks ----

@router.get("/expiry-risks", response_model=List[ExpiryAlertItem])
def get_expiry_risks(
    horizon_days: Optional[int] = Query(None, description="Days ahead to scan"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Detect inventory batches at risk of expiring before consumption."""
    svc = ExpiryRiskService(db)
    return svc.detect_risks(horizon_days=horizon_days)


# ---- P7: Demand Volatility ----

@router.get("/volatility/fg", response_model=List[DemandVolatilityFGItem])
def get_fg_volatility(
    fg_id: Optional[int] = Query(None, description="Single FG or all"),
    lookback_weeks: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """FG-level demand volatility analysis (CV, trend)."""
    svc = VolatilityService(db)
    return svc.compute_fg_volatility(fg_id=fg_id, lookback_weeks=lookback_weeks)


@router.get("/volatility/rm", response_model=List[DemandVolatilityRMItem])
def get_rm_volatility(
    lookback_weeks: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """RM-level demand volatility (aggregated through BOM)."""
    svc = VolatilityService(db)
    return svc.compute_rm_volatility(lookback_weeks=lookback_weeks)


# ---- P8: Margins & AOP ----

@router.get("/margins", response_model=List[ProductMarginItem])
def get_margins(
    fg_id: Optional[int] = Query(None, description="Single FG or all"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Product margin analysis — COGS via BOM × supplier costs."""
    svc = AOPMarginService(db)
    return svc.compute_product_margin(fg_id=fg_id)


@router.get("/aop-variance", response_model=List[AOPVarianceItem])
def get_aop_variance(
    fg_id: Optional[int] = Query(None),
    fiscal_year: int = Query(2026, description="Fiscal year"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """AOP target vs forecast/actual variance tracking."""
    svc = AOPMarginService(db)
    return svc.compute_aop_variance(fg_id=fg_id, fiscal_year=fiscal_year)


# ---- P4b: Coverage Weekly Projection ----

@router.get("/coverage/weekly", response_model=List[CoverageWeeklyView])
def get_coverage_weekly(
    weeks: int = Query(3, ge=1, le=8, description="Number of weeks to project"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Rolling multi-week coverage projection with GIT data."""
    svc = CoverageService(db)
    return svc.compute_weekly(weeks=weeks)


# ---- Dashboard KPIs & Charts ----

@router.get("/dashboard-kpis", response_model=DashboardKPIs)
def get_dashboard_kpis(
    reference_date: Optional[date] = Query(None, description="Reference date (default today)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Dashboard KPI cards: YTD, MTD, MOM, YOY vs AOP."""
    svc = DashboardService(db)
    return svc.compute_dashboard_kpis(reference_date=reference_date)


@router.get("/daily-sales-trend", response_model=List[DailySalesTrendItem])
def get_daily_sales_trend(
    start_date: date = Query(..., description="Start date"),
    end_date: date = Query(..., description="End date"),
    fg_id: Optional[int] = Query(None, description="Filter by FG"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Daily sales trend with AOP target line for chart."""
    svc = DashboardService(db)
    return svc.compute_daily_sales_trend(start_date, end_date, fg_id=fg_id)


@router.get("/yoy-comparison", response_model=List[YOYComparisonItem])
def get_yoy_comparison(
    start_date: date = Query(..., description="Start date"),
    end_date: date = Query(..., description="End date"),
    fg_id: Optional[int] = Query(None, description="Filter by FG"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Year-over-year sales comparison."""
    svc = DashboardService(db)
    return svc.compute_yoy_comparison(start_date, end_date, fg_id=fg_id)


@router.get("/pareto-skus", response_model=ParetoSKUs)
def get_pareto_skus(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Top sellers, MTD, and promotion suggestions."""
    svc = DashboardService(db)
    return svc.compute_pareto_skus()


# ---- Safety Stock ----

@router.get("/safety-stock", response_model=List[SafetyStockItem])
def get_safety_stock(
    rm_id: Optional[int] = Query(None, description="Single RM or all"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Compute safety stock levels per RM using Z × sigma × sqrt(LT)."""
    svc = SafetyStockService(db)
    return svc.compute_safety_stock(rm_id=rm_id)


@router.put("/safety-stock/save", response_model=SafetyStockSaveResponse)
def save_safety_stock(
    payload: SafetyStockSaveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Save safety stock overrides back to planning_parameters."""
    svc = SafetyStockService(db)
    return svc.save_safety_stocks(payload.items)


# ---- Executive Dashboard ----

@router.get("/executive-financial-kpis", response_model=ExecutiveFinancialKPIs)
def get_executive_financial_kpis(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Inventory value, at-risk stock, and disposal waste KPIs."""
    svc = DashboardService(db)
    return svc.compute_executive_financial_kpis()


@router.get("/executive-revenue-kpis", response_model=RevenueKPIs)
def get_executive_revenue_kpis(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """MTD/YTD revenue vs AOP, MOM and YOY growth rates."""
    svc = DashboardService(db)
    return svc.compute_revenue_kpis()


@router.get("/monthly-revenue-trend", response_model=List[MonthlyRevenueTrendItem])
def get_monthly_revenue_trend(
    fiscal_year: int = Query(default=None, description="Fiscal year (defaults to current year)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """12-month revenue trend: actual vs AOP target vs prior year."""
    from datetime import date as _date
    year = fiscal_year or _date.today().year
    svc = DashboardService(db)
    return svc.compute_monthly_revenue_trend(year)


@router.get("/sales-by-category", response_model=List[CategoryPerformanceItem])
def get_sales_by_category(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """MTD/YTD revenue, units, and MOM change per product category."""
    svc = DashboardService(db)
    return svc.compute_sales_by_category()


@router.get("/abc-performance", response_model=List[ABCProductItem])
def get_abc_performance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """ABC product classification by YTD revenue with MTD/MOM metrics."""
    svc = DashboardService(db)
    return svc.compute_abc_performance()


@router.get("/disposal-trend", response_model=List[DisposalTrendItem])
def get_disposal_trend(
    months: int = Query(default=6, ge=1, le=24, description="Number of months to look back"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Monthly disposal waste value and quantity trend."""
    svc = DashboardService(db)
    return svc.compute_disposal_trend(months=months)
