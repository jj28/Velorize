'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Alert,
  AlertTitle,
  Skeleton,
} from '@mui/material';
import {
  TrendingUp,
  TrendingDown,
  CheckCircle,
} from '@mui/icons-material';
import {
  ComposedChart,
  Bar,
  Line,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { planningApi } from '@/lib/api/apiClient';
import { PageHeader } from '@/components/common/PageHeader';
import type {
  ExecutiveFinancialKPIs,
  RevenueKPIs,
  MonthlyRevenueTrendItem,
  CategoryPerformanceItem,
  ABCProductItem,
  DisposalTrendItem,
  CoverageStatusItem,
} from '@/types/planning';

// ── Formatters ──────────────────────────────────────────────────────

// Pydantic Decimal fields arrive as strings from FastAPI — coerce to number
const n = (v: any): number => Number(v) || 0;

const fmtRM = (value: any): string => {
  const v = n(value);
  if (v >= 1_000_000) return `RM ${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `RM ${(v / 1_000).toFixed(1)}K`;
  return `RM ${v.toFixed(2)}`;
};

const fmtPct = (value: any): string => {
  const v = n(value);
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
};

// ── Sub-components ──────────────────────────────────────────────────

function SectionHeader({ label, accent }: { label: string; accent?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
      {accent && (
        <Box sx={{ width: 3, height: 18, borderRadius: 2, bgcolor: accent, flexShrink: 0 }} />
      )}
      <Typography
        sx={{
          fontSize: '0.6875rem',
          fontWeight: 700,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: '#9CA3AF',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </Typography>
      <Box sx={{ flex: 1, height: '1px', bgcolor: '#CCFBF1' }} />
    </Box>
  );
}

interface ExecKpiCardProps {
  label: string;
  value: string;
  sub?: string;
  chipLabel?: string;
  chipColor?: 'default' | 'success' | 'warning' | 'error' | 'info';
  trendPct?: number;
  trendDir?: 'up' | 'down';
  loading?: boolean;
  colorAccent?: string;
}

function ExecKpiCard({
  label,
  value,
  sub,
  chipLabel,
  chipColor,
  trendPct,
  trendDir,
  loading,
  colorAccent,
}: ExecKpiCardProps) {
  if (loading) {
    return (
      <Card sx={{ height: '100%', border: '1px solid #CCFBF1', boxShadow: 'none' }}>
        <CardContent sx={{ p: 2.5 }}>
          <Skeleton width="60%" height={14} sx={{ mb: 1 }} />
          <Skeleton width="80%" height={36} sx={{ mb: 1 }} />
          <Skeleton width="40%" height={14} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      sx={{
        height: '100%',
        border: '1px solid #CCFBF1',
        borderTop: colorAccent ? `3px solid ${colorAccent}` : '1px solid #CCFBF1',
        boxShadow: 'none',
        transition: 'box-shadow 150ms ease',
        '&:hover': { boxShadow: '0 4px 16px rgba(13, 148, 136, 0.08)' },
      }}
    >
      <CardContent sx={{ p: 2.5 }}>
        <Typography
          sx={{
            fontSize: '0.6875rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: '#9CA3AF',
            mb: 0.75,
          }}
        >
          {label}
        </Typography>
        <Typography
          sx={{
            fontSize: '1.625rem',
            fontWeight: 700,
            color: '#1F2937',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.2,
            mb: chipLabel || trendPct !== undefined ? 1 : 0,
          }}
        >
          {value}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          {chipLabel && (
            <Chip
              label={chipLabel}
              color={chipColor || 'default'}
              size="small"
              sx={{ height: 20, fontSize: '0.65rem', fontWeight: 700 }}
            />
          )}
          {trendPct !== undefined && (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.25,
                color: trendDir === 'up' ? '#10B981' : '#EF4444',
              }}
            >
              {trendDir === 'up' ? (
                <TrendingUp sx={{ fontSize: 14 }} />
              ) : (
                <TrendingDown sx={{ fontSize: 14 }} />
              )}
              <Typography
                sx={{ fontSize: '0.75rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              >
                {Math.abs(n(trendPct)).toFixed(1)}%
              </Typography>
            </Box>
          )}
          {sub && (
            <Typography sx={{ fontSize: '0.7rem', color: '#6B7280' }}>{sub}</Typography>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}

// ── Page ────────────────────────────────────────────────────────────

const ABC_COLORS: Record<string, string> = { A: '#0D9488', B: '#3B82F6', C: '#9CA3AF' };
const ABC_BG: Record<string, string> = { A: '#F0FDFA', B: '#EFF6FF', C: '#F9FAFB' };

const TABLE_HEAD_SX = {
  fontSize: '0.65rem',
  fontWeight: 700,
  color: '#9CA3AF',
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  border: 0,
  pb: 0.5,
} as const;

export default function ExecutiveDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [finKpis, setFinKpis] = useState<ExecutiveFinancialKPIs | null>(null);
  const [revKpis, setRevKpis] = useState<RevenueKPIs | null>(null);
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyRevenueTrendItem[]>([]);
  const [categories, setCategories] = useState<CategoryPerformanceItem[]>([]);
  const [abcProducts, setAbcProducts] = useState<ABCProductItem[]>([]);
  const [disposalTrend, setDisposalTrend] = useState<DisposalTrendItem[]>([]);
  const [coverage, setCoverage] = useState<CoverageStatusItem[]>([]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fin, rev, trend, cats, abc, disposal, cov] = await Promise.all([
        planningApi.getExecutiveFinancialKpis(),
        planningApi.getExecutiveRevenueKpis(),
        planningApi.getMonthlyRevenueTrend(),
        planningApi.getSalesByCategory(),
        planningApi.getAbcPerformance(),
        planningApi.getDisposalTrend({ months: 6 }),
        planningApi.getCoverage(),
      ]);
      setFinKpis(fin);
      setRevKpis(rev);
      setMonthlyTrend(trend);
      setCategories(cats);
      setAbcProducts(abc);
      setDisposalTrend(disposal);
      setCoverage(cov);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load executive dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Coverage summary
  const criticalCount = coverage.filter((c) => c.status === 'CRITICAL').length;
  const lowCount = coverage.filter((c) => c.status === 'LOW').length;
  const okCount = coverage.filter((c) => c.status === 'OK').length;
  const criticalItems = coverage.filter((c) => c.status === 'CRITICAL').slice(0, 3);

  // Auto-generated action alerts
  const alerts: { severity: 'error' | 'warning' | 'info'; title: string; body: string }[] = [];
  if (revKpis && n(revKpis.mtd_attainment_pct) < 80) {
    const gap = n(revKpis.mtd_target_revenue) - n(revKpis.mtd_revenue);
    alerts.push({
      severity: 'warning',
      title: 'Revenue Below Target',
      body: `MTD revenue is ${n(revKpis.mtd_attainment_pct).toFixed(1)}% of plan — ${fmtRM(gap)} gap to close this month.`,
    });
  }
  if (finKpis && n(finKpis.at_risk_value) > 0) {
    alerts.push({
      severity: 'error',
      title: 'Expiry Risk — Stock at Risk of Disposal',
      body: `${fmtRM(finKpis.at_risk_value)} of inventory expires within 30 days. Review Expiry Risks page.`,
    });
  }
  if (criticalCount > 0) {
    alerts.push({
      severity: 'error',
      title: 'Supply Coverage Critical',
      body: `${criticalCount} ingredient${criticalCount > 1 ? 's are' : ' is'} at CRITICAL coverage. Raise purchase orders urgently.`,
    });
  }
  if (finKpis && n(finKpis.mtd_disposal_value) > 0) {
    alerts.push({
      severity: 'warning',
      title: 'Disposal Waste This Month',
      body: `${fmtRM(finKpis.mtd_disposal_value)} written off as disposal this month (YTD: ${fmtRM(finKpis.ytd_disposal_value)}).`,
    });
  }
  if (lowCount > 0) {
    alerts.push({
      severity: 'info',
      title: 'Low Coverage Ingredients',
      body: `${lowCount} ingredient${lowCount > 1 ? 's' : ''} at LOW coverage — plan replenishment within the next lead time cycle.`,
    });
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, bgcolor: '#F0FDFA', minHeight: '100vh' }}>
      <PageHeader
        title="Executive Dashboard"
        subtitle="Financial & operational overview — leadership view"
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Executive Dashboard' }]}
        onRefresh={fetchAll}
        loading={loading}
      />

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* ── SECTION 1: INVENTORY FINANCIAL HEALTH ─────────────────── */}
      <Box sx={{ mb: 4 }}>
        <SectionHeader label="Inventory Financial Health" accent="#0D9488" />
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="Total Inventory Value"
              value={finKpis ? fmtRM(finKpis.inventory_value) : '—'}
              sub="All unrestricted stock"
              colorAccent="#0D9488"
              loading={loading}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="At-Risk Value"
              value={finKpis ? fmtRM(finKpis.at_risk_value) : '—'}
              sub="Expiring within 30 days"
              colorAccent={finKpis && n(finKpis.at_risk_value) > 0 ? '#F59E0B' : '#10B981'}
              chipLabel={finKpis ? (n(finKpis.at_risk_value) > 0 ? 'REVIEW NEEDED' : 'ALL SAFE') : undefined}
              chipColor={finKpis && n(finKpis.at_risk_value) > 0 ? 'warning' : 'success'}
              loading={loading}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="MTD Disposal Cost"
              value={finKpis ? fmtRM(finKpis.mtd_disposal_value) : '—'}
              sub="Written off this month"
              colorAccent={finKpis && n(finKpis.mtd_disposal_value) > 0 ? '#EF4444' : '#10B981'}
              loading={loading}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="YTD Disposal Cost"
              value={finKpis ? fmtRM(finKpis.ytd_disposal_value) : '—'}
              sub="Written off this year"
              colorAccent={finKpis && n(finKpis.ytd_disposal_value) > 0 ? '#EF4444' : '#10B981'}
              loading={loading}
            />
          </Grid>
        </Grid>
      </Box>

      {/* ── SECTION 2: REVENUE PERFORMANCE ───────────────────────── */}
      <Box sx={{ mb: 4 }}>
        <SectionHeader label="Revenue Performance vs Plan" accent="#0D9488" />
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="MTD Revenue"
              value={revKpis ? fmtRM(revKpis.mtd_revenue) : '—'}
              sub={revKpis ? `Target: ${fmtRM(revKpis.mtd_target_revenue)}` : undefined}
              chipLabel={revKpis ? `${n(revKpis.mtd_attainment_pct).toFixed(1)}% of plan` : undefined}
              chipColor={
                revKpis
                  ? n(revKpis.mtd_attainment_pct) >= 100
                    ? 'success'
                    : n(revKpis.mtd_attainment_pct) >= 80
                    ? 'warning'
                    : 'error'
                  : 'default'
              }
              colorAccent="#0D9488"
              loading={loading}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="YTD Revenue"
              value={revKpis ? fmtRM(revKpis.ytd_revenue) : '—'}
              sub={revKpis ? `Target: ${fmtRM(revKpis.ytd_target_revenue)}` : undefined}
              chipLabel={revKpis ? `${n(revKpis.ytd_attainment_pct).toFixed(1)}% of plan` : undefined}
              chipColor={
                revKpis
                  ? n(revKpis.ytd_attainment_pct) >= 100
                    ? 'success'
                    : n(revKpis.ytd_attainment_pct) >= 80
                    ? 'warning'
                    : 'error'
                  : 'default'
              }
              colorAccent="#0D9488"
              loading={loading}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="Month-on-Month"
              value={revKpis ? fmtPct(revKpis.mom_change_pct) : '—'}
              sub="vs prior month revenue"
              trendPct={revKpis?.mom_change_pct}
              trendDir={revKpis?.mom_direction}
              colorAccent={
                revKpis ? (revKpis.mom_direction === 'up' ? '#10B981' : '#EF4444') : '#9CA3AF'
              }
              loading={loading}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <ExecKpiCard
              label="Year-on-Year"
              value={revKpis ? fmtPct(revKpis.yoy_change_pct) : '—'}
              sub="YTD vs same period last year"
              trendPct={revKpis?.yoy_change_pct}
              trendDir={revKpis?.yoy_direction}
              colorAccent={
                revKpis ? (revKpis.yoy_direction === 'up' ? '#10B981' : '#EF4444') : '#9CA3AF'
              }
              loading={loading}
            />
          </Grid>
        </Grid>
      </Box>

      {/* ── SECTION 3: MONTHLY REVENUE CHART ─────────────────────── */}
      <Box sx={{ mb: 4 }}>
        <SectionHeader label="Monthly Revenue — Full Year" accent="#0D9488" />
        <Card sx={{ border: '1px solid #CCFBF1', boxShadow: 'none' }}>
          <CardContent sx={{ p: 3 }}>
            {loading ? (
              <Skeleton variant="rectangular" height={280} sx={{ borderRadius: 1 }} />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart
                  data={monthlyTrend}
                  margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#CCFBF1" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    tickFormatter={(v) => v.split(' ')[0]}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    tickFormatter={(v) => `RM ${(v / 1000).toFixed(0)}K`}
                    width={72}
                  />
                  <RechartsTooltip
                    formatter={(val: number, name: string) => [fmtRM(val), name]}
                    contentStyle={{
                      fontSize: 12,
                      borderRadius: 8,
                      border: '1px solid #CCFBF1',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                    }}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="actual_revenue"
                    name="Actual Revenue"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={28}
                  >
                    {monthlyTrend.map((entry, i) => (
                      <Cell key={i} fill={entry.is_future ? '#CCFBF1' : '#0D9488'} />
                    ))}
                  </Bar>
                  <Bar
                    dataKey="aop_target_revenue"
                    name="AOP Target"
                    fill="#5EEAD4"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={28}
                    opacity={0.5}
                  />
                  <Line
                    type="monotone"
                    dataKey="prior_year_revenue"
                    name="Prior Year"
                    stroke="#9CA3AF"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </Box>

      {/* ── SECTION 4: PRODUCT PERFORMANCE ───────────────────────── */}
      <Box sx={{ mb: 4 }}>
        <SectionHeader label="Product Performance" accent="#0D9488" />
        <Grid container spacing={2}>
          {/* Category Table */}
          <Grid item xs={12} md={6}>
            <Card sx={{ border: '1px solid #CCFBF1', boxShadow: 'none', height: '100%' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151', mb: 1.5 }}>
                  Sales by Category
                </Typography>
                {loading ? (
                  <Box>{[1, 2, 3, 4].map((i) => <Skeleton key={i} height={36} sx={{ mb: 0.5 }} />)}</Box>
                ) : categories.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No category data available.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={TABLE_HEAD_SX}>Category</TableCell>
                        <TableCell align="right" sx={TABLE_HEAD_SX}>MTD Rev</TableCell>
                        <TableCell align="right" sx={TABLE_HEAD_SX}>YTD Rev</TableCell>
                        <TableCell align="right" sx={TABLE_HEAD_SX}>vs AOP</TableCell>
                        <TableCell align="right" sx={TABLE_HEAD_SX}>MOM</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {categories.map((cat) => (
                        <TableRow key={cat.category} sx={{ '&:last-child td': { border: 0 } }}>
                          <TableCell sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#1F2937', py: 1 }}>
                            {cat.category}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontSize: '0.8rem', color: '#374151', fontVariantNumeric: 'tabular-nums', py: 1 }}
                          >
                            {fmtRM(cat.mtd_revenue)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontSize: '0.8rem', color: '#374151', fontVariantNumeric: 'tabular-nums', py: 1 }}
                          >
                            {fmtRM(cat.ytd_revenue)}
                          </TableCell>
                          <TableCell align="right" sx={{ py: 1 }}>
                            <Chip
                              label={`${n(cat.mtd_aop_attainment_pct).toFixed(0)}%`}
                              size="small"
                              color={
                                n(cat.mtd_aop_attainment_pct) >= 100
                                  ? 'success'
                                  : n(cat.mtd_aop_attainment_pct) >= 80
                                  ? 'warning'
                                  : 'error'
                              }
                              sx={{ height: 18, fontSize: '0.65rem', fontWeight: 700 }}
                            />
                          </TableCell>
                          <TableCell align="right" sx={{ py: 1 }}>
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: 0.25,
                                color: n(cat.mom_change_pct) >= 0 ? '#10B981' : '#EF4444',
                              }}
                            >
                              {n(cat.mom_change_pct) >= 0 ? (
                                <TrendingUp sx={{ fontSize: 12 }} />
                              ) : (
                                <TrendingDown sx={{ fontSize: 12 }} />
                              )}
                              <Typography
                                sx={{
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {Math.abs(n(cat.mom_change_pct)).toFixed(1)}%
                              </Typography>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* ABC Products Table */}
          <Grid item xs={12} md={6}>
            <Card sx={{ border: '1px solid #CCFBF1', boxShadow: 'none', height: '100%' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151', mb: 1.5 }}>
                  A-Class Products — Top Revenue Drivers
                </Typography>
                {loading ? (
                  <Box>{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} height={36} sx={{ mb: 0.5 }} />)}</Box>
                ) : abcProducts.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No sales data available.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ ...TABLE_HEAD_SX, width: 28 }}>#</TableCell>
                        <TableCell sx={TABLE_HEAD_SX}>Product</TableCell>
                        <TableCell align="center" sx={{ ...TABLE_HEAD_SX, width: 48 }}>Class</TableCell>
                        <TableCell align="right" sx={TABLE_HEAD_SX}>MTD Rev</TableCell>
                        <TableCell align="right" sx={{ ...TABLE_HEAD_SX, width: 56 }}>Margin</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {abcProducts.slice(0, 8).map((prod, idx) => (
                        <TableRow
                          key={prod.fg_id}
                          sx={{
                            bgcolor: prod.abc_class === 'A' ? '#F0FDFA' : 'transparent',
                            '&:last-child td': { border: 0 },
                          }}
                        >
                          <TableCell sx={{ fontSize: '0.75rem', color: '#9CA3AF', fontWeight: 600, py: 0.75 }}>
                            {idx + 1}
                          </TableCell>
                          <TableCell sx={{ py: 0.75, maxWidth: 150, overflow: 'hidden' }}>
                            <Typography
                              sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#1F2937' }}
                              noWrap
                            >
                              {prod.fg_name}
                            </Typography>
                            <Typography sx={{ fontSize: '0.65rem', color: '#9CA3AF' }}>
                              {prod.fg_sku}
                            </Typography>
                          </TableCell>
                          <TableCell align="center" sx={{ py: 0.75 }}>
                            <Chip
                              label={prod.abc_class}
                              size="small"
                              sx={{
                                height: 18,
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                bgcolor: ABC_BG[prod.abc_class] || '#F9FAFB',
                                color: ABC_COLORS[prod.abc_class] || '#9CA3AF',
                                border: `1px solid ${ABC_COLORS[prod.abc_class] || '#E5E7EB'}`,
                              }}
                            />
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{
                              fontSize: '0.8rem',
                              color: '#374151',
                              fontVariantNumeric: 'tabular-nums',
                              py: 0.75,
                            }}
                          >
                            {fmtRM(prod.mtd_revenue)}
                          </TableCell>
                          <TableCell align="right" sx={{ py: 0.75 }}>
                            <Typography
                              sx={{
                                fontSize: '0.8rem',
                                fontVariantNumeric: 'tabular-nums',
                                color:
                                  n(prod.margin_pct) >= 30
                                    ? '#10B981'
                                    : n(prod.margin_pct) >= 15
                                    ? '#F59E0B'
                                    : '#EF4444',
                                fontWeight: 600,
                              }}
                            >
                              {n(prod.margin_pct).toFixed(1)}%
                            </Typography>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>

      {/* ── SECTION 5: RISK & WASTE ───────────────────────────────── */}
      <Box sx={{ mb: 4 }}>
        <SectionHeader label="Risk & Waste" accent="#EF4444" />
        <Grid container spacing={2}>
          {/* Disposal Trend Chart */}
          <Grid item xs={12} md={6}>
            <Card sx={{ border: '1px solid #CCFBF1', boxShadow: 'none', height: '100%' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151', mb: 1.5 }}>
                  Monthly Disposal Waste Cost — Last 6 Months
                </Typography>
                {loading ? (
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: 1 }} />
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart
                      data={disposalTrend}
                      margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#CCFBF1"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 10, fill: '#6B7280' }}
                        tickFormatter={(v) => v.split(' ')[0]}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#6B7280' }}
                        tickFormatter={(v) => `RM ${(v / 1000).toFixed(0)}K`}
                        width={60}
                      />
                      <RechartsTooltip
                        formatter={(val: number) => [fmtRM(val), 'Disposal Value']}
                        contentStyle={{
                          fontSize: 12,
                          borderRadius: 8,
                          border: '1px solid #CCFBF1',
                        }}
                      />
                      <Bar
                        dataKey="disposal_value"
                        name="Disposal Value"
                        fill="#EF4444"
                        radius={[3, 3, 0, 0]}
                        opacity={0.8}
                        maxBarSize={32}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* Supply Coverage Health */}
          <Grid item xs={12} md={6}>
            <Card sx={{ border: '1px solid #CCFBF1', boxShadow: 'none', height: '100%' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151', mb: 2 }}>
                  Supply Coverage Health
                </Typography>
                {loading ? (
                  <>
                    <Skeleton height={40} sx={{ mb: 1.5 }} />
                    <Skeleton height={120} />
                  </>
                ) : (
                  <>
                    <Box sx={{ display: 'flex', gap: 1.5, mb: 2.5, flexWrap: 'wrap' }}>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.75,
                          px: 1.5,
                          py: 0.75,
                          bgcolor: '#FEF2F2',
                          borderRadius: 2,
                          border: '1px solid #FCA5A5',
                        }}
                      >
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#EF4444' }} />
                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#EF4444' }}>
                          {criticalCount} CRITICAL
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.75,
                          px: 1.5,
                          py: 0.75,
                          bgcolor: '#FFFBEB',
                          borderRadius: 2,
                          border: '1px solid #FCD34D',
                        }}
                      >
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#F59E0B' }} />
                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#B45309' }}>
                          {lowCount} LOW
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.75,
                          px: 1.5,
                          py: 0.75,
                          bgcolor: '#F0FDF4',
                          borderRadius: 2,
                          border: '1px solid #86EFAC',
                        }}
                      >
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#10B981' }} />
                        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#065F46' }}>
                          {okCount} OK
                        </Typography>
                      </Box>
                    </Box>

                    {criticalItems.length > 0 ? (
                      <>
                        <Typography
                          sx={{
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            color: '#9CA3AF',
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            mb: 1,
                          }}
                        >
                          Critical Ingredients
                        </Typography>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell sx={TABLE_HEAD_SX}>Ingredient</TableCell>
                              <TableCell align="right" sx={TABLE_HEAD_SX}>SOH</TableCell>
                              <TableCell align="right" sx={TABLE_HEAD_SX}>Coverage</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {criticalItems.map((item) => (
                              <TableRow key={item.rm_id} sx={{ '&:last-child td': { border: 0 } }}>
                                <TableCell
                                  sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#1F2937', py: 0.75 }}
                                >
                                  {item.rm_name}
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontSize: '0.75rem',
                                    fontVariantNumeric: 'tabular-nums',
                                    color: '#374151',
                                    py: 0.75,
                                  }}
                                >
                                  {Number(item.available_stock).toFixed(1)}
                                </TableCell>
                                <TableCell align="right" sx={{ py: 0.75 }}>
                                  <Chip
                                    label={`${item.coverage_after_git_days}d`}
                                    size="small"
                                    color="error"
                                    sx={{ height: 18, fontSize: '0.65rem', fontWeight: 700 }}
                                  />
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </>
                    ) : (
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                          p: 2,
                          bgcolor: '#F0FDF4',
                          borderRadius: 2,
                        }}
                      >
                        <CheckCircle sx={{ color: '#10B981', fontSize: 18 }} />
                        <Typography sx={{ fontSize: '0.8rem', color: '#065F46', fontWeight: 600 }}>
                          All ingredients have adequate coverage.
                        </Typography>
                      </Box>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>

      {/* ── SECTION 6: ACTION ITEMS ───────────────────────────────── */}
      <Box sx={{ mb: 4 }}>
        <SectionHeader
          label="Action Items"
          accent={alerts.length > 0 ? '#EF4444' : '#10B981'}
        />
        {!loading && alerts.length === 0 && (
          <Alert severity="success" sx={{ border: '1px solid #86EFAC' }}>
            <AlertTitle sx={{ fontWeight: 700 }}>All Clear</AlertTitle>
            No critical action items at this time. Revenue is on track, inventory is healthy, and supply coverage is adequate.
          </Alert>
        )}
        {!loading && alerts.length > 0 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {alerts.map((alert, i) => (
              <Alert
                key={i}
                severity={alert.severity}
                sx={{
                  border: '1px solid',
                  borderColor:
                    alert.severity === 'error'
                      ? '#FCA5A5'
                      : alert.severity === 'warning'
                      ? '#FCD34D'
                      : '#93C5FD',
                  '& .MuiAlert-message': { fontSize: '0.875rem' },
                }}
              >
                <AlertTitle sx={{ fontWeight: 700, fontSize: '0.875rem' }}>{alert.title}</AlertTitle>
                {alert.body}
              </Alert>
            ))}
          </Box>
        )}
        {loading && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Skeleton variant="rectangular" height={64} sx={{ borderRadius: 1 }} />
            <Skeleton variant="rectangular" height={64} sx={{ borderRadius: 1 }} />
          </Box>
        )}
      </Box>
    </Box>
  );
}
