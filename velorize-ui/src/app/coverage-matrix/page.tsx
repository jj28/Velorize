'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  Box,
  Grid,
  Typography,
  Button,
  Chip,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  ToggleButtonGroup,
  ToggleButton,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
} from '@mui/material';
import { ViewModule, ViewList, Download } from '@mui/icons-material';
import { PageHeader } from '@/components/common/PageHeader';
import { planningApi } from '@/lib/api/apiClient';
import { CoverageWeeklyView } from '@/types/planning';
import { RmCoverageCard, RmCoverageData } from '@/components/coverage/RmCoverageCard';

// ─── Data Transform ───────────────────────────────────────────────────────────

function buildRmCard(rm: CoverageWeeklyView): RmCoverageData {
  const [w0, w1, w2] = rm.weeks;
  return {
    rm_id: rm.rm_id,
    rm_name: rm.rm_name,
    rm_sku: rm.rm_sku,
    category: rm.category,
    status: (w0?.status as 'CRITICAL' | 'LOW' | 'OK') ?? 'OK',
    metrics: {
      soh: w0?.available_stock ?? 0,
      coverageDays: w0?.coverage_after_git_days ?? 0,
      weeklyReq: w0?.weekly_requirement ?? 0,
    },
    footer: {
      leadTimeDays: rm.lead_time_days,
      w2Stock: w2?.available_stock ?? 0,
      earliestExpiry: rm.earliest_expiry,
    },
    trajectory: rm.weeks.map((week) => ({
      period: week.week_label,
      forecast: week.weekly_requirement,
      incoming: week.git_qty,
      projectedSoh: Number(week.available_stock),
      coverageDays: week.coverage_after_git_days,
    })),
  };
}

// ─── Sort ─────────────────────────────────────────────────────────────────────

type SortKey = 'coverage_asc' | 'coverage_desc' | 'soh_desc' | 'name_asc';

const sortFns: Record<SortKey, (a: RmCoverageData, b: RmCoverageData) => number> = {
  coverage_asc: (a, b) => a.metrics.coverageDays - b.metrics.coverageDays,
  coverage_desc: (a, b) => b.metrics.coverageDays - a.metrics.coverageDays,
  soh_desc: (a, b) => b.metrics.soh - a.metrics.soh,
  name_asc: (a, b) => a.rm_name.localeCompare(b.rm_name),
};

// ─── Coverage color helper (shared in list view) ─────────────────────────────

const covColor = (days: number) =>
  days < 7 ? '#EF4444' : days < 14 ? '#F59E0B' : '#1F2937';

