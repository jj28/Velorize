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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  Tabs,
  Tab,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Chip,
  Badge,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { Add, Upload, CheckCircle, Cancel } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, FormDialog, ConfirmDialog } from '@/components/common';
import { salesHistoryApi, finishedGoodsApi } from '../../lib/api/apiClient';
import type { SalesHistoryRecord, FinishedGood, ConsumptionApproval, InventoryTransaction } from '@/types/planning';
import toast from 'react-hot-toast';

interface FormData {
  fg_id: number | '';
  sale_date: string;
  quantity_sold: string;
  event_id: string;
}

const emptyForm: FormData = {
  fg_id: '',
  sale_date: '',
  quantity_sold: '',
  event_id: '',
};

export default function SalesHistoryPage() {
  const { isAuthenticated, user } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<SalesHistoryRecord[]>([]);
  const [products, setProducts] = useState<FinishedGood[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterFgId, setFilterFgId] = useState<number | ''>('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Upsert confirmation dialog
  const [upsertDialogOpen, setUpsertDialogOpen] = useState(false);
  const [upsertInfo, setUpsertInfo] = useState<{ existing_id: number; existing_qty: number } | null>(null);

  // Shortage dialog
  const [shortageDialogOpen, setShortageDialogOpen] = useState(false);
  const [shortageInfo, setShortageInfo] = useState<{
    approval_id: number;
    shortages: Array<{ rm_id: number; rm_name: string; required_qty: number; available_qty: number }>;
  } | null>(null);

  // Tabs: Sales | Pending Approvals | Consumption Log
  const [activeTab, setActiveTab] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState<ConsumptionApproval[]>([]);
  const [consumptionLog, setConsumptionLog] = useState<InventoryTransaction[]>([]);

  const isAdmin = user?.role === 'admin' || user?.role === 'sop_leader';

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params: { fg_id?: number; start_date?: string; end_date?: string } = {};
      if (filterFgId) params.fg_id = filterFgId;
      if (filterStartDate) params.start_date = filterStartDate;
      if (filterEndDate) params.end_date = filterEndDate;
      const [historyResult, productsResult] = await Promise.all([
        salesHistoryApi.list(params),
        products.length > 0 ? Promise.resolve(products) : finishedGoodsApi.list(),
      ]);
      setData(historyResult);
      if (products.length === 0) setProducts(productsResult);
    } catch {
      setError('Failed to load sales history.');
    } finally {
      setLoading(false);
    }
  }, [filterFgId, filterStartDate, filterEndDate, products]);

  const loadApprovals = useCallback(async () => {
    try {
      const result = await salesHistoryApi.getPendingApprovals();
      setPendingApprovals(result);
    } catch { /* silent */ }
  }, []);

  const loadConsumptionLog = useCallback(async () => {
    try {
      const result = await salesHistoryApi.getConsumptionLog({ limit: 50 });
      setConsumptionLog(result);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  useEffect(() => {
    if (isAuthenticated && activeTab === 1) loadApprovals();
    if (isAuthenticated && activeTab === 2) loadConsumptionLog();
  }, [isAuthenticated, activeTab, loadApprovals, loadConsumptionLog]);

  const productMap = useMemo(() => {
    const map: Record<number, string> = {};
    products.forEach((p) => { map[p.id] = p.fg_name; });
    return map;
  }, [products]);

  const handleAdd = () => {
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.fg_id || !form.sale_date || !form.quantity_sold) {
      toast.error('Please fill in product, sale date, and quantity');
      return;
    }
    try {
      setSaving(true);
      await salesHistoryApi.create({
        fg_id: Number(form.fg_id),
        sale_date: form.sale_date,
        quantity_sold: Number(form.quantity_sold),
        event_id: form.event_id ? Number(form.event_id) : null,
      });
      toast.success('Sales entry added — inventory consumed');
      setDialogOpen(false);
      loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      if (detail?.type === 'duplicate') {
        setUpsertInfo({ existing_id: detail.existing_id, existing_qty: detail.existing_qty });
        setUpsertDialogOpen(true);
      } else if (detail?.type === 'insufficient_stock') {
        toast.success('Sale recorded');
        setShortageInfo({
          approval_id: detail.approval_id,
          shortages: detail.shortages || [],
        });
        setShortageDialogOpen(true);
        setDialogOpen(false);
        loadData();
      } else {
        toast.error(typeof detail === 'string' ? detail : 'Failed to add sales entry');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmUpsert = async () => {
    if (!upsertInfo) return;
    try {
      setSaving(true);
      await salesHistoryApi.update(upsertInfo.existing_id, {
        fg_id: Number(form.fg_id),
        sale_date: form.sale_date,
        quantity_sold: Number(form.quantity_sold),
        event_id: form.event_id ? Number(form.event_id) : null,
      });
      toast.success('Sales entry updated');
      setUpsertDialogOpen(false);
      setUpsertInfo(null);
      setDialogOpen(false);
      loadData();
    } catch {
      toast.error('Failed to update sales entry');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveConsumption = async (approvalId: number) => {
    try {
      await salesHistoryApi.approveConsumption(approvalId);
      toast.success('Consumption approved — inventory deducted');
      loadApprovals();
      setShortageDialogOpen(false);
    } catch {
      toast.error('Failed to approve consumption');
    }
  };

  const handleRejectConsumption = async (approvalId: number) => {
    try {
      await salesHistoryApi.rejectConsumption(approvalId);
      toast.success('Consumption rejected');
      loadApprovals();
    } catch {
      toast.error('Failed to reject consumption');
    }
  };

  const handleUploadClick = () => {
    setSelectedFile(null);
    setUploadDialogOpen(true);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      setSelectedFile(event.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      toast.error('Please select a file');
      return;
    }
    try {
      setUploading(true);
      const result = await salesHistoryApi.uploadCSV(selectedFile);
      toast.success(`Upload successful: ${result.inserted || 0} inserted, ${result.updated || 0} updated, ${result.errors?.length || 0} errors`);
      setUploadDialogOpen(false);
      loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to upload CSV');
    } finally {
      setUploading(false);
    }
  };

  const columns: GridColDef[] = [
    {
      field: 'fg_id',
      headerName: 'Product',
      flex: 1.5,
      minWidth: 180,
      valueGetter: (v: number) => productMap[v] || `Product #${v}`,
    },
    {
      field: 'sale_date',
      headerName: 'Sale Date',
      flex: 1,
      minWidth: 130,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }),
    },
    { field: 'quantity_sold', headerName: 'Qty Sold', flex: 0.7, minWidth: 90, type: 'number' },
    {
      field: 'event_id',
      headerName: 'Event',
      flex: 0.8,
      minWidth: 100,
      valueFormatter: (v: number | null) => (v != null ? `Event #${v}` : '-'),
    },
    {
      field: 'created_at',
      headerName: 'Created',
      flex: 1,
      minWidth: 130,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(),
    },
  ];

  const filters = (
    <>
      <FormControl size="small" sx={{ minWidth: 200 }}>
        <InputLabel>Product</InputLabel>
        <Select value={filterFgId} label="Product" onChange={(e) => setFilterFgId(e.target.value as number | '')}>
          <MenuItem value="">All Products</MenuItem>
          {products.map((p) => <MenuItem key={p.id} value={p.id}>{p.fg_name}</MenuItem>)}
        </Select>
      </FormControl>
      <TextField label="From" type="date" size="small" value={filterStartDate} onChange={(e) => setFilterStartDate(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ minWidth: 150 }} />
      <TextField label="To" type="date" size="small" value={filterEndDate} onChange={(e) => setFilterEndDate(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ minWidth: 150 }} />
    </>
  );

  return (
    <Box>
      <PageHeader
        title="Sales History"
        subtitle="Daily sales data per product — used for forecast generation."
        breadcrumbs={[{ label: 'Operations', href: '/dashboard' }, { label: 'Sales History' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <>
            {filters}
            <Button variant="outlined" size="small" startIcon={<Upload />} onClick={handleUploadClick}>
              Upload CSV
            </Button>
            <Button variant="contained" size="small" startIcon={<Add />} onClick={handleAdd}>
              Add Entry
            </Button>
          </>
        }
      />

      {error && (
        <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label="Sales Data" />
        <Tab label={
          <Badge badgeContent={pendingApprovals.length} color="warning" max={99}>
            <Box sx={{ pr: pendingApprovals.length > 0 ? 1.5 : 0 }}>Pending Approvals</Box>
          </Badge>
        } />
        <Tab label="Consumption Log" />
      </Tabs>

      {activeTab === 0 && (
        <Box sx={{ height: 550, width: '100%' }}>
          <DataGrid
            rows={data}
            columns={columns}
            loading={loading}
            pageSizeOptions={[10, 25, 50]}
            initialState={{
              pagination: { paginationModel: { pageSize: 25 } },
              sorting: { sortModel: [{ field: 'sale_date', sort: 'desc' }] },
            }}
            disableRowSelectionOnClick
            sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
          />
        </Box>
      )}

      {activeTab === 1 && (
        <Box>
          {pendingApprovals.length === 0 ? (
            <Alert severity="info" sx={{ borderRadius: '8px' }}>No pending consumption approvals.</Alert>
          ) : (
            <Table size="small" sx={{ '& th': { fontWeight: 600 } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell align="right">Qty Sold</TableCell>
                  <TableCell>Shortages</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Created</TableCell>
                  {isAdmin && <TableCell align="center">Actions</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {pendingApprovals.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{productMap[a.fg_id] || `Product #${a.fg_id}`}</TableCell>
                    <TableCell align="right">{a.quantity_sold}</TableCell>
                    <TableCell>
                      {a.shortages_json?.map((s, i) => (
                        <Typography key={i} variant="caption" display="block" color="error.main">
                          {s.rm_name}: need {s.required_qty.toFixed(1)}, have {s.available_qty.toFixed(1)}
                        </Typography>
                      ))}
                    </TableCell>
                    <TableCell><Chip size="small" label={a.status} color="warning" /></TableCell>
                    <TableCell>{new Date(a.created_at).toLocaleDateString()}</TableCell>
                    {isAdmin && (
                      <TableCell align="center">
                        <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center' }}>
                          <Button size="small" color="success" startIcon={<CheckCircle />} onClick={() => handleApproveConsumption(a.id)}>
                            Approve
                          </Button>
                          <Button size="small" color="error" startIcon={<Cancel />} onClick={() => handleRejectConsumption(a.id)}>
                            Reject
                          </Button>
                        </Box>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Box>
      )}

      {activeTab === 2 && (
        <Box>
          {consumptionLog.length === 0 ? (
            <Alert severity="info" sx={{ borderRadius: '8px' }}>No consumption transactions recorded yet.</Alert>
          ) : (
            <Table size="small" sx={{ '& th': { fontWeight: 600 } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Type</TableCell>
                  <TableCell>RM ID</TableCell>
                  <TableCell>Batch ID</TableCell>
                  <TableCell align="right">Qty Consumed</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Notes</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {consumptionLog.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <Chip
                        size="small"
                        label={t.transaction_type.replace(/_/g, ' ')}
                        color={t.transaction_type === 'auto_consumption' ? 'success' : t.transaction_type === 'approved_consumption' ? 'warning' : 'default'}
                      />
                    </TableCell>
                    <TableCell>RM #{t.rm_id}</TableCell>
                    <TableCell>Batch #{t.batch_id}</TableCell>
                    <TableCell align="right">{Number(t.quantity_consumed).toFixed(3)}</TableCell>
                    <TableCell>{new Date(t.created_at).toLocaleDateString()}</TableCell>
                    <TableCell>{t.notes || '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Box>
      )}

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSave}
        title="Add Sales Entry"
        loading={saving}
      >
        <FormControl fullWidth required>
          <InputLabel>Product</InputLabel>
          <Select value={form.fg_id} label="Product" onChange={(e) => setForm({ ...form, fg_id: e.target.value as number })}>
            {products.map((p) => <MenuItem key={p.id} value={p.id}>{p.fg_name} ({p.fg_sku})</MenuItem>)}
          </Select>
        </FormControl>
        <TextField
          label="Sale Date"
          type="date"
          value={form.sale_date}
          onChange={(e) => setForm({ ...form, sale_date: e.target.value })}
          required
          fullWidth
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          label="Quantity Sold"
          type="number"
          value={form.quantity_sold}
          onChange={(e) => setForm({ ...form, quantity_sold: e.target.value })}
          required
          fullWidth
          inputProps={{ min: 0 }}
        />
        <TextField
          label="Event ID (optional)"
          type="number"
          value={form.event_id}
          onChange={(e) => setForm({ ...form, event_id: e.target.value })}
          fullWidth
          inputProps={{ min: 1 }}
          helperText="Link to a demand event if applicable"
        />
      </FormDialog>

      {/* Upsert Confirmation Dialog */}
      <ConfirmDialog
        open={upsertDialogOpen}
        onClose={() => { setUpsertDialogOpen(false); setUpsertInfo(null); }}
        onConfirm={handleConfirmUpsert}
        title="Record Already Exists"
        message={`A record already exists for this product on ${form.sale_date} (current qty: ${upsertInfo?.existing_qty || 0}). Replace with new quantity ${form.quantity_sold}?`}
        confirmLabel="Replace"
        confirmColor="warning"
      />

      {/* Shortage Dialog */}
      <Dialog open={shortageDialogOpen} onClose={() => setShortageDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
        <DialogTitle sx={{ fontWeight: 600, color: 'warning.main' }}>Insufficient Inventory</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 2 }}>
            The sale was recorded, but there is insufficient raw material stock. Approval is needed to consume inventory.
          </Typography>
          {shortageInfo && (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Raw Material</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="right">Required</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="right">Available</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="right">Shortage</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shortageInfo.shortages.map((s, i) => (
                  <TableRow key={i}>
                    <TableCell>{s.rm_name}</TableCell>
                    <TableCell align="right">{s.required_qty.toFixed(1)}</TableCell>
                    <TableCell align="right">{s.available_qty.toFixed(1)}</TableCell>
                    <TableCell align="right" sx={{ color: 'error.main', fontWeight: 600 }}>
                      {(s.required_qty - s.available_qty).toFixed(1)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setShortageDialogOpen(false)} variant="outlined" size="small">Close</Button>
          {isAdmin && shortageInfo && (
            <Button
              onClick={() => handleApproveConsumption(shortageInfo.approval_id)}
              variant="contained"
              color="warning"
              size="small"
            >
              Approve & Consume
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={uploadDialogOpen} onClose={() => setUploadDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Upload Sales History CSV</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              style={{ display: 'block', marginBottom: '16px' }}
            />
            {selectedFile && (
              <Alert severity="info" sx={{ mt: 2 }}>
                Selected: {selectedFile.name}
              </Alert>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUploadDialogOpen(false)} disabled={uploading}>
            Cancel
          </Button>
          <Button onClick={handleUpload} variant="contained" disabled={!selectedFile || uploading}>
            {uploading ? 'Uploading...' : 'Upload'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
