'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Box,
  Alert,
  Grid,
  Card,
  CardContent,
  Typography,
  Chip,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { ShoppingCart, Warning, LocalShipping } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton, StatusChip } from '@/components/common';
import { planningApi } from '../../lib/api/apiClient';
import type { OrderRecommendationItem } from '@/types/planning';

interface SupplierGroup {
  supplier_id: number;
  supplier_name: string;
  lines: OrderRecommendationItem[];
  total_cost: number;
}

export default function PORecommendationsPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<OrderRecommendationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setData(await planningApi.getOrderRecommendations());
    } catch {
      setError('Failed to load PO recommendations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const stats = useMemo(() => {
    const urgent = data.filter((d) => d.urgency === 'URGENT').length;
    const totalCost = data.reduce((sum, d) => sum + Number(d.line_total), 0);
    return { total: data.length, urgent, totalCost };
  }, [data]);

  const supplierGroups = useMemo<SupplierGroup[]>(() => {
    const groups: Record<number, SupplierGroup> = {};
    for (const item of data) {
      if (!groups[item.supplier_id]) {
        groups[item.supplier_id] = {
          supplier_id: item.supplier_id,
          supplier_name: item.supplier_name,
          lines: [],
          total_cost: 0,
        };
      }
      groups[item.supplier_id].lines.push(item);
      groups[item.supplier_id].total_cost += Number(item.line_total);
    }
    return Object.values(groups).sort((a, b) => {
      const aU = a.lines.some((l) => l.urgency === 'URGENT') ? 0 : 1;
      const bU = b.lines.some((l) => l.urgency === 'URGENT') ? 0 : 1;
      return aU - bU;
    });
  }, [data]);

  const lineColumns: GridColDef[] = [
    { field: 'rm_name', headerName: 'Raw Material', flex: 1.5, minWidth: 160 },
    {
      field: 'net_requirement',
      headerName: 'Net Req.',
      flex: 0.8,
      minWidth: 90,
      type: 'number',
      valueFormatter: (v: number) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 }),
    },
    {
      field: 'final_order_qty',
      headerName: 'Order Qty',
      flex: 0.8,
      minWidth: 90,
      type: 'number',
      valueFormatter: (v: number) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 }),
    },
    {
      field: 'unit_cost',
      headerName: 'Unit Cost',
      flex: 0.8,
      minWidth: 90,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toFixed(2)}`,
    },
    {
      field: 'line_total',
      headerName: 'Line Total',
      flex: 0.9,
      minWidth: 100,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toFixed(2)}`,
    },
    {
      field: 'order_by_date',
      headerName: 'Order By',
      flex: 0.9,
      minWidth: 110,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(),
    },
    {
      field: 'urgency',
      headerName: 'Urgency',
      flex: 0.8,
      minWidth: 100,
      renderCell: (params) => <StatusChip status={params.value as string} />,
    },
  ];

  return (
    <Box>
      <PageHeader
        title="PO Recommendations"
        subtitle="Auto-generated purchase order suggestions based on net requirements and lead times."
        breadcrumbs={[{ label: 'Planning', href: '/dashboard' }, { label: 'PO Recommendations' }]}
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
          { title: 'ORDER LINES', value: stats.total, icon: ShoppingCart, color: 'primary' as const, sub: 'All suppliers' },
          { title: 'URGENT', value: stats.urgent, icon: Warning, color: 'error' as const, sub: 'Order today' },
          {
            title: 'TOTAL COST',
            value: `RM ${stats.totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
            icon: LocalShipping,
            color: 'warning' as const,
            sub: 'Recommended POs',
          },
        ].map((c) => (
          <Grid item xs={12} sm={4} key={c.title}>
            {loading ? (
              <StatCardSkeleton />
            ) : (
              <StatCard title={c.title} value={c.value} icon={c.icon} color={c.color} subtitle={c.sub} />
            )}
          </Grid>
        ))}
      </Grid>

      {supplierGroups.length === 0 && !loading && (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          No purchase order recommendations at this time.
        </Alert>
      )}

      {supplierGroups.map((group) => {
        const hasUrgent = group.lines.some((l) => l.urgency === 'URGENT');
        return (
          <Card
            key={group.supplier_id}
            sx={{
              mb: 2.5,
              borderLeft: 4,
              borderColor: hasUrgent ? 'error.main' : 'primary.main',
            }}
          >
            <CardContent sx={{ pb: '16px !important' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <LocalShipping color={hasUrgent ? 'error' : 'primary'} fontSize="small" />
                  <Typography variant="subtitle1" fontWeight={600}>
                    {group.supplier_name}
                  </Typography>
                  {hasUrgent && <Chip label="URGENT" color="error" size="small" sx={{ fontWeight: 600, fontSize: '0.7rem' }} />}
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Typography variant="caption" color="text.secondary">
                    {group.lines.length} item{group.lines.length !== 1 ? 's' : ''}
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={700}>
                    RM {group.total_cost.toFixed(2)}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ height: Math.min(300, 52 + group.lines.length * 46) }}>
                <DataGrid
                  rows={group.lines.map((line, i) => ({
                    id: `${group.supplier_id}-${line.rm_id}-${i}`,
                    ...line,
                  }))}
                  columns={lineColumns}
                  pageSizeOptions={[5, 10]}
                  initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
                  disableRowSelectionOnClick
                  hideFooter={group.lines.length <= 10}
                  density="compact"
                  sx={{
                    border: 0,
                    '& .MuiDataGrid-columnHeaders': { bgcolor: '#FAFAFF' },
                  }}
                />
              </Box>
            </CardContent>
          </Card>
        );
      })}
    </Box>
  );
}
