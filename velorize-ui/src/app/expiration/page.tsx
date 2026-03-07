'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Box, Alert, Grid, Typography } from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { Warning, DeleteOutline, CheckCircle } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton, StatusChip } from '@/components/common';
import { planningApi } from '../../lib/api/apiClient';
import type { ExpiryAlertItem } from '@/types/planning';

export default function ExpirationPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<ExpiryAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setData(await planningApi.getExpiryRisks());
    } catch {
      setError('Failed to load expiry data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const stats = useMemo(() => {
    const expiring7d = data.filter((d) => d.days_until_expiry <= 7 && d.days_until_expiry > 0).length;
    const expired = data.filter((d) => d.days_until_expiry <= 0).length;
    const wasteRisk = data.reduce((sum, d) => sum + Number(d.waste_risk_qty), 0);
    const willConsume = data.filter((d) => d.will_consume_before_expiry).length;
    return { total: data.length, expiring7d, expired, wasteRisk, willConsume };
  }, [data]);

  const sortedData = useMemo(
    () => [...data].sort((a, b) => a.days_until_expiry - b.days_until_expiry),
    [data]
  );

  const columns: GridColDef[] = [
    { field: 'batch_code', headerName: 'Batch', flex: 1, minWidth: 140 },
    { field: 'rm_name', headerName: 'Raw Material', flex: 1.3, minWidth: 160 },
    {
      field: 'quantity_remaining',
      headerName: 'Qty Remaining',
      flex: 0.9,
      minWidth: 110,
      type: 'number',
      valueFormatter: (v: number) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 }),
    },
    {
      field: 'expiry_date',
      headerName: 'Expiry Date',
      flex: 0.9,
      minWidth: 110,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(),
    },
    {
      field: 'days_until_expiry',
      headerName: 'Days Left',
      flex: 0.7,
      minWidth: 90,
      type: 'number',
      renderCell: (params) => {
        const days = Number(params.value);
        return (
          <Typography
            fontWeight={700}
            fontSize="0.875rem"
            sx={{
              color: days <= 0 ? 'error.main' : days <= 3 ? 'warning.main' : days <= 7 ? 'warning.dark' : 'text.primary',
            }}
          >
            {days <= 0 ? 'EXPIRED' : `${days}d`}
          </Typography>
        );
      },
    },
    {
      field: 'projected_usage',
      headerName: 'Proj. Usage',
      flex: 0.8,
      minWidth: 100,
      type: 'number',
      valueFormatter: (v: number) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 }),
    },
    {
      field: 'waste_risk_qty',
      headerName: 'Waste Risk',
      flex: 0.8,
      minWidth: 100,
      type: 'number',
      renderCell: (params) => {
        const qty = Number(params.value);
        return (
          <Typography
            fontWeight={600}
            fontSize="0.875rem"
            sx={{ color: qty > 0 ? 'error.main' : 'success.main' }}
          >
            {qty > 0 ? qty.toFixed(1) : '-'}
          </Typography>
        );
      },
    },
    {
      field: 'will_consume_before_expiry',
      headerName: 'Will Use?',
      flex: 0.7,
      minWidth: 90,
      renderCell: (params) => (
        <StatusChip status={params.value ? 'OK' : 'CRITICAL'} label={params.value ? 'Yes' : 'No'} />
      ),
    },
    {
      field: 'recommended_action',
      headerName: 'Action',
      flex: 1.2,
      minWidth: 160,
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Expiry Risk Monitor"
        subtitle="Track inventory batches approaching expiry — FIFO consumption projections and waste risk analysis."
        breadcrumbs={[{ label: 'Planning', href: '/dashboard' }, { label: 'Expiry Risks' }]}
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
          { title: 'TOTAL BATCHES', value: stats.total, icon: Warning, color: 'primary' as const, sub: 'With expiry dates' },
          { title: 'EXPIRING (7D)', value: stats.expiring7d, icon: Warning, color: 'warning' as const, sub: 'Within 7 days' },
          { title: 'EXPIRED', value: stats.expired, icon: DeleteOutline, color: 'error' as const, sub: 'Past expiry date' },
          { title: 'WILL CONSUME', value: stats.willConsume, icon: CheckCircle, color: 'success' as const, sub: 'Before expiry' },
        ].map((c) => (
          <Grid item xs={12} sm={6} md={3} key={c.title}>
            {loading ? <StatCardSkeleton /> : <StatCard title={c.title} value={c.value} icon={c.icon} color={c.color} subtitle={c.sub} />}
          </Grid>
        ))}
      </Grid>

      <Box sx={{ height: 600, width: '100%' }}>
        <DataGrid
          rows={sortedData.map((item) => ({ id: item.batch_id, ...item }))}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          disableRowSelectionOnClick
          getRowClassName={(params) => {
            if (params.row.days_until_expiry <= 0) return 'row-critical';
            if (params.row.days_until_expiry <= 3) return 'row-low';
            return '';
          }}
          sx={{
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'divider',
            '& .row-critical': { bgcolor: '#FEF2F2', '&:hover': { bgcolor: '#FEE2E2' } },
            '& .row-low': { bgcolor: '#FFFBEB', '&:hover': { bgcolor: '#FEF3C7' } },
          }}
        />
      </Box>
    </Box>
  );
}
