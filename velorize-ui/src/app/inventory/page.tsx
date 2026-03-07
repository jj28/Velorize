'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box,
  Alert,
  Grid,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { Add, SwapHoriz } from '@mui/icons-material';
import { Inventory as InventoryIcon, Warning, CheckCircle } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton, StatusChip, FormDialog } from '@/components/common';
import { inventoryApi, rawMaterialsApi, storageLocationsApi } from '../../lib/api/apiClient';
import type { InventoryBatch, RawMaterial, StorageLocation } from '@/types/planning';
import toast from 'react-hot-toast';

const STOCK_CATEGORIES = ['Unrestricted', 'Quality Check', 'Blocked'];
const DEFAULT_STORAGE_LOCATIONS = ['Dry Store', 'Cold Room', 'Freezer', 'Ambient Shelf', 'Staging Area'];

export default function InventoryPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<InventoryBatch[]>([]);
  const [rmList, setRmList] = useState<RawMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterRm, setFilterRm] = useState<string>('');
  const [filterCategory, setFilterCategory] = useState<string>('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({
    rm_id: '',
    quantity_received: '',
    received_date: new Date().toISOString().split('T')[0],
    expiry_date: '',
    stock_category: 'Unrestricted',
    storage_location: '',
  });
  const [saving, setSaving] = useState(false);

  const [moveOpen, setMoveOpen] = useState(false);
  const [moveBatch, setMoveBatch] = useState<InventoryBatch | null>(null);
  const [moveForm, setMoveForm] = useState({ target_category: '', target_location: '', quantity: '', reason: '' });
  const [moving, setMoving] = useState(false);

  const [storageLocations, setStorageLocations] = useState<StorageLocation[]>([]);

  useEffect(() => { if (!isAuthenticated) router.push('/login'); }, [isAuthenticated, router]);

  const loadLookups = useCallback(async () => {
    const [rmResult, locResult] = await Promise.allSettled([
      rawMaterialsApi.list(),
      storageLocationsApi.list({ active_only: true }),
    ]);
    if (rmResult.status === 'fulfilled') setRmList(rmResult.value);
    if (locResult.status === 'fulfilled') setStorageLocations(locResult.value);
  }, []);

  useEffect(() => { if (isAuthenticated) loadLookups(); }, [isAuthenticated, loadLookups]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const params: { rm_id?: number; stock_category?: string } = {};
      if (filterRm) params.rm_id = Number(filterRm);
      if (filterCategory) params.stock_category = filterCategory;
      setData(await inventoryApi.list(params));
    } catch { setError('Failed to load inventory data.'); } finally { setLoading(false); }
  }, [filterRm, filterCategory]);

  useEffect(() => { if (isAuthenticated) loadData(); }, [isAuthenticated, loadData]);

  const rmMap = useMemo(() => new Map(rmList.map((r) => [r.id, r.rm_name])), [rmList]);

  const stats = useMemo(() => {
    const unrestricted = data.filter((d) => d.stock_category === 'Unrestricted');
    const totalQty = unrestricted.reduce((s, d) => s + Number(d.quantity_remaining), 0);
    const expiringSoon = data.filter((d) => {
      if (!d.expiry_date) return false;
      const days = (new Date(d.expiry_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      return days > 0 && days <= 7;
    }).length;
    const expired = data.filter((d) => d.expiry_date && new Date(d.expiry_date) <= new Date()).length;
    return { total: data.length, totalQty, expiringSoon, expired };
  }, [data]);

  const handleReceive = async () => {
    if (!form.rm_id || !form.quantity_received || !form.storage_location) {
      toast.error('Please fill in all required fields'); return;
    }
    try {
      setSaving(true);
      const result = await inventoryApi.receive({
        rm_id: Number(form.rm_id),
        quantity_received: Number(form.quantity_received),
        quantity_remaining: Number(form.quantity_received),
        received_date: form.received_date,
        expiry_date: form.expiry_date || null,
        stock_category: form.stock_category,
        storage_location: form.storage_location,
      });
      toast.success(`Batch received: ${(result as InventoryBatch).batch_code}`);
      setDialogOpen(false);
      setForm({ rm_id: '', quantity_received: '', received_date: new Date().toISOString().split('T')[0], expiry_date: '', stock_category: 'Unrestricted', storage_location: '' });
      loadData();
    } catch { toast.error('Failed to receive batch'); } finally { setSaving(false); }
  };

  const handleOpenMove = (batch: InventoryBatch) => {
    setMoveBatch(batch);
    setMoveForm({ target_category: batch.stock_category, target_location: batch.storage_location, quantity: String(batch.quantity_remaining), reason: '' });
    setMoveOpen(true);
  };

  const handleMove = async () => {
    if (!moveBatch || !moveForm.target_category || !moveForm.quantity) {
      toast.error('Please fill in target category and quantity'); return;
    }
    try {
      setMoving(true);
      await inventoryApi.move(moveBatch.id, {
        target_category: moveForm.target_category,
        quantity: Number(moveForm.quantity),
        target_location: moveForm.target_location || undefined,
        reason: moveForm.reason || undefined,
      });
      toast.success('Stock moved successfully');
      setMoveOpen(false); loadData();
    } catch { toast.error('Failed to move stock'); } finally { setMoving(false); }
  };

  const columns: GridColDef[] = [
    { field: 'batch_code', headerName: 'Batch Code', flex: 1, minWidth: 140 },
    { field: 'rm_id', headerName: 'Raw Material', flex: 1.3, minWidth: 160, valueGetter: (v: number) => rmMap.get(v) || `RM #${v}` },
    { field: 'quantity_remaining', headerName: 'Qty Remaining', flex: 0.8, minWidth: 110, type: 'number', valueFormatter: (v: number) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 }) },
    { field: 'received_date', headerName: 'Received', flex: 0.8, minWidth: 100, valueFormatter: (v: string) => new Date(v).toLocaleDateString() },
    { field: 'expiry_date', headerName: 'Expiry', flex: 0.8, minWidth: 100, valueFormatter: (v: string | null) => (v ? new Date(v).toLocaleDateString() : '-') },
    {
      field: 'stock_category', headerName: 'Category', flex: 0.8, minWidth: 110,
      renderCell: (params) => {
        const cat = params.value as string;
        const status = cat === 'Unrestricted' ? 'OK' : cat === 'Quality Check' ? 'LOW' : 'CRITICAL';
        return <StatusChip status={status} label={cat} />;
      },
    },
    { field: 'storage_location', headerName: 'Location', flex: 0.9, minWidth: 110 },
    {
      field: 'actions', headerName: 'Move', flex: 0.5, minWidth: 70, sortable: false, filterable: false,
      renderCell: (params) => (
        <Button size="small" startIcon={<SwapHoriz />} onClick={() => handleOpenMove(params.row)} sx={{ minWidth: 'auto', px: 1, fontSize: '0.75rem' }}>Move</Button>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Inventory Batches"
        subtitle="Track inventory batches by raw material, FIFO expiry, and stock categories."
        breadcrumbs={[{ label: 'Operations', href: '/dashboard' }, { label: 'Inventory' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <>
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel>Raw Material</InputLabel>
              <Select value={filterRm} label="Raw Material" onChange={(e) => setFilterRm(e.target.value)}>
                <MenuItem value="">All Materials</MenuItem>
                {rmList.map((rm) => <MenuItem key={rm.id} value={String(rm.id)}>{rm.rm_name}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel>Category</InputLabel>
              <Select value={filterCategory} label="Category" onChange={(e) => setFilterCategory(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {STOCK_CATEGORIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </Select>
            </FormControl>
            <Button variant="contained" size="small" startIcon={<Add />} onClick={() => setDialogOpen(true)}>Receive Batch</Button>
          </>
        }
      />

      {error && <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>{error}</Alert>}

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {[
          { title: 'TOTAL BATCHES', value: stats.total, icon: InventoryIcon, color: 'primary' as const, sub: 'Active batches' },
          { title: 'TOTAL QTY', value: stats.totalQty.toLocaleString(undefined, { maximumFractionDigits: 0 }), icon: CheckCircle, color: 'success' as const, sub: 'Unrestricted stock' },
          { title: 'EXPIRING (7D)', value: stats.expiringSoon, icon: Warning, color: 'warning' as const, sub: 'Within 7 days' },
          { title: 'EXPIRED', value: stats.expired, icon: Warning, color: 'error' as const, sub: 'Past expiry' },
        ].map((c) => (
          <Grid item xs={12} sm={6} md={3} key={c.title}>
            {loading ? <StatCardSkeleton /> : <StatCard title={c.title} value={c.value} icon={c.icon} color={c.color} subtitle={c.sub} />}
          </Grid>
        ))}
      </Grid>

      <Box sx={{ height: 550, width: '100%' }}>
        <DataGrid rows={data} columns={columns} loading={loading} pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } }, sorting: { sortModel: [{ field: 'expiry_date', sort: 'asc' }] } }}
          disableRowSelectionOnClick sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
        />
      </Box>

      <FormDialog open={dialogOpen} onClose={() => setDialogOpen(false)} onSubmit={handleReceive} title="Receive Inventory Batch" subtitle="Batch code is auto-generated." loading={saving}>
        <FormControl fullWidth required>
          <InputLabel>Raw Material</InputLabel>
          <Select value={form.rm_id} label="Raw Material" onChange={(e) => setForm({ ...form, rm_id: e.target.value })}>
            {rmList.map((rm) => <MenuItem key={rm.id} value={String(rm.id)}>{rm.rm_name} ({rm.rm_sku})</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="Quantity Received" value={form.quantity_received} onChange={(e) => setForm({ ...form, quantity_received: e.target.value })} required type="number" inputProps={{ min: 0, step: 0.01 }} fullWidth />
        <TextField label="Received Date" type="date" value={form.received_date} onChange={(e) => setForm({ ...form, received_date: e.target.value })} fullWidth InputLabelProps={{ shrink: true }} />
        <TextField label="Expiry Date (optional)" type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} fullWidth InputLabelProps={{ shrink: true }} />
        <FormControl fullWidth>
          <InputLabel>Stock Category</InputLabel>
          <Select value={form.stock_category} label="Stock Category" onChange={(e) => setForm({ ...form, stock_category: e.target.value })}>
            {STOCK_CATEGORIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
          </Select>
        </FormControl>
        <FormControl fullWidth required>
          <InputLabel>Storage Location</InputLabel>
          <Select value={form.storage_location} label="Storage Location" onChange={(e) => setForm({ ...form, storage_location: e.target.value })}>
            {storageLocations.length > 0
              ? storageLocations.map((loc) => <MenuItem key={loc.id} value={loc.name}>{loc.name}{loc.description ? ` — ${loc.description}` : ''}</MenuItem>)
              : DEFAULT_STORAGE_LOCATIONS.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)
            }
          </Select>
        </FormControl>
      </FormDialog>

      <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
        <DialogTitle sx={{ fontWeight: 600 }}>Move Stock: {moveBatch?.batch_code}</DialogTitle>
        {moveBatch && (
          <DialogContent dividers>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
              <Typography variant="body2" color="text.secondary">Current: {moveBatch.stock_category} | {moveBatch.storage_location} | Qty: {Number(moveBatch.quantity_remaining).toFixed(1)}</Typography>
              <FormControl fullWidth required>
                <InputLabel>Target Category</InputLabel>
                <Select value={moveForm.target_category} label="Target Category" onChange={(e) => setMoveForm({ ...moveForm, target_category: e.target.value })}>
                  {STOCK_CATEGORIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl fullWidth>
                <InputLabel>Target Location</InputLabel>
                <Select value={moveForm.target_location} label="Target Location" onChange={(e) => setMoveForm({ ...moveForm, target_location: e.target.value })}>
                  <MenuItem value="">Keep current location</MenuItem>
                  {(storageLocations.length > 0 ? storageLocations.map((l) => l.name) : DEFAULT_STORAGE_LOCATIONS)
                    .map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                </Select>
              </FormControl>
              <TextField label="Quantity" type="number" value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} required fullWidth inputProps={{ min: 0, max: moveBatch.quantity_remaining, step: 0.01 }} helperText={`Max: ${Number(moveBatch.quantity_remaining).toFixed(1)}. Partial qty will split the batch.`} />
              <TextField label="Reason (optional)" value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })} fullWidth />
            </Box>
          </DialogContent>
        )}
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setMoveOpen(false)} variant="outlined" size="small">Cancel</Button>
          <Button onClick={handleMove} variant="contained" size="small" disabled={moving}>{moving ? 'Moving...' : 'Move Stock'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
