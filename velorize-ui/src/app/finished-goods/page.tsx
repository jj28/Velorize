'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Alert,
  Button,
  IconButton,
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
import { finishedGoodsApi } from '../../lib/api/apiClient';
import type { FinishedGood } from '@/types/planning';
import toast from 'react-hot-toast';

const CATEGORIES = ['Signature', 'Vegetarian', 'Seasonal'];

interface FormData {
  fg_name: string;
  fg_sku: string;
  category: string;
  size: string;
  selling_price: string;
  is_active: boolean;
}

const emptyForm: FormData = {
  fg_name: '',
  fg_sku: '',
  category: 'Signature',
  size: 'Regular',
  selling_price: '',
  is_active: true,
};

export default function FinishedGoodsPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<FinishedGood[]>([]);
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
      setData(await finishedGoodsApi.list(params));
    } catch {
      setError('Failed to load finished goods.');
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

  const handleEdit = (row: FinishedGood) => {
    setEditingId(row.id);
    setForm({
      fg_name: row.fg_name,
      fg_sku: row.fg_sku,
      category: row.category,
      size: row.size,
      selling_price: String(row.selling_price),
      is_active: row.is_active,
    });
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await finishedGoodsApi.delete(deleteTarget);
      toast.success('Product deleted');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Failed to delete product');
    }
  };

  const handleSave = async () => {
    if (!form.fg_name || !form.fg_sku || !form.selling_price) {
      toast.error('Please fill in all required fields');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        fg_name: form.fg_name,
        fg_sku: form.fg_sku,
        category: form.category,
        size: form.size,
        selling_price: Number(form.selling_price),
        is_active: form.is_active,
      };
      if (editingId) {
        await finishedGoodsApi.update(editingId, payload);
        toast.success('Product updated');
      } else {
        await finishedGoodsApi.create(payload);
        toast.success('Product created');
      }
      setDialogOpen(false);
      loadData();
    } catch {
      toast.error(editingId ? 'Failed to update product' : 'Failed to create product');
    } finally {
      setSaving(false);
    }
  };

  const columns: GridColDef[] = [
    { field: 'fg_sku', headerName: 'SKU', flex: 0.7, minWidth: 90 },
    { field: 'fg_name', headerName: 'Name', flex: 1.5, minWidth: 180 },
    { field: 'category', headerName: 'Category', flex: 0.8, minWidth: 100 },
    { field: 'size', headerName: 'Size', flex: 0.6, minWidth: 80 },
    {
      field: 'selling_price',
      headerName: 'Selling Price',
      flex: 0.9,
      minWidth: 110,
      type: 'number',
      valueFormatter: (v: number) => `RM ${Number(v).toFixed(2)}`,
    },
    {
      field: 'is_active',
      headerName: 'Status',
      flex: 0.7,
      minWidth: 90,
      renderCell: (params) => <StatusChip status={params.value ? 'active' : 'inactive'} />,
    },
    {
      field: 'actions',
      headerName: 'Actions',
      flex: 0.8,
      minWidth: 100,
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
        {CATEGORIES.map((cat) => (
          <MenuItem key={cat} value={cat}>{cat}</MenuItem>
        ))}
      </Select>
    </FormControl>
  );

  return (
    <Box>
      <PageHeader
        title="Finished Goods"
        subtitle="Manage your product catalog — poke bowls and menu items."
        breadcrumbs={[{ label: 'Master Data', href: '/dashboard' }, { label: 'Finished Goods' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <>
            {categoryFilterEl}
            <Button variant="contained" size="small" startIcon={<Add />} onClick={handleAdd}>
              Add Product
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
            sorting: { sortModel: [{ field: 'fg_name', sort: 'asc' }] },
          }}
          disableRowSelectionOnClick
          sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
        />
      </Box>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSave}
        title={editingId ? 'Edit Product' : 'Add Product'}
        loading={saving}
      >
        <TextField label="Product Name" value={form.fg_name} onChange={(e) => setForm({ ...form, fg_name: e.target.value })} required fullWidth />
        <TextField label="SKU" value={form.fg_sku} onChange={(e) => setForm({ ...form, fg_sku: e.target.value })} required fullWidth />
        <FormControl fullWidth>
          <InputLabel>Category</InputLabel>
          <Select value={form.category} label="Category" onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((cat) => <MenuItem key={cat} value={cat}>{cat}</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="Size" value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} fullWidth />
        <TextField
          label="Selling Price (RM)"
          value={form.selling_price}
          onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
          required
          type="number"
          inputProps={{ min: 0, step: 0.01 }}
          fullWidth
        />
        <FormControlLabel
          control={<Switch checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />}
          label="Active"
        />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Product"
        message="Are you sure you want to delete this product? This action cannot be undone."
        confirmColor="error"
      />
    </Box>
  );
}
