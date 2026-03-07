'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Alert,
  Button,
  IconButton,
  Chip,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { Add, Edit, Delete } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatusChip, FormDialog, ConfirmDialog } from '@/components/common';
import { rawMaterialsApi } from '../../lib/api/apiClient';
import type { RawMaterial } from '@/types/planning';
import toast from 'react-hot-toast';

const CATEGORIES = ['Protein', 'Base', 'Topping', 'Sauce', 'Garnish', 'Packaging'];
const STORAGE_TYPES = ['Chilled', 'Frozen', 'Dry', 'Ambient'];
const UOMS = ['kg', 'liters', 'pcs'];

const storageColor: Record<string, string> = {
  Chilled: '#2196F3',
  Frozen: '#00BCD4',
  Dry: '#FF9800',
  Ambient: '#9E9E9E',
};

interface FormData {
  rm_name: string;
  rm_sku: string;
  category: string;
  sub_category: string;
  unit_of_measure: string;
  is_perishable: boolean;
  default_shelf_life_months: string;
  storage_type: string;
  is_active: boolean;
}

const emptyForm: FormData = {
  rm_name: '',
  rm_sku: '',
  category: 'Protein',
  sub_category: '',
  unit_of_measure: 'kg',
  is_perishable: true,
  default_shelf_life_months: '',
  storage_type: 'Chilled',
  is_active: true,
};

