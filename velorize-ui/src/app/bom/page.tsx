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
  Typography,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { Add, Edit, Delete } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, FormDialog, ConfirmDialog } from '@/components/common';
import { bomApi, finishedGoodsApi, rawMaterialsApi } from '../../lib/api/apiClient';
import type { BOMLine, FinishedGood, RawMaterial } from '@/types/planning';
import toast from 'react-hot-toast';

interface FormData {
  fg_id: string;
  rm_id: string;
  quantity_per_unit: string;
  yield_factor: string;
  is_optional: boolean;
  notes: string;
}

const emptyForm: FormData = {
  fg_id: '',
  rm_id: '',
  quantity_per_unit: '',
  yield_factor: '1.00',
  is_optional: false,
  notes: '',
};

export default function BOMPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<BOMLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fgFilter, setFgFilter] = useState<string>('');

  const [fgList, setFgList] = useState<FinishedGood[]>([]);
  const [rmList, setRmList] = useState<RawMaterial[]>([]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadLookups = useCallback(async () => {
    try {
      const [fgs, rms] = await Promise.all([finishedGoodsApi.list(), rawMaterialsApi.list()]);
      setFgList(fgs);
      setRmList(rms);
    } catch {
      // Silent — lookups are non-critical for initial render
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadLookups();
  }, [isAuthenticated, loadLookups]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params: { fg_id?: number } = {};
      if (fgFilter) params.fg_id = Number(fgFilter);
      setData(await bomApi.list(params));
    } catch {
      setError('Failed to load BOM data.');
    } finally {
      setLoading(false);
    }
  }, [fgFilter]);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const fgMap = new Map(fgList.map((f) => [f.id, f.fg_name]));
  const rmMap = new Map(rmList.map((r) => [r.id, r.rm_name]));
  const rmUomMap = new Map(rmList.map((r) => [r.id, r.unit_of_measure]));

  const handleAdd = () => {
    setEditingId(null);
    setForm({ ...emptyForm, fg_id: fgFilter || '' });
    setDialogOpen(true);
  };

  const handleEdit = (row: BOMLine) => {
    setEditingId(row.id);
    setForm({
      fg_id: String(row.fg_id),
      rm_id: String(row.rm_id),
      quantity_per_unit: String(row.quantity_per_unit),
      yield_factor: String(row.yield_factor),
      is_optional: row.is_optional,
      notes: row.notes || '',
    });
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await bomApi.delete(deleteTarget);
      toast.success('BOM line deleted');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Failed to delete BOM line');
    }
  };

  const handleSave = async () => {
    if (!form.fg_id || !form.rm_id || !form.quantity_per_unit) {
      toast.error('Please fill in all required fields');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        fg_id: Number(form.fg_id),
        rm_id: Number(form.rm_id),
        quantity_per_unit: Number(form.quantity_per_unit),
        yield_factor: Number(form.yield_factor),
        is_optional: form.is_optional,
        effective_from: new Date().toISOString().slice(0, 10),
        notes: form.notes || null,
      };
      if (editingId) {
        await bomApi.update(editingId, payload);
        toast.success('BOM line updated');
      } else {
        await bomApi.create(payload);
        toast.success('BOM line created');
      }
      setDialogOpen(false);
      loadData();
    } catch {
      toast.error(editingId ? 'Failed to update BOM line' : 'Failed to create BOM line');
    } finally {
      setSaving(false);
    }
  };

  const columns: GridColDef[] = [
    {
      field: 'fg_id',
      headerName: 'Finished Good',
      flex: 1.3,
      minWidth: 160,
      valueGetter: (v: number) => fgMap.get(v) || `FG #${v}`,
    },
    {
      field: 'rm_id',
      headerName: 'Raw Material',
      flex: 1.3,
      minWidth: 160,
      valueGetter: (v: number) => rmMap.get(v) || `RM #${v}`,
    },
    {
      field: 'quantity_per_unit',
      headerName: 'Net Qty',
      flex: 0.9,
      minWidth: 110,
      renderCell: (params) => {
        const qty = Number(params.value);
        const rmId = params.row.rm_id;
        const uom = rmUomMap.get(rmId) || '';
        return `${qty.toFixed(4)} ${uom}`;
      },
    },
    {
      field: 'gross_quantity',
      headerName: 'Gross Qty',
      flex: 0.9,
      minWidth: 110,
      renderCell: (params) => {
        const netQty = Number(params.row.quantity_per_unit);
        const yieldFactor = Number(params.row.yield_factor);
        const grossQty = netQty / yieldFactor;
        const rmId = params.row.rm_id;
        const uom = rmUomMap.get(rmId) || '';
        return `${grossQty.toFixed(4)} ${uom}`;
      },
    },
    {
      field: 'yield_factor',
      headerName: 'Yield',
      flex: 0.6,
      minWidth: 70,
      type: 'number',
      renderCell: (params) => {
        const val = Number(params.value);
        const waste = ((1 - val) * 100).toFixed(0);
        return (
          <Typography fontSize="0.875rem">
            {val.toFixed(2)} <Typography component="span" fontSize="0.75rem" color="text.secondary">({waste}% waste)</Typography>
          </Typography>
        );
      },
    },
    {
      field: 'is_optional',
      headerName: 'Optional',
      flex: 0.6,
      minWidth: 80,
      valueFormatter: (v: boolean) => (v ? 'Yes' : 'No'),
    },
    {
      field: 'effective_from',
      headerName: 'Effective',
      flex: 0.8,
      minWidth: 100,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(),
    },
    { field: 'notes', headerName: 'Notes', flex: 1, minWidth: 120, valueFormatter: (v: string | null) => v || '-' },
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

  const fgFilterEl = (
    <FormControl size="small" sx={{ minWidth: 200 }}>
      <InputLabel>Filter by Product</InputLabel>
      <Select value={fgFilter} label="Filter by Product" onChange={(e) => setFgFilter(e.target.value)}>
        <MenuItem value="">All Products</MenuItem>
        {fgList.map((fg) => (
          <MenuItem key={fg.id} value={String(fg.id)}>{fg.fg_name}</MenuItem>
        ))}
      </Select>
    </FormControl>
  );

  return (
    <Box>
      <PageHeader
        title="Bill of Materials"
        subtitle="Recipe definitions — ingredients per finished good with yield factors."
        breadcrumbs={[{ label: 'Master Data', href: '/dashboard' }, { label: 'BOM' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <>
            {fgFilterEl}
            <Button variant="contained" size="small" startIcon={<Add />} onClick={handleAdd}>
              Add BOM Line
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
          pageSizeOptions={[10, 25, 50]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
          }}
          disableRowSelectionOnClick
          sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
        />
      </Box>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSave}
        title={editingId ? 'Edit BOM Line' : 'Add BOM Line'}
        loading={saving}
      >
        <FormControl fullWidth required>
          <InputLabel>Finished Good</InputLabel>
          <Select value={form.fg_id} label="Finished Good" onChange={(e) => setForm({ ...form, fg_id: e.target.value })}>
            {fgList.map((fg) => <MenuItem key={fg.id} value={String(fg.id)}>{fg.fg_name} ({fg.fg_sku})</MenuItem>)}
          </Select>
        </FormControl>
        <FormControl fullWidth required>
          <InputLabel>Raw Material</InputLabel>
          <Select value={form.rm_id} label="Raw Material" onChange={(e) => setForm({ ...form, rm_id: e.target.value })}>
            {rmList.map((rm) => <MenuItem key={rm.id} value={String(rm.id)}>{rm.rm_name} ({rm.rm_sku})</MenuItem>)}
          </Select>
        </FormControl>
        <TextField
          label="Quantity per Unit"
          value={form.quantity_per_unit}
          onChange={(e) => setForm({ ...form, quantity_per_unit: e.target.value })}
          required
          type="number"
          inputProps={{ min: 0, step: 0.0001 }}
          helperText="Net usable quantity per 1 finished good"
          fullWidth
        />
        <TextField
          label="Yield Factor"
          value={form.yield_factor}
          onChange={(e) => setForm({ ...form, yield_factor: e.target.value })}
          type="number"
          inputProps={{ min: 0.01, max: 1, step: 0.01 }}
          helperText="0.85 = 15% waste (gross = qty / yield)"
          fullWidth
        />
        <FormControlLabel
          control={<Switch checked={form.is_optional} onChange={(e) => setForm({ ...form, is_optional: e.target.checked })} />}
          label="Optional ingredient"
        />
        <TextField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} fullWidth multiline rows={2} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete BOM Line"
        message="Are you sure you want to delete this BOM line? This action cannot be undone."
        confirmColor="error"
      />
    </Box>
  );
}
