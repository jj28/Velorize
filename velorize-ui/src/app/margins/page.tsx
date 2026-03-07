'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Box, Alert, Grid, Typography, Chip } from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { BarChart, TrendingUp, Warning, AttachMoney } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton } from '@/components/common';
import { planningApi } from '../../lib/api/apiClient';
import type { ProductMarginItem } from '@/types/planning';

export default function MarginsPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<ProductMarginItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setData(await planningApi.getMargins());
    } catch {
      setError('Failed to load margin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const stats = useMemo(() => {
    if (data.length === 0) return { avgMargin: 0, highest: '-', lowest: '-', costChanged: 0 };
    const margins = data.map((d) => Number(d.margin_pct));
    const avgMargin = margins.reduce((s, m) => s + m, 0) / margins.length;
    const highestIdx = margins.indexOf(Math.max(...margins));
    const lowestIdx = margins.indexOf(Math.min(...margins));
    const costChanged = data.filter((d) => d.cost_change_flag).length;
    return {
      avgMargin: avgMargin.toFixed(1),
      highest: data[highestIdx]?.fg_name || '-',
      lowest: data[lowestIdx]?.fg_name || '-',
      costChanged,
    };
  }, [data]);

  const marginColor = (pct: number) => {
    if (pct >= 50) return 'success.main';
    if (pct >= 40) return 'warning.main';
    if (pct >= 30) return 'warning.dark';
    return 'error.main';
  };

  const columns: GridColDef[] = [
    { field: 'fg_sku', headerName: 'SKU', flex: 0.7, minWidth: 90 },
    { field: 'fg_name', headerName: 'Product Name', flex: 1.5, minWidth: 180 },
    { field: 'category', headerName: 'Category', flex: 0.8, minWidth: 100 },
    {
      field: 'selling_price',
      headerName: 'Selling Price',
      flex: 0.9,
      minWidth: 110,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toFixed(2)}`,
    },
    {
      field: 'unit_cogs',
      headerName: 'Unit COGS',
      flex: 0.9,
      minWidth: 100,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toFixed(2)}`,
    },
    {
      field: 'unit_margin',
      headerName: 'Unit Margin',
      flex: 0.9,
      minWidth: 100,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toFixed(2)}`,
    },
    {
      field: 'margin_pct',
      headerName: 'Margin %',
      flex: 0.8,
      minWidth: 100,
      type: 'number',
      renderCell: (params) => (
        <Typography fontWeight={700} fontSize="0.875rem" sx={{ color: marginColor(Number(params.value)) }}>
          {Number(params.value).toFixed(1)}%
        </Typography>
      ),
    },
    {
      field: 'top_cost_driver',
      headerName: 'Top Cost Driver',
      flex: 1.2,
      minWidth: 140,
    },
    {
      field: 'cost_change_flag',
      headerName: 'Cost Changed',
      flex: 0.8,
      minWidth: 110,
      renderCell: (params) =>
        params.value ? (
          <Chip label="Changed" color="warning" size="small" icon={<Warning />} sx={{ fontWeight: 600 }} />
        ) : (
          <Typography variant="body2" color="text.secondary">-</Typography>
        ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Product Margin Analysis"
        subtitle="COGS breakdown via BOM and supplier costs — identify margin risks and menu engineering opportunities."
        breadcrumbs={[{ label: 'Planning', href: '/dashboard' }, { label: 'Margins' }]}
        onRefresh={loadData}
        loading={loading}
      />

      {error && (
        <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {[
          { title: 'AVG MARGIN', value: `${stats.avgMargin}%`, icon: BarChart, color: 'primary' as const, sub: 'Across all products' },
          { title: 'HIGHEST MARGIN', value: stats.highest, icon: TrendingUp, color: 'success' as const, sub: 'Best performer' },
          { title: 'LOWEST MARGIN', value: stats.lowest, icon: AttachMoney, color: 'error' as const, sub: 'Needs attention' },
          { title: 'COST CHANGES', value: stats.costChanged, icon: Warning, color: 'warning' as const, sub: 'In last 30 days' },
        ].map((c) => (
          <Grid item xs={12} sm={6} md={3} key={c.title}>
            {loading ? <StatCardSkeleton /> : <StatCard title={c.title} value={c.value} icon={c.icon} color={c.color} subtitle={c.sub} />}
          </Grid>
        ))}
      </Grid>

      <Box sx={{ height: 550, width: '100%' }}>
        <DataGrid
          rows={data.map((item) => ({ id: item.fg_id, ...item }))}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
            sorting: { sortModel: [{ field: 'margin_pct', sort: 'asc' }] },
          }}
          disableRowSelectionOnClick
          sx={{
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'divider',
          }}
        />
      </Box>
    </Box>
  );
}
