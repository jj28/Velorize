'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Box,
  Alert,
  Grid,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { AutoGraph, CheckCircle, Warning, Error as ErrorIcon } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton, StatusChip } from '@/components/common';
import { planningApi } from '../../lib/api/apiClient';
import type { AOPVarianceItem } from '@/types/planning';

export default function AOPPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<AOPVarianceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fiscalYear, setFiscalYear] = useState(2026);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setData(await planningApi.getAopVariance({ fiscal_year: fiscalYear }));
    } catch {
      setError('Failed to load AOP data.');
    } finally {
      setLoading(false);
    }
  }, [fiscalYear]);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const stats = useMemo(() => {
    const onTrack = data.filter((d) => d.status === 'On Track').length;
    const atRisk = data.filter((d) => d.status === 'At Risk').length;
    const behind = data.filter((d) => d.status === 'Behind').length;
    const ytdItems = data.filter((d) => d.ytd_attainment_pct != null);
    const avgYtd =
      ytdItems.length > 0
        ? ytdItems.reduce((s, d) => s + Number(d.ytd_attainment_pct!), 0) / ytdItems.length
        : 0;
    return { onTrack, atRisk, behind, avgYtd: avgYtd.toFixed(1) };
  }, [data]);

  const chartData = useMemo(() => {
    const seen = new Set<string>();
    return data
      .filter((d) => d.ytd_attainment_pct != null && d.fg_name)
      .filter((d) => {
        if (seen.has(d.fg_name!)) return false;
        seen.add(d.fg_name!);
        return true;
      })
      .map((d) => ({
        name: d.fg_name,
        attainment: Number(d.ytd_attainment_pct),
      }));
  }, [data]);

  const columns: GridColDef[] = [
    {
      field: 'fg_name',
      headerName: 'Product',
      flex: 1.3,
      minWidth: 150,
      valueGetter: (value: string | null, row: AOPVarianceItem) => value || row.category || '-',
    },
    {
      field: 'period_start',
      headerName: 'Period',
      flex: 1,
      minWidth: 130,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }),
    },
    { field: 'target_qty', headerName: 'Target Qty', flex: 0.8, minWidth: 100, type: 'number' },
    { field: 'forecast_qty', headerName: 'Forecast Qty', flex: 0.8, minWidth: 110, type: 'number' },
    {
      field: 'actual_qty',
      headerName: 'Actual Qty',
      flex: 0.8,
      minWidth: 100,
      type: 'number',
      valueFormatter: (v: number | null) => (v != null ? v.toLocaleString() : '-'),
    },
    {
      field: 'qty_variance_pct',
      headerName: 'Variance %',
      flex: 0.8,
      minWidth: 100,
      type: 'number',
      renderCell: (params) => {
        const val = Number(params.value);
        return (
          <Typography
            fontWeight={600}
            fontSize="0.875rem"
            sx={{ color: val >= 0 ? 'success.main' : val >= -5 ? 'warning.main' : 'error.main' }}
          >
            {val >= 0 ? '+' : ''}{val.toFixed(1)}%
          </Typography>
        );
      },
    },
    {
      field: 'target_revenue',
      headerName: 'Target Revenue',
      flex: 0.9,
      minWidth: 120,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
    },
    {
      field: 'status',
      headerName: 'Status',
      flex: 0.9,
      minWidth: 110,
      renderCell: (params) => <StatusChip status={params.value as string} />,
    },
  ];

  const fySelector = (
    <FormControl size="small" sx={{ minWidth: 120 }}>
      <InputLabel>Fiscal Year</InputLabel>
      <Select
        value={fiscalYear}
        label="Fiscal Year"
        onChange={(e) => setFiscalYear(Number(e.target.value))}
      >
        <MenuItem value={2025}>FY2025</MenuItem>
        <MenuItem value={2026}>FY2026</MenuItem>
        <MenuItem value={2027}>FY2027</MenuItem>
      </Select>
    </FormControl>
  );

  return (
    <Box>
      <PageHeader
        title={`AOP Tracker — FY${fiscalYear}`}
        subtitle="Annual Operating Plan: target vs forecast vs actual variance tracking."
        breadcrumbs={[{ label: 'Planning', href: '/dashboard' }, { label: 'AOP Tracker' }]}
        onRefresh={loadData}
        loading={loading}
        actions={fySelector}
      />

      {error && (
        <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {[
          { title: 'ON TRACK', value: stats.onTrack, icon: CheckCircle, color: 'success' as const, sub: 'Meeting targets' },
          { title: 'AT RISK', value: stats.atRisk, icon: Warning, color: 'warning' as const, sub: '-5% to -15% variance' },
          { title: 'BEHIND', value: stats.behind, icon: ErrorIcon, color: 'error' as const, sub: 'Below -15% variance' },
          { title: 'YTD ATTAINMENT', value: `${stats.avgYtd}%`, icon: AutoGraph, color: 'primary' as const, sub: 'Average across products' },
        ].map((c) => (
          <Grid item xs={12} sm={6} md={3} key={c.title}>
            {loading ? <StatCardSkeleton /> : <StatCard title={c.title} value={c.value} icon={c.icon} color={c.color} subtitle={c.sub} />}
          </Grid>
        ))}
      </Grid>

      <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1.5 }}>
        Variance Detail
      </Typography>
      <Box sx={{ height: 450, width: '100%', mb: 4 }}>
        <DataGrid
          rows={data.map((item, i) => ({ id: `${item.fg_id}-${item.period_start}-${i}`, ...item }))}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25]}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          disableRowSelectionOnClick
          sx={{
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'divider',
          }}
        />
      </Box>

      {chartData.length > 0 && (
        <>
          <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1.5 }}>
            YTD Attainment by Product
          </Typography>
          <Box sx={{ height: 350, width: '100%' }}>
            <ResponsiveContainer>
              <BarChart data={chartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" domain={[0, 'auto']} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="name" width={150} />
                <Tooltip formatter={(v: number) => `${v.toFixed(1)}%`} />
                <Legend />
                <ReferenceLine x={100} stroke="#EF4444" strokeDasharray="5 5" label="Target" />
                <Bar
                  dataKey="attainment"
                  name="YTD Attainment %"
                  fill="#0D9488"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </>
      )}
    </Box>
  );
}
