'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box,
  Alert,
  Grid,
  Card,
  CardContent,
  CardActionArea,
  Typography,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  List,
  ListItem,
  ListItemText,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Skeleton,
  LinearProgress,
  Fade,
} from '@mui/material';
import {
  Shield,
  ShoppingCart,
  Warning,
  BarChart,
  TrendingUp,
  TrendingDown,
  AutoGraph,
  Inventory,
  Category,
} from '@mui/icons-material';
import {
  ComposedChart,
  Bar,
  Line,
  LineChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton } from '@/components/common';
import { planningApi, finishedGoodsApi, rawMaterialsApi } from '../../lib/api/apiClient';
import type {
  DashboardKPIs,
  DailySalesTrendItem,
  YOYComparisonItem,
  ParetoSKUs,
  FinishedGood,
} from '@/types/planning';

const PALETTE = {
  lightGrey: '#F0FDFA',
  teal: '#2DD4BF',
  blue: '#0D9488',
  darkNavy: '#1F2937',
};

function formatDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

function defaultDateRange(): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 30);
  return { start: formatDate(start), end: formatDate(end) };
}

interface QuickStats {
  criticalCoverage: number;
  totalCoverage: number;
  urgentPOs: number;
  expiringBatches: number;
  avgMargin: string;
  activeFGs: number;
  activeRMs: number;
}