const expiryColor = (expiry: string | null) => {
  if (!expiry) return '#1F2937';
  const daysUntil = (new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return daysUntil < 14 ? '#EF4444' : '#1F2937';
};

const fmtDate = (date: string | null) =>
  date
    ? new Date(date).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: '2-digit' })
    : '—';

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CoverageMatrixPage() {
  const [items, setItems] = useState<RmCoverageData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('coverage_asc');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await planningApi.getCoverageWeekly({ weeks: 3 });
      setItems(data.map(buildRmCard));
    } catch {
      setError('Failed to load coverage data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const categories = useMemo(
    () => [...new Set(items.map((r) => r.category))].sort(),
    [items],
  );

  const counts = useMemo(() => ({
    total: items.length,
    critical: items.filter((r) => r.status === 'CRITICAL').length,
    low: items.filter((r) => r.status === 'LOW').length,
    ok: items.filter((r) => r.status === 'OK').length,
  }), [items]);

  const filtered = useMemo(() => {
    let result = [...items];
    if (categoryFilter !== 'all') result = result.filter((r) => r.category === categoryFilter);
    if (statusFilter !== 'all') result = result.filter((r) => r.status === statusFilter);
    result.sort(sortFns[sortBy]);
    return result;
  }, [items, categoryFilter, statusFilter, sortBy]);

  const handleExport = () => {
    const rows = [
      ['SKU', 'Name', 'Category', 'SOH', 'Coverage (d)', 'Weekly Req', 'Lead Time (d)', 'W2 Stock', 'Expiry', 'Status'],
      ...filtered.map((r) => [
        r.rm_sku, r.rm_name, r.category,
        r.metrics.soh, r.metrics.coverageDays, r.metrics.weeklyReq,
        r.footer.leadTimeDays, r.footer.w2Stock,
        r.footer.earliestExpiry ?? '', r.status,
      ]),
    ];
    const csv = rows.map((row) => row.map((v) => `"${v}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'coverage-matrix.csv' });
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleStatus = (s: string) =>
    setStatusFilter((prev) => (prev === s ? 'all' : s));

  // ── Actions slot for PageHeader ───────────────────────────────────────────
  const pageActions = (
    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
      <ToggleButtonGroup
        value={viewMode}
        exclusive
        size="small"
        onChange={(_, v) => v && setViewMode(v)}
      >
        <ToggleButton value="grid"><ViewModule fontSize="small" /></ToggleButton>
        <ToggleButton value="list"><ViewList fontSize="small" /></ToggleButton>
      </ToggleButtonGroup>
      <Button
        variant="contained"
        size="small"
        startIcon={<Download />}
        onClick={handleExport}
        disabled={loading || filtered.length === 0}
        sx={{ background: 'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)', boxShadow: 'none' }}
      >
        Export CSV
      </Button>
    </Box>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Ingredient Coverage Matrix"
        subtitle="W0–W2 stock trajectory per raw material"
        breadcrumbs={[{ label: 'Planning' }, { label: 'Coverage Matrix' }]}
        onRefresh={fetchData}
        loading={loading}
        actions={pageActions}
      />

      {/* Summary Strip */}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
        <Chip
          label={`${counts.total} Total`}
          variant={statusFilter === 'all' ? 'filled' : 'outlined'}
          onClick={() => setStatusFilter('all')}
          sx={{ fontWeight: 700, cursor: 'pointer' }}
        />
        <Chip
          label={`${counts.critical} CRITICAL`}
          color="error"
          variant={statusFilter === 'CRITICAL' ? 'filled' : 'outlined'}
          onClick={() => toggleStatus('CRITICAL')}
          sx={{ fontWeight: 700, cursor: 'pointer', opacity: statusFilter !== 'all' && statusFilter !== 'CRITICAL' ? 0.5 : 1 }}
        />
        <Chip
          label={`${counts.low} LOW`}
          color="warning"
          variant={statusFilter === 'LOW' ? 'filled' : 'outlined'}
          onClick={() => toggleStatus('LOW')}
          sx={{ fontWeight: 700, cursor: 'pointer', opacity: statusFilter !== 'all' && statusFilter !== 'LOW' ? 0.5 : 1 }}
        />
        <Chip
          label={`${counts.ok} OK`}
          color="success"
          variant={statusFilter === 'OK' ? 'filled' : 'outlined'}
          onClick={() => toggleStatus('OK')}
          sx={{ fontWeight: 700, cursor: 'pointer', opacity: statusFilter !== 'all' && statusFilter !== 'OK' ? 0.5 : 1 }}
        />
      </Box>

      {/* Filter Bar */}
      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', alignItems: 'center' }}>
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>Category</InputLabel>
          <Select
            value={categoryFilter}
            label="Category"
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <MenuItem value="all">All Categories</MenuItem>
            {categories.map((cat) => (
              <MenuItem key={cat} value={cat}>{cat}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Sort By</InputLabel>
          <Select
            value={sortBy}
            label="Sort By"
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            <MenuItem value="coverage_asc">Coverage (Lowest first)</MenuItem>
            <MenuItem value="coverage_desc">Coverage (Highest first)</MenuItem>
            <MenuItem value="soh_desc">SOH (Highest first)</MenuItem>
            <MenuItem value="name_asc">Name (A–Z)</MenuItem>
          </Select>
        </FormControl>

        {filtered.length !== items.length && (
          <Typography variant="caption" color="text.secondary">
            Showing {filtered.length} of {items.length} ingredients
          </Typography>
        )}
      </Box>

      {/* Error */}
      {error && (
        <Typography color="error" sx={{ mb: 2 }}>{error}</Typography>
      )}

      {/* ── Grid View ─────────────────────────────────────────────────────── */}
      {viewMode === 'grid' && (
        <Grid container spacing={3}>
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
              <Grid item xs={12} sm={6} md={4} key={i}>
                <Skeleton variant="rounded" height={420} sx={{ borderRadius: 2 }} />
              </Grid>
            ))
            : filtered.length === 0
              ? (
                <Grid item xs={12}>
                  <Typography color="text.secondary" align="center" sx={{ py: 6 }}>
                    No ingredients match the current filters.
                  </Typography>
                </Grid>
              )
              : filtered.map((rm) => (
                <Grid item xs={12} sm={6} md={4} key={rm.rm_id}>
                  <RmCoverageCard rm={rm} />
                </Grid>
              ))
          }
        </Grid>
      )}

      {/* ── List View ─────────────────────────────────────────────────────── */}
      {viewMode === 'list' && (
        <TableContainer
          component={Paper}
          variant="outlined"
          sx={{ borderRadius: 2, border: '1px solid #CCFBF1' }}
        >
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: '#F0FDFA' }}>
                {['SKU', 'Name', 'Category', 'SOH', 'Coverage (d)', 'Wk Req', 'Lead Time', 'W2 Stock', 'Expiry', 'Status'].map((col) => (
                  <TableCell
                    key={col}
                    sx={{ fontWeight: 700, fontSize: '0.72rem', color: '#6B7280', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}
                  >
                    {col}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading
                ? Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 10 }).map((_, j) => (
                      <TableCell key={j}><Skeleton variant="text" /></TableCell>
                    ))}
                  </TableRow>
                ))
                : filtered.map((rm) => (
                  <TableRow key={rm.rm_id} hover sx={{ '&:last-child td': { border: 0 } }}>
                    <TableCell sx={{ fontSize: '0.8rem', fontWeight: 700, color: '#475467' }}>
                      {rm.rm_sku}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem', fontWeight: 500, maxWidth: 200 }}>
                      {rm.rm_name}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem', color: '#6B7280' }}>
                      {rm.category}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem' }}>
                      {rm.metrics.soh.toLocaleString()}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem', fontWeight: 700, color: covColor(rm.metrics.coverageDays) }}>
                      {rm.metrics.coverageDays}d
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem' }}>
                      {rm.metrics.weeklyReq.toLocaleString()}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem' }}>
                      {rm.footer.leadTimeDays}d
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem', fontWeight: 700, color: rm.footer.w2Stock <= 0 ? '#EF4444' : '#1F2937' }}>
                      {rm.footer.w2Stock.toLocaleString()}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.8rem', color: expiryColor(rm.footer.earliestExpiry) }}>
                      {fmtDate(rm.footer.earliestExpiry)}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={rm.status}
                        color={rm.status === 'CRITICAL' ? 'error' : rm.status === 'LOW' ? 'warning' : 'success'}
                        size="small"
                        sx={{ fontWeight: 700, fontSize: '0.65rem' }}
                      />
                    </TableCell>
                  </TableRow>
                ))
              }
              {!loading && filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} align="center" sx={{ py: 4, color: '#6B7280' }}>
                    No ingredients match the current filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
