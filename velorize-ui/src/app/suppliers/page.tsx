'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Alert,
  Button,
  IconButton,
  TextField,
  Switch,
  FormControlLabel,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { Add, Edit, Delete } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatusChip, FormDialog, ConfirmDialog } from '@/components/common';
import { suppliersApi } from '../../lib/api/apiClient';
import type { Supplier } from '@/types/planning';
import toast from 'react-hot-toast';

interface FormData {
  supplier_code: string;
  supplier_name: string;
  contact_person: string;
  phone: string;
  email: string;
  payment_terms: string;
  delivery_days: string;
  is_active: boolean;
  notes: string;
}

const emptyForm: FormData = {
  supplier_code: '',
  supplier_name: '',
  contact_person: '',
  phone: '',
  email: '',
  payment_terms: '',
  delivery_days: '',
  is_active: true,
  notes: '',
};

export default function SuppliersPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      setData(await suppliersApi.list());
    } catch {
      setError('Failed to load suppliers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const handleAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const handleEdit = (row: Supplier) => {
    setEditingId(row.id);
    setForm({
      supplier_code: row.supplier_code,
      supplier_name: row.supplier_name,
      contact_person: row.contact_person || '',
      phone: row.phone || '',
      email: row.email || '',
      payment_terms: row.payment_terms || '',
      delivery_days: row.delivery_days || '',
      is_active: row.is_active,
      notes: row.notes || '',
    });
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await suppliersApi.delete(deleteTarget);
      toast.success('Supplier deleted');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Failed to delete supplier');
    }
  };

  const handleSave = async () => {
    if (!form.supplier_code || !form.supplier_name) {
      toast.error('Please fill in required fields');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        supplier_code: form.supplier_code,
        supplier_name: form.supplier_name,
        contact_person: form.contact_person || null,
        phone: form.phone || null,
        email: form.email || null,
        payment_terms: form.payment_terms || null,
        delivery_days: form.delivery_days || null,
        is_active: form.is_active,
        notes: form.notes || null,
      };
      if (editingId) {
        await suppliersApi.update(editingId, payload);
        toast.success('Supplier updated');
      } else {
        await suppliersApi.create(payload);
        toast.success('Supplier created');
      }
      setDialogOpen(false);
      loadData();
    } catch {
      toast.error(editingId ? 'Failed to update supplier' : 'Failed to create supplier');
    } finally {
      setSaving(false);
    }
  };

  const columns: GridColDef[] = [
    { field: 'supplier_code', headerName: 'Code', flex: 0.7, minWidth: 90 },
    { field: 'supplier_name', headerName: 'Name', flex: 1.5, minWidth: 180 },
    { field: 'contact_person', headerName: 'Contact', flex: 1, minWidth: 120, valueFormatter: (v: string | null) => v || '-' },
    { field: 'phone', headerName: 'Phone', flex: 0.9, minWidth: 120, valueFormatter: (v: string | null) => v || '-' },
    { field: 'email', headerName: 'Email', flex: 1.2, minWidth: 200, valueFormatter: (v: string | null) => v || '-' },
    { field: 'payment_terms', headerName: 'Payment', flex: 0.8, minWidth: 100, valueFormatter: (v: string | null) => v || '-' },
    { field: 'delivery_days', headerName: 'Delivery', flex: 0.7, minWidth: 90, valueFormatter: (v: string | null) => v || '-' },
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

  return (
    <Box>
      <PageHeader
        title="Suppliers"
        subtitle="Manage supplier relationships, contacts, and delivery terms."
        breadcrumbs={[{ label: 'Master Data', href: '/dashboard' }, { label: 'Suppliers' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <Button variant="contained" size="small" startIcon={<Add />} onClick={handleAdd}>
            Add Supplier
          </Button>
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
            sorting: { sortModel: [{ field: 'supplier_name', sort: 'asc' }] },
          }}
          disableRowSelectionOnClick
          sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
        />
      </Box>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSave}
        title={editingId ? 'Edit Supplier' : 'Add Supplier'}
        loading={saving}
      >
        <TextField label="Supplier Code" value={form.supplier_code} onChange={(e) => setForm({ ...form, supplier_code: e.target.value })} required fullWidth />
        <TextField label="Supplier Name" value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} required fullWidth />
        <TextField label="Contact Person" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} fullWidth />
        <TextField label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} fullWidth />
        <TextField label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} fullWidth />
        <TextField label="Payment Terms" value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} fullWidth />
        <TextField label="Delivery Days" value={form.delivery_days} onChange={(e) => setForm({ ...form, delivery_days: e.target.value })} fullWidth />
        <TextField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} fullWidth multiline rows={2} />
        <FormControlLabel
          control={<Switch checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />}
          label="Active"
        />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Supplier"
        message="Are you sure you want to delete this supplier? This action cannot be undone."
        confirmColor="error"
      />
    </Box>
  );
}