export default function DashboardPage() {
  const { user, isAuthenticated } = useAuthStore();
  const router = useRouter();

  // Quick stats (existing)
  const [quickStats, setQuickStats] = useState<QuickStats | null>(null);
  const [quickLoading, setQuickLoading] = useState(true);

  // Dashboard KPIs
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [kpiLoading, setKpiLoading] = useState(true);

  // Charts
  const [trendData, setTrendData] = useState<DailySalesTrendItem[]>([]);
  const [trendLoading, setTrendLoading] = useState(true);
  const [yoyData, setYoyData] = useState<YOYComparisonItem[]>([]);
  const [yoyLoading, setYoyLoading] = useState(true);

  // Pareto
  const [pareto, setPareto] = useState<ParetoSKUs | null>(null);
  const [paretoLoading, setParetoLoading] = useState(true);

  // Filters
  const [fgList, setFgList] = useState<FinishedGood[]>([]);
  const defaults = useMemo(() => defaultDateRange(), []);
  const [trendStart, setTrendStart] = useState(defaults.start);
  const [trendEnd, setTrendEnd] = useState(defaults.end);
  const [trendFg, setTrendFg] = useState<number | ''>('');
  const [yoyStart, setYoyStart] = useState(defaults.start);
  const [yoyEnd, setYoyEnd] = useState(defaults.end);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  // Load FG list for filters
  useEffect(() => {
    if (isAuthenticated) {
      finishedGoodsApi.list().then(setFgList).catch(() => { });
    }
  }, [isAuthenticated]);

  // Load quick stats
  const loadQuickStats = useCallback(async () => {
    try {
      setQuickLoading(true);
      const [coverage, orders, expiry, margins, fgs, rms] = await Promise.all([
        planningApi.getCoverage().catch(() => []),
        planningApi.getOrderRecommendations().catch(() => []),
        planningApi.getExpiryRisks({ horizon_days: 7 }).catch(() => []),
        planningApi.getMargins().catch(() => []),
        finishedGoodsApi.list().catch(() => []),
        rawMaterialsApi.list().catch(() => []),
      ]);
      const marginPcts = margins.map((m) => Number(m.margin_pct));
      const avgMargin = marginPcts.length > 0
        ? (marginPcts.reduce((s, m) => s + m, 0) / marginPcts.length).toFixed(1)
        : '0';
      setQuickStats({
        criticalCoverage: coverage.filter((c) => c.status === 'CRITICAL').length,
        totalCoverage: coverage.length,
        urgentPOs: orders.filter((o) => o.urgency === 'URGENT').length,
        expiringBatches: expiry.length,
        avgMargin,
        activeFGs: fgs.filter((f) => f.is_active).length,
        activeRMs: rms.filter((r) => r.is_active).length,
      });
    } catch {
      setQuickStats({ criticalCoverage: 0, totalCoverage: 0, urgentPOs: 0, expiringBatches: 0, avgMargin: '0', activeFGs: 0, activeRMs: 0 });
    } finally {
      setQuickLoading(false);
    }
  }, []);

  // Load KPIs
  const loadKpis = useCallback(async () => {
    try {
      setKpiLoading(true);
      setKpis(await planningApi.getDashboardKpis());
    } catch {
      setKpis(null);
    } finally {
      setKpiLoading(false);
    }
  }, []);

  // Load trend
  const loadTrend = useCallback(async () => {
    try {
      setTrendLoading(true);
      const params: { start_date: string; end_date: string; fg_id?: number } = {
        start_date: trendStart,
        end_date: trendEnd,
      };
      if (trendFg) params.fg_id = trendFg;
      setTrendData(await planningApi.getDailySalesTrend(params));
    } catch {
      setTrendData([]);
    } finally {
      setTrendLoading(false);
    }
  }, [trendStart, trendEnd, trendFg]);

  // Load YOY
  const loadYoy = useCallback(async () => {
    try {
      setYoyLoading(true);
      setYoyData(await planningApi.getYoyComparison({ start_date: yoyStart, end_date: yoyEnd }));
    } catch {
      setYoyData([]);
    } finally {
      setYoyLoading(false);
    }
  }, [yoyStart, yoyEnd]);

  // Load Pareto
  const loadPareto = useCallback(async () => {
    try {
      setParetoLoading(true);
      setPareto(await planningApi.getParetoSkus());
    } catch {
      setPareto(null);
    } finally {
      setParetoLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    if (isAuthenticated) {
      loadQuickStats();
      loadKpis();
      loadTrend();
      loadYoy();
      loadPareto();
    }
  }, [isAuthenticated, loadQuickStats, loadKpis, loadTrend, loadYoy, loadPareto]);

  // Reload charts when filters change
  useEffect(() => {
    if (isAuthenticated) loadTrend();
  }, [trendStart, trendEnd, trendFg, isAuthenticated, loadTrend]);

  useEffect(() => {
    if (isAuthenticated) loadYoy();
  }, [yoyStart, yoyEnd, isAuthenticated, loadYoy]);

  const handleRefreshAll = useCallback(() => {
    loadQuickStats();
    loadKpis();
    loadTrend();
    loadYoy();
    loadPareto();
  }, [loadQuickStats, loadKpis, loadTrend, loadYoy, loadPareto]);

  const quickLinks = [
    { title: 'Forecast', description: 'Edit demand forecasts', icon: TrendingUp, path: '/forecast', color: '#0D9488' },
    { title: 'Coverage', description: 'Ingredient coverage analysis', icon: Shield, path: '/coverage-matrix', color: '#10B981' },
    { title: 'PO Recommendations', description: 'Purchase order suggestions', icon: ShoppingCart, path: '/po-recommendations', color: '#F59E0B' },
    { title: 'Margins', description: 'Product margin analysis', icon: BarChart, path: '/margins', color: '#2DD4BF' },
    { title: 'AOP Tracker', description: 'Budget vs actual tracking', icon: AutoGraph, path: '/aop', color: '#EC4899' },
    { title: 'Expiry Risks', description: 'Expiring inventory batches', icon: Warning, path: '/expiration', color: '#EF4444' },
  ];

  const isInitialLoading = !user || (quickLoading && kpiLoading && trendLoading);

  if (isInitialLoading) {
    return (
      <Box>
        {/* Header skeleton */}
        <Box sx={{ mb: 3 }}>
          <Skeleton width={280} height={36} sx={{ borderRadius: 1 }} />
          <Skeleton width={360} height={20} sx={{ mt: 0.5, borderRadius: 1 }} />
        </Box>

        {/* Progress bar */}
        <Fade in>
          <Box sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  bgcolor: '#0D9488',
                  animation: 'pulse 1.5s ease-in-out infinite',
                  '@keyframes pulse': {
                    '0%, 100%': { opacity: 0.4 },
                    '50%': { opacity: 1 },
                  },
                }}
              />
              <Typography variant="body2" color="text.secondary" fontWeight={500}>
                Loading dashboard data...
              </Typography>
            </Box>
            <LinearProgress
              sx={{
                height: 4,
                borderRadius: 2,
                bgcolor: '#CCFBF1',
                '& .MuiLinearProgress-bar': {
                  borderRadius: 2,
                  background: 'linear-gradient(90deg, #0D9488, #2DD4BF)',
                },
              }}
            />
          </Box>
        </Fade>

        {/* Stat card skeletons */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Grid item xs={12} sm={6} md={4} lg={2} key={i}>
              <StatCardSkeleton />
            </Grid>
          ))}
        </Grid>

        {/* KPI card skeletons */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Grid item xs={12} sm={6} md={3} key={i}>
              <Card>
                <CardContent sx={{ p: 2.5 }}>
                  <Skeleton width={80} height={14} />
                  <Skeleton width={120} height={32} sx={{ mt: 0.5 }} />
                  <Skeleton width={60} height={24} sx={{ mt: 1, borderRadius: 2 }} />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>

        {/* Chart skeletons */}
        <Grid container spacing={2.5} sx={{ mb: 3 }}>
          {Array.from({ length: 2 }).map((_, i) => (
            <Grid item xs={12} md={6} key={i}>
              <Card>
                <CardContent>
                  <Skeleton width={200} height={24} sx={{ mb: 2 }} />
                  <Skeleton variant="rounded" height={300} sx={{ borderRadius: 2 }} />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  }

  const kpiCards = kpis
    ? [
      { key: 'ytd', label: 'YTD vs AOP', data: kpis.ytd_vs_aop, hasTarget: true },
      { key: 'mtd', label: 'MTD vs AOP', data: kpis.mtd_vs_aop, hasTarget: true },
      { key: 'mom', label: 'MOM Change', data: kpis.mom_change, hasTarget: false },
      { key: 'yoy', label: 'YOY Change', data: kpis.yoy_change, hasTarget: false },
    ]
    : [];

  return (
    <Box>
      <PageHeader
        title={`Welcome back, ${user.first_name}`}
        subtitle="Here's your S&OP planning overview for today."
        onRefresh={handleRefreshAll}
        loading={quickLoading}
      />

      {error && (
        <Alert severity="warning" sx={{ mb: 3, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      {/* Quick Stats Row */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { title: 'CRITICAL COVERAGE', value: quickStats?.criticalCoverage ?? 0, icon: Shield, color: 'error' as const, subtitle: `of ${quickStats?.totalCoverage ?? 0} ingredients` },
          { title: 'URGENT POs', value: quickStats?.urgentPOs ?? 0, icon: ShoppingCart, color: 'warning' as const, subtitle: 'Order today' },
          { title: 'EXPIRING (7D)', value: quickStats?.expiringBatches ?? 0, icon: Warning, color: 'error' as const, subtitle: 'Batches this week' },
          { title: 'AVG MARGIN', value: `${quickStats?.avgMargin ?? 0}%`, icon: BarChart, color: 'success' as const, subtitle: 'Across all products' },
          { title: 'ACTIVE SKUs', value: quickStats?.activeFGs ?? 0, icon: Inventory, color: 'primary' as const, subtitle: 'Finished goods' },
          { title: 'RAW MATERIALS', value: quickStats?.activeRMs ?? 0, icon: Category, color: 'secondary' as const, subtitle: 'Active ingredients' },
        ].map((card) => (
          <Grid item xs={12} sm={6} md={4} lg={2} key={card.title}>
            {quickLoading ? <StatCardSkeleton /> : <StatCard title={card.title} value={card.value} icon={card.icon} color={card.color} subtitle={card.subtitle} />}
          </Grid>
        ))}
      </Grid>

      {/* KPI Cards — AOP performance */}
      {kpiCards.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {kpiCards.map((kpi) => {
            const d = kpi.data;
            if (!d) return null;
            const val = Number(d.value) || 0;
            const target = Number(d.target) || 0;
            const attainment = Number(d.attainment_pct) || 0;
            const changePct = Number(d.change_pct) || 0;
            const isUp = d.direction === 'up';

            if (kpi.hasTarget) {
              // YTD/MTD: show actual / target with attainment badge
              const attColor = attainment >= 95 ? '#059669' : attainment >= 80 ? '#D97706' : '#DC2626';
              const attBg = attainment >= 95 ? '#D1FAE5' : attainment >= 80 ? '#FEF3C7' : '#FEE2E2';
              return (
                <Grid item xs={12} sm={6} md={3} key={kpi.key}>
                  <Card sx={{ height: '100%' }}>
                    <CardContent sx={{ p: 2.5 }}>
                      <Typography variant="overline" color="text.secondary" fontWeight={600} sx={{ letterSpacing: 1, fontSize: '0.65rem' }}>
                        {kpi.label}
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mt: 0.5 }}>
                        <Typography variant="h5" fontWeight={700}>
                          {val.toLocaleString()}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          / {target.toLocaleString()}
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
                        <Chip
                          label={`${attainment.toFixed(1)}%`}
                          size="small"
                          sx={{ bgcolor: attBg, color: attColor, fontWeight: 600, fontSize: '0.75rem' }}
                        />
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, color: isUp ? '#059669' : '#DC2626' }}>
                          {isUp ? <TrendingUp sx={{ fontSize: 16 }} /> : <TrendingDown sx={{ fontSize: 16 }} />}
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                </Grid>
              );
            }

            // MOM/YOY: show value with change % arrow
            return (
              <Grid item xs={12} sm={6} md={3} key={kpi.key}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="overline" color="text.secondary" fontWeight={600} sx={{ letterSpacing: 1, fontSize: '0.65rem' }}>
                      {kpi.label}
                    </Typography>
                    <Typography variant="h5" fontWeight={700} sx={{ mt: 0.5 }}>
                      {val.toLocaleString()}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1, color: isUp ? '#059669' : '#DC2626' }}>
                      {isUp ? <TrendingUp sx={{ fontSize: 16 }} /> : <TrendingDown sx={{ fontSize: 16 }} />}
                      <Typography variant="caption" fontWeight={600}>
                        {changePct >= 0 ? '+' : ''}{changePct.toFixed(1)}%
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
                        vs prior period
                      </Typography>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* Charts Row */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {/* Sales Trend */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="subtitle1" fontWeight={600}>Sales Trend vs AOP Target</Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <TextField size="small" type="date" label="From" value={trendStart} onChange={(e) => setTrendStart(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ width: 140 }} />
                  <TextField size="small" type="date" label="To" value={trendEnd} onChange={(e) => setTrendEnd(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ width: 140 }} />
                  <FormControl size="small" sx={{ minWidth: 130 }}>
                    <InputLabel>Product</InputLabel>
                    <Select value={trendFg} label="Product" onChange={(e) => setTrendFg(e.target.value as number | '')}>
                      <MenuItem value="">All</MenuItem>
                      {fgList.map((fg) => <MenuItem key={fg.id} value={fg.id}>{fg.fg_name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Box>
              </Box>
              {trendData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#CCFBF1" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v: string) => {
                        const d = new Date(v);
                        return `${d.getMonth() + 1}/${d.getDate()}`;
                      }}
                    />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      labelFormatter={(v: string) => new Date(v).toLocaleDateString()}
                      contentStyle={{ borderRadius: 8, border: '1px solid #CCFBF1' }}
                    />
                    <Legend />
                    <Bar dataKey="total_sold" name="Daily Sales" fill={PALETTE.blue} radius={[2, 2, 0, 0]} />
                    <Line dataKey="aop_daily_target" name="AOP Target" stroke={PALETTE.darkNavy} strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography color="text.secondary">{trendLoading ? 'Loading...' : 'No sales data for this range'}</Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* YOY Comparison */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="subtitle1" fontWeight={600}>Year-over-Year Comparison</Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <TextField size="small" type="date" label="From" value={yoyStart} onChange={(e) => setYoyStart(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ width: 140 }} />
                  <TextField size="small" type="date" label="To" value={yoyEnd} onChange={(e) => setYoyEnd(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ width: 140 }} />
                </Box>
              </Box>
              {yoyData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={yoyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#CCFBF1" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v: string) => {
                        const d = new Date(v);
                        return `${d.getMonth() + 1}/${d.getDate()}`;
                      }}
                    />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      labelFormatter={(v: string) => new Date(v).toLocaleDateString()}
                      contentStyle={{ borderRadius: 8, border: '1px solid #CCFBF1' }}
                    />
                    <Legend />
                    <Line dataKey="current_year_sales" name="Current Year" stroke={PALETTE.blue} strokeWidth={2} dot={false} />
                    <Line dataKey="prior_year_sales" name="Prior Year" stroke={PALETTE.darkNavy} strokeWidth={2} strokeDasharray="5 5" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography color="text.secondary">{yoyLoading ? 'Loading...' : 'No comparison data available'}</Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Pareto Section */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {/* Historical Top Sellers */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>Top Sellers (Historical)</Typography>
              {pareto && pareto.top_sellers_historical.length > 0 ? (
                <List dense disablePadding>
                  {pareto.top_sellers_historical.map((item) => (
                    <ListItem key={item.fg_id} disablePadding sx={{ py: 0.5 }}>
                      <Box sx={{ width: 24, height: 24, borderRadius: '50%', bgcolor: '#F0FDFA', color: PALETTE.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', mr: 1.5, fontSize: '0.75rem', fontWeight: 700, flexShrink: 0 }}>
                        {item.rank}
                      </Box>
                      <ListItemText
                        primary={item.fg_name}
                        secondary={`${item.total_qty.toLocaleString()} units`}
                        primaryTypographyProps={{ fontSize: '0.8125rem', fontWeight: 500 }}
                        secondaryTypographyProps={{ fontSize: '0.75rem' }}
                      />
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  {paretoLoading ? 'Loading...' : 'No data available'}
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* MTD Top Sellers */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>Top Sellers (MTD)</Typography>
              {pareto && pareto.top_sellers_mtd.length > 0 ? (
                <List dense disablePadding>
                  {pareto.top_sellers_mtd.map((item) => (
                    <ListItem key={item.fg_id} disablePadding sx={{ py: 0.5 }}>
                      <Box sx={{ width: 24, height: 24, borderRadius: '50%', bgcolor: '#10B98120', color: '#10B981', display: 'flex', alignItems: 'center', justifyContent: 'center', mr: 1.5, fontSize: '0.75rem', fontWeight: 700, flexShrink: 0 }}>
                        {item.rank}
                      </Box>
                      <ListItemText
                        primary={item.fg_name}
                        secondary={`${item.total_qty.toLocaleString()} units`}
                        primaryTypographyProps={{ fontSize: '0.8125rem', fontWeight: 500 }}
                        secondaryTypographyProps={{ fontSize: '0.75rem' }}
                      />
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  {paretoLoading ? 'Loading...' : 'No data available'}
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Promotion Suggestions */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>Promotion Suggestions</Typography>
              {pareto && pareto.promotion_suggestions.length > 0 ? (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', py: 0.5 }}>Product</TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', py: 0.5 }}>Margin</TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', py: 0.5 }}>Expiring RM</TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', py: 0.5 }}>Days</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pareto.promotion_suggestions.map((item) => (
                      <TableRow key={item.fg_id}>
                        <TableCell sx={{ fontSize: '0.8125rem', py: 0.5 }}>{item.fg_name}</TableCell>
                        <TableCell sx={{ fontSize: '0.8125rem', py: 0.5 }}>
                          <Chip label={`${Number(item.margin_pct ?? 0).toFixed(0)}%`} size="small" sx={{ bgcolor: Number(item.margin_pct ?? 0) >= 40 ? '#D1FAE5' : '#FEF3C7', color: Number(item.margin_pct ?? 0) >= 40 ? '#059669' : '#D97706', fontWeight: 600, fontSize: '0.7rem' }} />
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8125rem', py: 0.5 }}>{item.expiring_rm}</TableCell>
                        <TableCell sx={{ fontSize: '0.8125rem', py: 0.5, color: item.days_to_expiry <= 3 ? '#DC2626' : '#D97706', fontWeight: 600 }}>{item.days_to_expiry}d</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  {paretoLoading ? 'Loading...' : 'No suggestions — all stock is healthy'}
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Quick Links */}
      <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1.5 }}>
        Planning Dashboards
      </Typography>
      <Grid container spacing={2}>
        {quickLinks.map((link) => (
          <Grid item xs={6} sm={4} md={2} key={link.path}>
            <Card sx={{ transition: 'transform 150ms ease, box-shadow 150ms ease', '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' } }}>
              <CardActionArea onClick={() => router.push(link.path)} sx={{ p: 2, textAlign: 'center' }}>
                <Box sx={{ p: 1, borderRadius: '8px', bgcolor: `${link.color}12`, display: 'inline-flex', mb: 1 }}>
                  <link.icon sx={{ color: link.color, fontSize: 22 }} />
                </Box>
                <Typography variant="body2" fontWeight={600}>{link.title}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>{link.description}</Typography>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
