'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Box,
  Alert,
  Grid,
  Button,
  Chip,
  Typography,
} from '@mui/material';
import { DataGrid, GridColDef, GridRenderCellParams, GridRenderEditCellParams } from '@mui/x-data-grid';
import { Shield, Warning, CheckCircle, Error as ErrorIcon, Save } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton, StatusChip } from '@/components/common';
import { planningApi } from '../../lib/api/apiClient';
import type { SafetyStockItem } from '@/types/planning';
import toast from 'react-hot-toast';

export default function SafetyStockPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<SafetyStockItem[]>([]);
  const [editedData, setEditedData] = useState<Map<number, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await planningApi.getSafetyStock();
      setData(result);
      setEditedData(new Map());
    } catch {
      setError('Failed to load safety stock data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const stats = useMemo(() => {
    const total = data.length;
    const below = data.filter((d) => d.status === 'BELOW' || d.status === 'CRITICAL').length;
    const above = data.filter((d) => d.status === 'ABOVE').length;
    const capped = data.filter((d) => d.is_capped).length;
    return { total, below, above, capped };
  }, [data]);

  const handleSave = async () => {
    if (editedData.size === 0) {
      toast.error('No changes to save');
      return;
    }

    try {
      setSaving(true);
      const items = Array.from(editedData.entries()).map(([rm_id, safety_stock_qty]) => ({
        rm_id,
        safety_stock_qty,
      }));
      await planningApi.saveSafetyStock({ items });
      toast.success(`Updated ${items.length} safety stock value${items.length !== 1 ? 's' : ''}`);
      loadData();
    } catch {
      toast.error('Failed to save safety stock values');
    } finally {
      setSaving(false);
    }
  };

  const handleEditCommit = (params: any) => {
    const newValue = Number(params.value);
    if (isNaN(newValue) || newValue < 0) {
      toast.error('Please enter a valid non-negative number');
      return;
    }
    setEditedData((prev) => {
      const newMap = new Map(prev);
      newMap.set(params.id as number, newValue);
      return newMap;
    });
  };

  const dataWithEdits = useMemo(() => {
    return data.map((row) => ({
      ...row,
      final_safety_stock: editedData.has(row.rm_id) ? editedData.get(row.rm_id)! : row.final_safety_stock,
    }));
  }, [data, editedData]);

  const columns: GridColDef[] = [
    { field: 'rm_name', headerName: 'RM Name', flex: 1.3, minWidth: 150 },
    { field: 'category', headerName: 'Category', flex: 0.8, minWidth: 100 },
    { field: 'unit_of_measure', headerName: 'UoM', flex: 0.5, minWidth: 60 },
    {
      field: 'is_perishable',
      headerName: 'Perishable',
      flex: 0.7,
      minWidth: 90,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          label={params.value ? 'Yes' : 'No'}
          size="small"
          color={params.value ? 'warning' : 'default'}
          sx={{ fontWeight: 600, fontSize: '0.7rem' }}
        />
      ),
    },
    {
      field: 'avg_weekly_usage',
      headerName: 'Avg Weekly Usage',
      flex: 0.9,
      minWidth: 110,
      type: 'number',
      valueFormatter: (value: number) => Number(value).toFixed(1),
    },
    {
      field: 'cv',
      headerName: 'CV',
      flex: 0.6,
      minWidth: 70,
      type: 'number',
      valueFormatter: (value: number) => Number(value).toFixed(2),
    },
    {
      field: 'cv_flag',
      headerName: 'CV Flag',
      flex: 0.7,
      minWidth: 90,
      renderCell: (params: GridRenderCellParams) => {
        const cv = params.row.cv as number;
        const flag = cv > 0.25 ? 'HIGH' : 'NORMAL';
        return <StatusChip status={flag === 'HIGH' ? 'CRITICAL' : 'OK'} label={flag} />;
      },
    },
    {
      field: 'lead_time_days',
      headerName: 'Lead Time',
      flex: 0.7,
      minWidth: 90,
      type: 'number',
      valueFormatter: (value: number) => `${value} days`,
    },
    {
      field: 'service_level_pct',
      headerName: 'Service Level',
      flex: 0.8,
      minWidth: 100,
    },
    {
      field: 'calculated_safety_stock',
      headerName: 'Calculated SS',
      flex: 0.9,
      minWidth: 110,
      type: 'number',
      valueFormatter: (value: number) => Number(value).toFixed(2),
    },
    {
      field: 'perishable_cap',
      headerName: 'Perishable Cap',
      flex: 0.9,
      minWidth: 110,
      type: 'number',
      valueFormatter: (value: number | null) => (value != null ? Number(value).toFixed(2) : '-'),
    },
    {
      field: 'final_safety_stock',
      headerName: 'Final SS',
      flex: 0.8,
      minWidth: 90,
      type: 'number',
      editable: true,
      renderCell: (params: GridRenderCellParams) => {
        const isEdited = editedData.has(params.row.rm_id);
        return (
          <Box sx={{ fontWeight: isEdited ? 700 : 400, color: isEdited ? 'primary.main' : 'inherit' }}>
            {Number(params.value).toFixed(2)}
          </Box>
        );
      },
    },
    {
      field: 'is_capped',
      headerName: 'Capped',
      flex: 0.6,
      minWidth: 70,
      renderCell: (params: GridRenderCellParams) =>
        params.value ? <Warning fontSize="small" color="warning" /> : null,
    },
    {
      field: 'equivalent_buffer_pct',
      headerName: 'Buffer %',
      flex: 0.7,
      minWidth: 100,
      type: 'number',
      valueFormatter: (value: number) => `${Number(value).toFixed(0)}%`,
    },
    {
      field: 'current_soh',
      headerName: 'Current SOH',
      flex: 0.8,
      minWidth: 100,
      type: 'number',
      valueFormatter: (value: number) => Number(value).toFixed(2),
    },
    {
      field: 'gap',
      headerName: 'Gap',
      flex: 0.7,
      minWidth: 80,
      type: 'number',
      renderCell: (params: GridRenderCellParams) => {
        const gap = params.value as number;
        const color = gap < 0 ? 'error.main' : 'success.main';
        return (
          <Typography variant="body2" sx={{ color, fontWeight: 600 }}>
            {Number(gap).toFixed(2)}
          </Typography>
        );
      },
    },
    {
      field: 'status',
      headerName: 'Status',
      flex: 0.7,
      minWidth: 90,
      renderCell: (params: GridRenderCellParams) => <StatusChip status={params.value as string} />,
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Safety Stock Review"
        subtitle="Review and adjust safety stock levels based on demand variability and lead times."
        breadcrumbs={[{ label: 'Planning', href: '/dashboard' }, { label: 'Safety Stock' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <Button
            variant="contained"
            size="small"
            startIcon={<Save />}
            onClick={handleSave}
            disabled={saving || editedData.size === 0}
          >
            {saving ? 'Saving...' : `Save Safety Stocks${editedData.size > 0 ? ` (${editedData.size})` : ''}`}
          </Button>
        }
      />

      {error && (
        <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {[
          { title: 'TOTAL RMs', value: stats.total, icon: Shield, color: 'primary' as const, sub: 'All materials' },
          { title: 'BELOW SS', value: stats.below, icon: ErrorIcon, color: 'error' as const, sub: 'Need replenishment' },
          { title: 'ABOVE SS', value: stats.above, icon: CheckCircle, color: 'success' as const, sub: 'Well stocked' },
          { title: 'CAPPED BY SHELF LIFE', value: stats.capped, icon: Warning, color: 'warning' as const, sub: 'Perishable limit' },
        ].map((c) => (
          <Grid item xs={12} sm={6} md={3} key={c.title}>
            {loading ? (
              <StatCardSkeleton />
            ) : (
              <StatCard title={c.title} value={c.value} icon={c.icon} color={c.color} subtitle={c.sub} />
            )}
          </Grid>
        ))}
      </Grid>

      <Box sx={{ height: 600, width: '100%' }}>
        <DataGrid
          rows={dataWithEdits}
          columns={columns}
          loading={loading}
          getRowId={(row) => row.rm_id}
          pageSizeOptions={[10, 25, 50]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
            sorting: { sortModel: [{ field: 'status', sort: 'desc' }] },
          }}
          disableRowSelectionOnClick
          processRowUpdate={(newRow, oldRow) => {
            handleEditCommit({ id: newRow.rm_id, value: newRow.final_safety_stock });
            return newRow;
          }}
          onProcessRowUpdateError={(error) => {
            console.error('Row update error:', error);
            toast.error('Failed to update row');
          }}
          getRowClassName={(params) => {
            const status = params.row.status as string;
            if (status === 'CRITICAL') return 'row-critical';
            if (status === 'BELOW') return 'row-below';
            if (status === 'ABOVE') return 'row-above';
            return '';
          }}
          sx={{
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'divider',
            '& .row-critical': {
              bgcolor: '#FFEBEE',
            },
            '& .row-below': {
              bgcolor: '#FFF3E0',
            },
            '& .row-above': {
              bgcolor: '#E8F5E9',
            },
          }}
        />
      </Box>
    </Box>
  );
}