export default function RawMaterialsPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<RawMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params: { category?: string } = {};
      if (categoryFilter) params.category = categoryFilter;
      setData(await rawMaterialsApi.list(params));
    } catch {
      setError('Failed to load raw materials.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const handleAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const handleEdit = (row: RawMaterial) => {
    setEditingId(row.id);
    setForm({
      rm_name: row.rm_name,
      rm_sku: row.rm_sku,
      category: row.category,
      sub_category: row.sub_category || '',
      unit_of_measure: row.unit_of_measure,
      is_perishable: row.is_perishable,
      default_shelf_life_months: row.default_shelf_life_months != null ? String(row.default_shelf_life_months) : '',
      storage_type: row.storage_type,
      is_active: row.is_active,
    });
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await rawMaterialsApi.delete(deleteTarget);
      toast.success('Material deleted');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Failed to delete material');
    }
  };

  const handleSave = async () => {
    if (!form.rm_name || !form.rm_sku) {
      toast.error('Please fill in all required fields');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        rm_name: form.rm_name,
        rm_sku: form.rm_sku,
        category: form.category,
        sub_category: form.sub_category || null,
        unit_of_measure: form.unit_of_measure,
        is_perishable: form.is_perishable,
        default_shelf_life_months: form.default_shelf_life_months ? Number(form.default_shelf_life_months) : null,
        storage_type: form.storage_type,
        is_active: form.is_active,
      };
      if (editingId) {
        await rawMaterialsApi.update(editingId, payload);
        toast.success('Material updated');
      } else {
        await rawMaterialsApi.create(payload);
        toast.success('Material created');
      }
      setDialogOpen(false);
      loadData();
    } catch {
      toast.error(editingId ? 'Failed to update material' : 'Failed to create material');
    } finally {
      setSaving(false);
    }
  };

  const columns: GridColDef[] = [
    { field: 'rm_sku', headerName: 'SKU', flex: 0.7, minWidth: 90 },
    { field: 'rm_name', headerName: 'Name', flex: 1.3, minWidth: 150 },
    { field: 'category', headerName: 'Category', flex: 0.8, minWidth: 100 },
    { field: 'sub_category', headerName: 'Sub-Cat', flex: 0.8, minWidth: 120, valueFormatter: (v: string | null) => v || '-' },
    { field: 'unit_of_measure', headerName: 'UoM', flex: 0.5, minWidth: 80 },
    {
      field: 'is_perishable',
      headerName: 'Perishable',
      flex: 0.7,
      minWidth: 90,
      renderCell: (params) => <StatusChip status={params.value ? 'CRITICAL' : 'OK'} label={params.value ? 'Yes' : 'No'} />,
    },
    {
      field: 'default_shelf_life_months',
      headerName: 'Shelf Life',
      flex: 0.7,
      minWidth: 90,
      valueFormatter: (v: number | null) => (v != null ? `${v} mo` : '-'),
    },
    {
      field: 'storage_type',
      headerName: 'Storage',
      flex: 0.7,
      minWidth: 90,
      renderCell: (params) => (
        <Chip label={params.value} size="small" sx={{ bgcolor: storageColor[params.value as string] || '#9E9E9E', color: '#fff', fontWeight: 600, fontSize: '0.75rem' }} />
      ),
    },
    {
      field: 'is_active',
      headerName: 'Status',
      flex: 0.6,
      minWidth: 80,
      renderCell: (params) => <StatusChip status={params.value ? 'active' : 'inactive'} />,
    },
    {
      field: 'actions',
      headerName: 'Actions',
      flex: 0.7,
      minWidth: 90,
      sortable: false,
      filterable: false,
      renderCell: (params) => (
        <Box>
          <IconButton size="small" onClick={() => handleEdit(params.row)}>
            <Edit fontSize="small" />
          </IconButton>
          <IconButton size="small" color="error" onClick={() => setDeleteTarget(params.row.id)}>
            <Delete fontSize="small" />
          </IconButton>
        </Box>
      ),
    },
  ];

  const categoryFilterEl = (
    <FormControl size="small" sx={{ minWidth: 160 }}>
      <InputLabel>Category</InputLabel>
      <Select value={categoryFilter} label="Category" onChange={(e) => setCategoryFilter(e.target.value)}>
        <MenuItem value="">All Categories</MenuItem>
        {CATEGORIES.map((cat) => <MenuItem key={cat} value={cat}>{cat}</MenuItem>)}
      </Select>
    </FormControl>
  );

  return (
    <Box>
      <PageHeader
        title="Raw Materials"
        subtitle="Manage ingredients, packaging, and other raw materials."
        breadcrumbs={[{ label: 'Master Data', href: '/dashboard' }, { label: 'Raw Materials' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <>
            {categoryFilterEl}
            <Button variant="contained" size="small" startIcon={<Add />} onClick={handleAdd}>
              Add Material
            </Button>
          </>
        }
      />

      {error && (
        <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      <Box sx={{ height: 550, width: '100%' }}>
        <DataGrid
          rows={data}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
            sorting: { sortModel: [{ field: 'rm_name', sort: 'asc' }] },
          }}
          disableRowSelectionOnClick
          sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
        />
      </Box>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSave}
        title={editingId ? 'Edit Material' : 'Add Material'}
        loading={saving}
      >
        <TextField label="Material Name" value={form.rm_name} onChange={(e) => setForm({ ...form, rm_name: e.target.value })} required fullWidth />
        <TextField label="SKU" value={form.rm_sku} onChange={(e) => setForm({ ...form, rm_sku: e.target.value })} required fullWidth />
        <FormControl fullWidth>
          <InputLabel>Category</InputLabel>
          <Select value={form.category} label="Category" onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((cat) => <MenuItem key={cat} value={cat}>{cat}</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="Sub-Category (optional)" value={form.sub_category} onChange={(e) => setForm({ ...form, sub_category: e.target.value })} fullWidth />
        <FormControl fullWidth>
          <InputLabel>Unit of Measure</InputLabel>
          <Select value={form.unit_of_measure} label="Unit of Measure" onChange={(e) => setForm({ ...form, unit_of_measure: e.target.value })}>
            {UOMS.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
          </Select>
        </FormControl>
        <FormControlLabel
          control={<Switch checked={form.is_perishable} onChange={(e) => setForm({ ...form, is_perishable: e.target.checked })} />}
          label="Perishable"
        />
        <TextField
          label="Shelf Life (months)"
          value={form.default_shelf_life_months}
          onChange={(e) => setForm({ ...form, default_shelf_life_months: e.target.value })}
          type="number"
          inputProps={{ min: 0 }}
          fullWidth
        />
        <FormControl fullWidth>
          <InputLabel>Storage Type</InputLabel>
          <Select value={form.storage_type} label="Storage Type" onChange={(e) => setForm({ ...form, storage_type: e.target.value })}>
            {STORAGE_TYPES.map((st) => <MenuItem key={st} value={st}>{st}</MenuItem>)}
          </Select>
        </FormControl>
        <FormControlLabel
          control={<Switch checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />}
          label="Active"
        />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Material"
        message="Are you sure you want to delete this material? This action cannot be undone."
        confirmColor="error"
      />
    </Box>
  );
}
