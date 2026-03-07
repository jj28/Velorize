'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box,
  Alert,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import { DataGrid, GridColDef, GridActionsCellItem } from '@mui/x-data-grid';
import { Add, Edit, Delete } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, FormDialog, ConfirmDialog } from '@/components/common';
import { aopTargetsApi, finishedGoodsApi } from '../../lib/api/apiClient';
import type { AOPTarget, FinishedGood } from '@/types/planning';
import toast from 'react-hot-toast';

const PERIOD_TYPES = ['monthly', 'quarterly', 'annual'];
const FISCAL_YEARS = [2024, 2025, 2026, 2027];

interface AOPFormData {
  fg_id: number | '';
  category: string;
  period_type: string;
  period_start: string;
  period_end: string;
  target_qty: string;
  target_revenue: string;
  target_cogs: string;
  target_margin_pct: string;
  fiscal_year: number | '';
  notes: string;
}

const emptyForm: AOPFormData = {
  fg_id: '',
  category: '',
  period_type: 'monthly',
  period_start: '',
  period_end: '',
  target_qty: '',
  target_revenue: '',
  target_cogs: '',
  target_margin_pct: '',
  fiscal_year: new Date().getFullYear(),
  notes: '',
};

export default function AOPTargetsPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<AOPTarget[]>([]);
  const [products, setProducts] = useState<FinishedGood[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterYear, setFilterYear] = useState<number | ''>(new Date().getFullYear());
  const [filterProduct, setFilterProduct] = useState<number | ''>('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<AOPFormData>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params: { fg_id?: number; fiscal_year?: number } = {};
      if (filterYear) params.fiscal_year = filterYear;
      if (filterProduct) params.fg_id = filterProduct;
      const [aopResult, productsResult] = await Promise.all([
        aopTargetsApi.list(params),
        products.length > 0 ? Promise.resolve(products) : finishedGoodsApi.list(),
      ]);
      setData(aopResult);
      if (products.length === 0) setProducts(productsResult);
    } catch {
      setError('Failed to load AOP targets.');
    } finally {
      setLoading(false);
    }
  }, [filterYear, filterProduct, products]);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const productMap = useMemo(() => {
    const map: Record<number, string> = {};
    products.forEach((p) => { map[p.id] = p.fg_name; });
    return map;
  }, [products]);

  const handleAdd = () => {
    setEditId(null);
    setForm({ ...emptyForm, fiscal_year: filterYear || new Date().getFullYear() });
    setDialogOpen(true);
  };

  const handleEdit = (row: AOPTarget) => {
    setEditId(row.id);
    setForm({
      fg_id: row.fg_id || '',
      category: row.category || '',
      period_type: row.period_type,
      period_start: row.period_start,
      period_end: row.period_end,
      target_qty: String(row.target_qty),
      target_revenue: String(row.target_revenue),
      target_cogs: row.target_cogs != null ? String(row.target_cogs) : '',
      target_margin_pct: row.target_margin_pct != null ? String(row.target_margin_pct) : '',
      fiscal_year: row.fiscal_year,
      notes: row.notes || '',
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.period_start || !form.period_end || !form.target_qty || !form.target_revenue || !form.fiscal_year) {
      toast.error('Please fill in required fields');
      return;
    }
    const payload = {
      fg_id: form.fg_id || null,
      category: form.category || null,
      period_type: form.period_type,
      period_start: form.period_start,
      period_end: form.period_end,
      target_qty: Number(form.target_qty),
      target_revenue: Number(form.target_revenue),
      target_cogs: form.target_cogs ? Number(form.target_cogs) : null,
      target_margin_pct: form.target_margin_pct ? Number(form.target_margin_pct) : null,
      fiscal_year: Number(form.fiscal_year),
      notes: form.notes || null,
    };
    try {
      setSaving(true);
      if (editId) {
        await aopTargetsApi.update(editId, payload);
        toast.success('AOP target updated');
      } else {
        await aopTargetsApi.create(payload);
        toast.success('AOP target created');
      }
      setDialogOpen(false);
      loadData();
    } catch {
      toast.error('Failed to save AOP target');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await aopTargetsApi.delete(deleteTarget);
      toast.success('AOP target deleted');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Failed to delete AOP target');
    }
  };

  const columns: GridColDef[] = [
    {
      field: 'fg_id',
      headerName: 'Product',
      flex: 1.3,
      minWidth: 150,
      valueGetter: (v: number | null) => v ? (productMap[v] || `#${v}`) : 'All Products',
    },
    { field: 'fiscal_year', headerName: 'Year', flex: 0.5, minWidth: 70, type: 'number' },
    { field: 'period_type', headerName: 'Period', flex: 0.7, minWidth: 90 },
    {
      field: 'period_start',
      headerName: 'Start',
      flex: 0.8,
      minWidth: 100,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(),
    },
    {
      field: 'period_end',
      headerName: 'End',
      flex: 0.8,
      minWidth: 100,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(),
    },
    {
      field: 'target_qty',
      headerName: 'Target Qty',
      flex: 0.7,
      minWidth: 90,
      type: 'number',
      valueFormatter: (v: number) => Number(v).toLocaleString(),
    },
    {
      field: 'target_revenue',
      headerName: 'Target Revenue',
      flex: 0.9,
      minWidth: 120,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
    },
    {
      field: 'target_margin_pct',
      headerName: 'Margin %',
      flex: 0.6,
      minWidth: 80,
      type: 'number',
      valueFormatter: (v: number | null) => v != null ? `${Number(v).toFixed(1)}%` : '-',
    },
    {
      field: 'actions',
      type: 'actions',
      headerName: '',
      width: 80,
      getActions: (params) => [
        <GridActionsCellItem key="edit" icon={<Edit />} label="Edit" onClick={() => handleEdit(params.row)} />,
        <GridActionsCellItem key="delete" icon={<Delete />} label="Delete" onClick={() => setDeleteTarget(params.row.id)} />,
      ],
    },
  ];

  return (
    <Box>
      <PageHeader
        title="AOP Targets"
        subtitle="Manage Annual Operating Plan targets by product and period."
        breadcrumbs={[{ label: 'Master Data', href: '/dashboard' }, { label: 'AOP Targets' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <>
            <FormControl size="small" sx={{ minWidth: 120 }}>
              <InputLabel>Year</InputLabel>
              <Select value={filterYear} label="Year" onChange={(e) => setFilterYear(e.target.value as number | '')}>
                <MenuItem value="">All</MenuItem>
                {FISCAL_YEARS.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel>Product</InputLabel>
              <Select value={filterProduct} label="Product" onChange={(e) => setFilterProduct(e.target.value as number | '')}>
                <MenuItem value="">All Products</MenuItem>
                {products.map((p) => <MenuItem key={p.id} value={p.id}>{p.fg_name}</MenuItem>)}
              </Select>
            </FormControl>
            <Button variant="contained" size="small" startIcon={<Add />} onClick={handleAdd}>
              Add Target
            </Button>
          </>
        }
      />

      {error && <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>{error}</Alert>}

      <Box sx={{ height: 550, width: '100%' }}>
        <DataGrid
          rows={data}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
            sorting: { sortModel: [{ field: 'period_start', sort: 'asc' }] },
          }}
          disableRowSelectionOnClick
          sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
        />
      </Box>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSave}
        title={editId ? 'Edit AOP Target' : 'Add AOP Target'}
        loading={saving}
        submitLabel={editId ? 'Update' : 'Create'}
      >
        <FormControl fullWidth>
          <InputLabel>Product (optional)</InputLabel>
          <Select value={form.fg_id} label="Product (optional)" onChange={(e) => setForm({ ...form, fg_id: e.target.value as number | '' })}>
            <MenuItem value="">All Products (category-level)</MenuItem>
            {products.map((p) => <MenuItem key={p.id} value={p.id}>{p.fg_name} ({p.fg_sku})</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="Category (optional)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} fullWidth helperText="E.g., Poke Bowl, Smoothie Bowl" />
        <Box sx={{ display: 'flex', gap: 2 }}>
          <FormControl fullWidth required>
            <InputLabel>Period Type</InputLabel>
            <Select value={form.period_type} label="Period Type" onChange={(e) => setForm({ ...form, period_type: e.target.value })}>
              {PERIOD_TYPES.map((t) => <MenuItem key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl fullWidth required>
            <InputLabel>Fiscal Year</InputLabel>
            <Select value={form.fiscal_year} label="Fiscal Year" onChange={(e) => setForm({ ...form, fiscal_year: e.target.value as number })}>
              {FISCAL_YEARS.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
            </Select>
          </FormControl>
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <TextField label="Period Start" type="date" value={form.period_start} onChange={(e) => setForm({ ...form, period_start: e.target.value })} required fullWidth InputLabelProps={{ shrink: true }} />
          <TextField label="Period End" type="date" value={form.period_end} onChange={(e) => setForm({ ...form, period_end: e.target.value })} required fullWidth InputLabelProps={{ shrink: true }} />
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <TextField label="Target Qty" type="number" value={form.target_qty} onChange={(e) => setForm({ ...form, target_qty: e.target.value })} required fullWidth inputProps={{ min: 0 }} />
          <TextField label="Target Revenue (RM)" type="number" value={form.target_revenue} onChange={(e) => setForm({ ...form, target_revenue: e.target.value })} required fullWidth inputProps={{ min: 0, step: 0.01 }} />
        </Box>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <TextField label="Target COGS (RM)" type="number" value={form.target_cogs} onChange={(e) => setForm({ ...form, target_cogs: e.target.value })} fullWidth inputProps={{ min: 0, step: 0.01 }} />
          <TextField label="Target Margin %" type="number" value={form.target_margin_pct} onChange={(e) => setForm({ ...form, target_margin_pct: e.target.value })} fullWidth inputProps={{ min: 0, max: 100, step: 0.1 }} />
        </Box>
        <TextField label="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} fullWidth multiline rows={2} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete AOP Target"
        message="Are you sure you want to delete this AOP target? This action cannot be undone."
        confirmColor="error"
        confirmLabel="Delete"
      />
    </Box>
  );
}
