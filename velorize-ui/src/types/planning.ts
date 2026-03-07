// V3.1 Planning Types — matches backend schemas exactly

// ──────────────────────────────────────────────
// Master Data
// ──────────────────────────────────────────────

export interface FinishedGood {
  id: number;
  fg_name: string;
  fg_sku: string;
  category: string;
  size: string;
  selling_price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RawMaterial {
  id: number;
  rm_name: string;
  rm_sku: string;
  category: string;
  sub_category: string | null;
  unit_of_measure: string;
  is_perishable: boolean;
  default_shelf_life_months: number | null;
  storage_type: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Supplier {
  id: number;
  supplier_code: string;
  supplier_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  payment_terms: string | null;
  delivery_days: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RMSupplier {
  id: number;
  rm_id: number;
  supplier_id: number;
  unit_cost: number;
  lead_time_days: number;
  min_order_qty: number;
  order_increment: number | null;
  is_preferred: boolean;
  effective_from: string;
  effective_to: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BOMLine {
  id: number;
  fg_id: number;
  rm_id: number;
  quantity_per_unit: number;
  yield_factor: number;
  is_optional: boolean;
  effective_from: string;
  effective_to: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

// ──────────────────────────────────────────────
// Transactional Data
// ──────────────────────────────────────────────

export interface SalesHistoryRecord {
  id: number;
  fg_id: number;
  sale_date: string;
  week_start_date: string;
  quantity_sold: number;
  event_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryBatch {
  id: number;
  batch_code: string;
  rm_id: number;
  supplier_id: number | null;
  po_line_id: number | null;
  quantity_received: number;
  quantity_remaining: number;
  received_date: string;
  expiry_date: string | null;
  batch_cost: number | null;
  stock_category: string;
  storage_location: string;
  disposed_qty: number;
  disposed_date: string | null;
  disposal_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  supplier_id: number;
  order_date: string;
  expected_delivery: string;
  actual_delivery: string | null;
  status: 'draft' | 'submitted' | 'confirmed' | 'delivered' | 'cancelled';
  total_cost: number | null;
  notes: string | null;
  line_items: POLineItem[];
  created_at: string;
  updated_at: string;
}

export interface POLineItem {
  id: number;
  po_id: number;
  rm_id: number;
  ordered_qty: number;
  unit_cost: number;
  received_qty: number | null;
  line_status: string;
  shortage_qty: number | null;
  shortage_reason: string | null;
  shortage_notes: string | null;
  created_at: string;
  updated_at: string;
}

// ──────────────────────────────────────────────
// Planning Configuration
// ──────────────────────────────────────────────

export interface ForecastRecord {
  id: number;
  fg_id: number;
  week_start_date: string;
  forecasted_qty: number;
  confidence_level: 'High' | 'Medium' | 'Low';
  forecast_method: string;
  is_manual_override: boolean;
  created_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ForecastGenerateRequest {
  fg_id?: number | null;
  horizon_weeks?: number;
}

export interface DemandEvent {
  id: number;
  event_name: string;
  event_type: string;
  start_date: string;
  end_date: string;
  adjustment_factor: number;
  affected_fg_id: number | null;
  demand_profile_id: number | null;
  is_recurring: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface DemandProfile {
  id: number;
  profile_code: string;
  profile_name: string;
  mon_pct: number;
  tue_pct: number;
  wed_pct: number;
  thu_pct: number;
  fri_pct: number;
  sat_pct: number;
  sun_pct: number;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlanningParameter {
  id: number;
  param_key: string;
  param_value: string;
  scope_type: string;
  scope_id: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface AOPTarget {
  id: number;
  fg_id: number | null;
  category: string | null;
  period_type: string;
  period_start: string;
  period_end: string;
  target_qty: number;
  target_revenue: number;
  target_cogs: number | null;
  target_margin_pct: number | null;
  fiscal_year: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

// ──────────────────────────────────────────────
// Computed Views (P1–P8 service outputs)
// ──────────────────────────────────────────────

// P2: BOM Explosion
export interface RMRequirementItem {
  rm_id: number;
  rm_name: string;
  rm_sku: string;
  unit_of_measure: string;
  week_start_date: string;
  gross_requirement: number;
  safety_buffer: number;
  total_requirement: number;
  available_stock: number;
  in_transit_qty: number;
  net_requirement: number;
}

// P4: Coverage status
export interface CoverageStatusItem {
  rm_id: number;
  rm_name: string;
  rm_sku: string;
  category: string;
  available_stock: number;
  weekly_requirement: number;
  daily_usage_today: number;
  coverage_days: number;
  git_qty: number;
  coverage_after_git_days: number;
  lead_time_days: number;
  status: 'CRITICAL' | 'LOW' | 'OK';
  earliest_expiry: string | null;
}

// P4: Coverage weekly projection
export interface CoverageWeekItem {
  week_label: string;
  week_start_date: string;
  available_stock: number;
  weekly_requirement: number;
  coverage_days: number;
  git_qty: number;
  coverage_after_git_days: number;
  status: string;
}

export interface CoverageWeeklyView {
  rm_id: number;
  rm_name: string;
  rm_sku: string;
  category: string;
  lead_time_days: number;
  earliest_expiry: string | null;
  weeks: CoverageWeekItem[];
}

// P5: Order recommendations
export interface OrderRecommendationItem {
  supplier_id: number;
  supplier_name: string;
  rm_id: number;
  rm_name: string;
  net_requirement: number;
  raw_order_qty: number;
  final_order_qty: number;
  unit_cost: number;
  line_total: number;
  order_by_date: string;
  urgency: 'URGENT' | 'PLAN' | 'FUTURE';
}

// P6: Expiry alerts
export interface ExpiryAlertItem {
  batch_id: number;
  batch_code: string;
  rm_id: number;
  rm_name: string;
  quantity_remaining: number;
  expiry_date: string;
  days_until_expiry: number;
  projected_usage: number;
  will_consume_before_expiry: boolean;
  waste_risk_qty: number;
  disposed_qty: number;
  disposed_date: string | null;
  disposal_reason: string | null;
  recommended_action: string;
}

// P7: Demand volatility
export interface DemandVolatilityFGItem {
  fg_id: number;
  fg_name: string;
  lookback_weeks: number;
  avg_weekly_sales: number;
  stddev_weekly_sales: number;
  cv: number;
  volatility_flag: 'HIGH' | 'NORMAL';
  trend_direction: 'Increasing' | 'Stable' | 'Decreasing';
}

export interface DemandVolatilityRMItem {
  rm_id: number;
  rm_name: string;
  contributing_fgs: string[];
  avg_weekly_usage: number;
  stddev_weekly_usage: number;
  cv: number;
  volatility_flag: 'HIGH' | 'NORMAL';
  current_buffer_pct: number;
  recommended_buffer_pct: number;
}

// P8: Product margin
export interface ProductMarginItem {
  fg_id: number;
  fg_sku: string;
  fg_name: string;
  category: string;
  selling_price: number;
  unit_cogs: number;
  unit_margin: number;
  margin_pct: number;
  top_cost_driver: string;
  cost_change_flag: boolean;
}

// Forecast Working (editable layer)
export interface ForecastWorkingRecord {
  id: number;
  fg_id: number;
  week_start_date: string;
  forecasted_qty: number;
  statistical_qty: number;
  source: 'statistical' | 'manual_edit' | 'import';
  last_edited_by: string | null;
  last_edited_at: string | null;
  notes: string | null;
  is_edited: boolean;
  created_at: string;
  updated_at: string;
}

export interface ForecastWorkingBulkUpdateItem {
  fg_id: number;
  week_start_date: string;
  forecasted_qty: number;
  notes?: string | null;
}

export interface ForecastWorkingGenerateRequest {
  fg_id?: number | null;
  horizon_weeks?: number;
}

// Dashboard KPIs
export interface DashboardKPIItem {
  label: string;
  value: number;
  target?: number;
  attainment_pct?: number;
  change_pct?: number;
  direction?: string;
}

export interface DashboardKPIs {
  ytd_vs_aop: DashboardKPIItem;
  mtd_vs_aop: DashboardKPIItem;
  mom_change: DashboardKPIItem;
  yoy_change: DashboardKPIItem;
}

export interface DailySalesTrendItem {
  date: string;
  total_sold: number;
  aop_daily_target: number;
}

export interface YOYComparisonItem {
  date: string;
  current_year_sales: number;
  prior_year_sales: number;
}

export interface ParetoSKUItem {
  fg_id: number;
  fg_name: string;
  fg_sku: string;
  total_qty: number;
  rank: number;
}

export interface PromotionSuggestion {
  fg_id: number;
  fg_name: string;
  fg_sku: string;
  margin_pct: number;
  expiring_rm: string;
  days_to_expiry: number;
}

export interface ParetoSKUs {
  top_sellers_historical: ParetoSKUItem[];
  top_sellers_mtd: ParetoSKUItem[];
  promotion_suggestions: PromotionSuggestion[];
}

// Safety Stock
export interface SafetyStockItem {
  rm_id: number;
  rm_name: string;
  rm_sku: string;
  category: string;
  unit_of_measure: string;
  is_perishable: boolean;
  shelf_life_months: number | null;
  avg_weekly_usage: number;
  stddev_weekly_usage: number;
  cv: number;
  lead_time_days: number;
  service_level_z: number;
  service_level_pct: string;
  calculated_safety_stock: number;
  perishable_cap: number | null;
  is_capped: boolean;
  final_safety_stock: number;
  equivalent_buffer_pct: number;
  current_soh: number;
  gap: number;
  status: string;
}

export interface SafetyStockSaveRequest {
  items: { rm_id: number; safety_stock_qty: number; notes?: string | null }[];
}

export interface SafetyStockSaveResponse {
  updated_count: number;
}

// ── Executive Dashboard ──────────────────────────────────────────

export interface ExecutiveFinancialKPIs {
  inventory_value: number;
  at_risk_value: number;
  mtd_disposal_value: number;
  ytd_disposal_value: number;
}

export interface RevenueKPIs {
  mtd_revenue: number;
  mtd_target_revenue: number;
  mtd_attainment_pct: number;
  ytd_revenue: number;
  ytd_target_revenue: number;
  ytd_attainment_pct: number;
  mom_change_pct: number;
  yoy_change_pct: number;
  mom_direction: 'up' | 'down';
  yoy_direction: 'up' | 'down';
}

export interface MonthlyRevenueTrendItem {
  month: string;
  month_start: string;
  actual_revenue: number;
  aop_target_revenue: number;
  prior_year_revenue: number;
  is_future: boolean;
}

export interface CategoryPerformanceItem {
  category: string;
  mtd_revenue: number;
  ytd_revenue: number;
  mtd_units: number;
  mtd_aop_attainment_pct: number;
  mom_change_pct: number;
}

export interface ABCProductItem {
  fg_id: number;
  fg_name: string;
  fg_sku: string;
  abc_class: 'A' | 'B' | 'C';
  cumulative_revenue_pct: number;
  mtd_revenue: number;
  ytd_revenue: number;
  margin_pct: number;
  mom_change_pct: number;
}

export interface DisposalTrendItem {
  month: string;
  month_start: string;
  disposal_value: number;
  disposal_qty: number;
  batch_count: number;
}

// Storage Locations
export interface StorageLocation {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// Inventory Transactions (consumption log)
export interface InventoryTransaction {
  id: number;
  transaction_type: string;
  fg_id: number | null;
  rm_id: number;
  batch_id: number;
  quantity_consumed: number;
  sales_history_id: number | null;
  approved_by: number | null;
  notes: string | null;
  created_at: string;
}

// Consumption Approvals
export interface ConsumptionApproval {
  id: number;
  sales_history_id: number | null;
  fg_id: number;
  quantity_sold: number;
  status: 'pending' | 'approved' | 'rejected';
  shortages_json: Array<{
    rm_id: number;
    rm_name: string;
    required_qty: number;
    available_qty: number;
  }> | null;
  requested_by: number;
  approved_by: number | null;
  approved_at: string | null;
  notes: string | null;
  created_at: string;
}

// P8: AOP variance
export interface AOPVarianceItem {
  fg_id: number | null;
  fg_name: string | null;
  category: string | null;
  period_start: string;
  period_end: string;
  target_qty: number;
  forecast_qty: number;
  actual_qty: number | null;
  qty_variance: number;
  qty_variance_pct: number;
  target_revenue: number;
  forecast_revenue: number;
  actual_revenue: number | null;
  revenue_variance_pct: number;
  target_margin_pct: number | null;
  status: 'On Track' | 'At Risk' | 'Behind';
  ytd_actual_qty: number | null;
  ytd_target_qty: number | null;
  ytd_attainment_pct: number | null;
}
