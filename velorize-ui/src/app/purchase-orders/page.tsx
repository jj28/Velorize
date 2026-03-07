'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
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
  Tabs,
  Tab,
  Divider,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import {
  Add,
  Send,
  CheckCircle,
  LocalShipping,
  Delete as DeleteIcon,
  Close as CloseIcon,
  ReportProblem,
} from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatusChip, ConfirmDialog } from '@/components/common';
import { purchaseOrdersApi, suppliersApi, rawMaterialsApi, rmSuppliersApi, storageLocationsApi } from '../../lib/api/apiClient';
import type { PurchaseOrder, POLineItem, Supplier, RawMaterial, RMSupplier, StorageLocation } from '@/types/planning';
import toast from 'react-hot-toast';

const STATUS_TABS = ['', 'draft', 'submitted', 'confirmed', 'delivered', 'closed', 'cancelled'];
const STATUS_LABELS = ['All', 'Draft', 'Submitted', 'Confirmed', 'Delivered', 'Closed', 'Cancelled'];
const DEFAULT_STORAGE_LOCATIONS = ['Dry Store', 'Cold Room', 'Freezer', 'Ambient Shelf', 'Staging Area'];

interface LineItemForm {
  rm_id: number | '';
  ordered_qty: string;
  unit_cost: string;
}

interface POFormData {
  supplier_id: number | '';
  order_date: string;
  expected_delivery: string;
  notes: string;
  line_items: LineItemForm[];
}

interface ReceiveLineForm {
  po_line_id: number;
  rm_name: string;
  ordered_qty: number;
  already_received: number;
  qty_received: string;
  expiry_date: string;
  storage_location: string;
}

interface ShortageForm {
  shortage_qty: string;
  shortage_reason: string;
  shortage_notes: string;
}

const today = () => new Date().toISOString().split('T')[0];

const emptyPOForm: POFormData = {
  supplier_id: '',
  order_date: today(),
  expected_delivery: '',
  notes: '',
  line_items: [{ rm_id: '', ordered_qty: '', unit_cost: '' }],
};

export default function PurchaseOrdersPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState(0);

  const [poDialogOpen, setPODialogOpen] = useState(false);
  const [poForm, setPOForm] = useState<POFormData>(emptyPOForm);
  const [saving, setSaving] = useState(false);

  const [detailPO, setDetailPO] = useState<PurchaseOrder | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const [receiveDialogOpen, setReceiveDialogOpen] = useState(false);
  const [receiveLine, setReceiveLine] = useState<ReceiveLineForm | null>(null);
  const [receiving, setReceiving] = useState(false);

  const [shortageDialogOpen, setShortageDialogOpen] = useState(false);
  const [shortageLineId, setShortageLineId] = useState<number | null>(null);
  const [shortageForm, setShortageForm] = useState<ShortageForm>({ shortage_qty: '', shortage_reason: '', shortage_notes: '' });

  const [closeDialogOpen, setCloseDialogOpen] = useState(false);
  const [closeNotes, setCloseNotes] = useState('');

  const [cancelTarget, setCancelTarget] = useState<number | null>(null);

  const [supplierRMs, setSupplierRMs] = useState<RMSupplier[]>([]);
  const [storageLocations, setStorageLocations] = useState<StorageLocation[]>([]);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const statusFilter = STATUS_TABS[statusTab];
      const params: { status?: string } = {};
      if (statusFilter) params.status = statusFilter;
      const [poResult, supplierResult, rmResult] = await Promise.all([
        purchaseOrdersApi.list(params),
        suppliersApi.list(),
        rawMaterialsApi.list(),
      ]);
      setData(poResult);
      setSuppliers(supplierResult);
      setMaterials(rmResult);
    } catch {
      setError('Failed to load purchase orders.');
    } finally {
      setLoading(false);
    }
  }, [statusTab]);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  // Load storage locations on mount
  useEffect(() => {
    if (isAuthenticated) {
      storageLocationsApi.list({ active_only: true }).then(setStorageLocations).catch(() => {});
    }
  }, [isAuthenticated]);

  // When supplier changes in PO form, fetch that supplier's RM links
  useEffect(() => {
    if (poForm.supplier_id) {
      rmSuppliersApi.list({ supplier_id: Number(poForm.supplier_id) })
        .then((links) => {
          setSupplierRMs(links);
          // Reset line items when supplier changes (clear stale selections)
          setPOForm((prev) => ({
            ...prev,
            line_items: prev.line_items.map((l) => {
              // If the selected RM is no longer in the new supplier's list, clear it
              const stillValid = links.some((sr) => sr.rm_id === l.rm_id);
              return stillValid ? l : { ...l, rm_id: '', unit_cost: '' };
            }),
          }));
        })
        .catch(() => setSupplierRMs([]));
    } else {
      setSupplierRMs([]);
    }
  }, [poForm.supplier_id]);

  // Filter materials to only those linked to the selected supplier
  const filteredMaterials = useMemo(() => {
    if (!poForm.supplier_id || supplierRMs.length === 0) return materials;
    const linkedRmIds = new Set(supplierRMs.map((sr) => sr.rm_id));
    return materials.filter((m) => linkedRmIds.has(m.id));
  }, [materials, supplierRMs, poForm.supplier_id]);

  const supplierMap = useMemo(() => {
    const map: Record<number, string> = {};
    suppliers.forEach((s) => { map[s.id] = s.supplier_name; });
    return map;
  }, [suppliers]);

  const rmMap = useMemo(() => {
    const map: Record<number, string> = {};
    materials.forEach((m) => { map[m.id] = m.rm_name; });
    return map;
  }, [materials]);

  const handleCreatePO = () => {
    setPOForm({ ...emptyPOForm, order_date: today(), line_items: [{ rm_id: '', ordered_qty: '', unit_cost: '' }] });
    setPODialogOpen(true);
  };

  const addLine = () => {
    setPOForm({ ...poForm, line_items: [...poForm.line_items, { rm_id: '', ordered_qty: '', unit_cost: '' }] });
  };

  const removeLine = (idx: number) => {
    if (poForm.line_items.length <= 1) return;
    setPOForm({ ...poForm, line_items: poForm.line_items.filter((_, i) => i !== idx) });
  };

  const updateLine = (idx: number, field: keyof LineItemForm, value: string | number) => {
    const updated = [...poForm.line_items];
    updated[idx] = { ...updated[idx], [field]: value };
    // Auto-fill unit_cost when RM is selected
    if (field === 'rm_id' && value) {
      const rmLink = supplierRMs.find((sr) => sr.rm_id === Number(value));
      if (rmLink) {
        updated[idx].unit_cost = String(rmLink.unit_cost);
      }
    }
    setPOForm({ ...poForm, line_items: updated });
  };

  const calcTotal = useMemo(() => {
    return poForm.line_items.reduce((sum, l) => sum + (Number(l.ordered_qty) || 0) * (Number(l.unit_cost) || 0), 0);
  }, [poForm.line_items]);

  const handleSavePO = async () => {
    if (!poForm.supplier_id || !poForm.order_date || !poForm.expected_delivery) {
      toast.error('Please fill in supplier, order date, and expected delivery');
      return;
    }
    const validLines = poForm.line_items.filter((l) => l.rm_id && l.ordered_qty && l.unit_cost);
    if (validLines.length === 0) {
      toast.error('Please add at least one line item');
      return;
    }
    try {
      setSaving(true);
      await purchaseOrdersApi.create({
        supplier_id: Number(poForm.supplier_id),
        order_date: poForm.order_date,
        expected_delivery: poForm.expected_delivery,
        notes: poForm.notes || null,
        line_items: validLines.map((l) => ({
          rm_id: Number(l.rm_id),
          ordered_qty: Number(l.ordered_qty),
          unit_cost: Number(l.unit_cost),
        })),
      });
      toast.success('Purchase order created');
      setPODialogOpen(false);
      loadData();
    } catch {
      toast.error('Failed to create purchase order');
    } finally {
      setSaving(false);
    }
  };

  const refreshDetail = async (id: number) => {
    try {
      const fullPO = await purchaseOrdersApi.get(id);
      setDetailPO(fullPO);
    } catch { /* silent */ }
  };

  const handleSubmit = async (id: number) => {
    try { await purchaseOrdersApi.submit(id); toast.success('PO submitted'); loadData(); refreshDetail(id); } catch { toast.error('Failed to submit PO'); }
  };

  const handleConfirm = async (id: number) => {
    try { await purchaseOrdersApi.confirm(id); toast.success('PO confirmed'); loadData(); refreshDetail(id); } catch { toast.error('Failed to confirm PO'); }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    try {
      await purchaseOrdersApi.update(cancelTarget, { status: 'cancelled' });
      toast.success('PO cancelled');
      setCancelTarget(null);
      setDetailOpen(false);
      loadData();
    } catch { toast.error('Failed to cancel PO'); }
  };

  const handleOpenDetail = async (po: PurchaseOrder) => {
    try {
      const fullPO = await purchaseOrdersApi.get(po.id);
      setDetailPO(fullPO);
      setDetailOpen(true);
    } catch { toast.error('Failed to load PO details'); }
  };

  const handleOpenReceiveLine = (li: POLineItem) => {
    setReceiveLine({
      po_line_id: li.id,
      rm_name: rmMap[li.rm_id] || `RM #${li.rm_id}`,
      ordered_qty: li.ordered_qty,
      already_received: li.received_qty || 0,
      qty_received: String(li.ordered_qty - (li.received_qty || 0)),
      expiry_date: '',
      storage_location: '',
    });
    setReceiveDialogOpen(true);
  };

  const handleReceiveLine = async () => {
    if (!detailPO || !receiveLine) return;
    if (!receiveLine.storage_location) {
      toast.error('Please provide a storage location');
      return;
    }
    try {
      setReceiving(true);
      await purchaseOrdersApi.receive(detailPO.id, {
        actual_delivery: today(),
        line_items: [{
          po_line_id: receiveLine.po_line_id,
          qty_received: Number(receiveLine.qty_received),
          expiry_date: receiveLine.expiry_date || null,
          storage_location: receiveLine.storage_location,
        }],
      });
      toast.success('Line received — batch auto-created');
      setReceiveDialogOpen(false);
      refreshDetail(detailPO.id);
      loadData();
    } catch { toast.error('Failed to receive line'); } finally { setReceiving(false); }
  };

  const handleOpenShortage = (li: POLineItem) => {
    setShortageLineId(li.id);
    setShortageForm({
      shortage_qty: li.shortage_qty != null ? String(li.shortage_qty) : String(li.ordered_qty - (li.received_qty || 0)),
      shortage_reason: li.shortage_reason || '',
      shortage_notes: li.shortage_notes || '',
    });
    setShortageDialogOpen(true);
  };

  const handleSaveShortage = async () => {
    if (!detailPO || shortageLineId === null) return;
    if (!shortageForm.shortage_qty || !shortageForm.shortage_reason) {
      toast.error('Please fill in shortage quantity and reason');
      return;
    }
    try {
      await purchaseOrdersApi.recordShortage(detailPO.id, shortageLineId, {
        shortage_qty: Number(shortageForm.shortage_qty),
        shortage_reason: shortageForm.shortage_reason,
        shortage_notes: shortageForm.shortage_notes || undefined,
      });
      toast.success('Shortage recorded');
      setShortageDialogOpen(false);
      refreshDetail(detailPO.id);
    } catch { toast.error('Failed to record shortage'); }
  };

  const handleClosePO = async () => {
    if (!detailPO) return;
    try {
      await purchaseOrdersApi.close(detailPO.id, closeNotes ? { notes: closeNotes } : undefined);
      toast.success('PO closed — shortages auto-calculated');
      setCloseDialogOpen(false);
      setCloseNotes('');
      refreshDetail(detailPO.id);
      loadData();
    } catch { toast.error('Failed to close PO'); }
  };

  const columns: GridColDef[] = [
    { field: 'po_number', headerName: 'PO Number', flex: 1, minWidth: 120 },
    {
      field: 'supplier_id',
      headerName: 'Supplier',
      flex: 1.2,
      minWidth: 140,
      valueGetter: (v: number) => supplierMap[v] || `#${v}`,
    },
    { field: 'order_date', headerName: 'Order Date', flex: 0.8, minWidth: 110, valueFormatter: (v: string) => new Date(v).toLocaleDateString() },
    { field: 'expected_delivery', headerName: 'Expected', flex: 0.8, minWidth: 110, valueFormatter: (v: string) => new Date(v).toLocaleDateString() },
    {
      field: 'status',
      headerName: 'Status',
      flex: 0.8,
      minWidth: 110,
      renderCell: (params) => <StatusChip status={params.value as string} />,
    },
    {
      field: 'total_cost',
      headerName: 'Total Cost',
      flex: 0.8,
      minWidth: 100,
      type: 'number',
      valueFormatter: (v: number | null) => (v != null ? `RM ${Number(v).toFixed(2)}` : '-'),
    },
    {
      field: 'line_items',
      headerName: 'Lines',
      flex: 0.5,
      minWidth: 60,
      type: 'number',
      valueGetter: (v: unknown[]) => v?.length || 0,
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Purchase Orders"
        subtitle="Create, track, and receive purchase orders for raw materials."
        breadcrumbs={[{ label: 'Operations', href: '/dashboard' }, { label: 'Purchase Orders' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <Button variant="contained" size="small" startIcon={<Add />} onClick={handleCreatePO}>
            Create PO
          </Button>
        }
      />

      {error && (
        <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      <Tabs value={statusTab} onChange={(_, v) => setStatusTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        {STATUS_LABELS.map((label, i) => <Tab key={i} label={label} />)}
      </Tabs>

      <Box sx={{ height: 550, width: '100%' }}>
        <DataGrid
          rows={data}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
            sorting: { sortModel: [{ field: 'order_date', sort: 'desc' }] },
          }}
          disableRowSelectionOnClick
          onRowClick={(params) => handleOpenDetail(params.row)}
          sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', cursor: 'pointer' }}
        />
      </Box>

      {/* PO Detail Dialog */}
      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="lg" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
        {detailPO && (
          <>
            <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 2 }}>
              {detailPO.po_number}
              <StatusChip status={detailPO.status} />
              <Box sx={{ flexGrow: 1 }} />
              <IconButton size="small" onClick={() => setDetailOpen(false)}><CloseIcon /></IconButton>
            </DialogTitle>
            <DialogContent dividers>
              <Box sx={{ display: 'flex', gap: 3, mb: 3, flexWrap: 'wrap' }}>
                <Box><Typography variant="caption" color="text.secondary">Supplier</Typography><Typography fontWeight={600}>{supplierMap[detailPO.supplier_id] || '-'}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Order Date</Typography><Typography fontWeight={600}>{new Date(detailPO.order_date).toLocaleDateString()}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Expected</Typography><Typography fontWeight={600}>{new Date(detailPO.expected_delivery).toLocaleDateString()}</Typography></Box>
                {detailPO.actual_delivery && <Box><Typography variant="caption" color="text.secondary">Actual</Typography><Typography fontWeight={600}>{new Date(detailPO.actual_delivery).toLocaleDateString()}</Typography></Box>}
                <Box><Typography variant="caption" color="text.secondary">Total</Typography><Typography fontWeight={600}>RM {Number(detailPO.total_cost || 0).toFixed(2)}</Typography></Box>
              </Box>
              {detailPO.notes && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{detailPO.notes}</Typography>}
              <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Line Items</Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Raw Material</TableCell>
                    <TableCell align="right">Ordered</TableCell>
                    <TableCell align="right">Received</TableCell>
                    <TableCell align="right">Shortage</TableCell>
                    <TableCell align="right">Unit Cost</TableCell>
                    <TableCell align="right">Line Total</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="center">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {detailPO.line_items.map((li) => (
                    <TableRow key={li.id}>
                      <TableCell>{rmMap[li.rm_id] || `RM #${li.rm_id}`}</TableCell>
                      <TableCell align="right">{Number(li.ordered_qty).toFixed(1)}</TableCell>
                      <TableCell align="right">{li.received_qty != null ? Number(li.received_qty).toFixed(1) : '-'}</TableCell>
                      <TableCell align="right">
                        {li.shortage_qty != null ? (
                          <Box>
                            <Typography variant="body2" color="error.main" fontWeight={600}>{Number(li.shortage_qty).toFixed(1)}</Typography>
                            {li.shortage_reason && <Typography variant="caption" color="text.secondary">{li.shortage_reason}</Typography>}
                          </Box>
                        ) : '-'}
                      </TableCell>
                      <TableCell align="right">RM {Number(li.unit_cost).toFixed(2)}</TableCell>
                      <TableCell align="right">RM {(Number(li.ordered_qty) * Number(li.unit_cost)).toFixed(2)}</TableCell>
                      <TableCell><Chip size="small" label={li.line_status} color={li.line_status === 'received' ? 'success' : li.line_status === 'partial' ? 'warning' : 'default'} /></TableCell>
                      <TableCell align="center">
                        <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center' }}>
                          {['confirmed', 'submitted'].includes(detailPO.status) && li.line_status !== 'received' && (
                            <IconButton size="small" color="success" onClick={() => handleOpenReceiveLine(li)} title="Receive"><LocalShipping fontSize="small" /></IconButton>
                          )}
                          {['confirmed', 'submitted', 'delivered'].includes(detailPO.status) && (
                            <IconButton size="small" color="warning" onClick={() => handleOpenShortage(li)} title="Record Shortage"><ReportProblem fontSize="small" /></IconButton>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                {detailPO.status === 'draft' && (
                  <>
                    <Button variant="contained" size="small" startIcon={<Send />} onClick={() => handleSubmit(detailPO.id)}>Submit</Button>
                    <Button variant="outlined" size="small" color="error" onClick={() => setCancelTarget(detailPO.id)}>Cancel PO</Button>
                  </>
                )}
                {detailPO.status === 'submitted' && (
                  <Button variant="contained" size="small" startIcon={<CheckCircle />} onClick={() => handleConfirm(detailPO.id)}>Confirm</Button>
                )}
                {['confirmed', 'submitted', 'delivered'].includes(detailPO.status) && (
                  <Button variant="outlined" size="small" onClick={() => { setCloseNotes(''); setCloseDialogOpen(true); }}>Close PO</Button>
                )}
              </Box>
              <Button onClick={() => setDetailOpen(false)} variant="outlined" size="small">Done</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Create PO Dialog */}
      <Dialog open={poDialogOpen} onClose={() => setPODialogOpen(false)} maxWidth="md" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
        <DialogTitle sx={{ fontWeight: 600 }}>Create Purchase Order</DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <FormControl fullWidth required>
              <InputLabel>Supplier</InputLabel>
              <Select value={poForm.supplier_id} label="Supplier" onChange={(e) => setPOForm({ ...poForm, supplier_id: e.target.value as number })}>
                {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.supplier_name}</MenuItem>)}
              </Select>
            </FormControl>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField label="Order Date" type="date" value={poForm.order_date} onChange={(e) => setPOForm({ ...poForm, order_date: e.target.value })} required fullWidth InputLabelProps={{ shrink: true }} />
              <TextField label="Expected Delivery" type="date" value={poForm.expected_delivery} onChange={(e) => setPOForm({ ...poForm, expected_delivery: e.target.value })} required fullWidth InputLabelProps={{ shrink: true }} />
            </Box>
            <TextField label="Notes (optional)" value={poForm.notes} onChange={(e) => setPOForm({ ...poForm, notes: e.target.value })} multiline rows={2} fullWidth />
            <Divider />
            <Typography variant="subtitle2" fontWeight={600}>Line Items</Typography>
            {poForm.line_items.map((line, idx) => (
              <Box key={idx} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <FormControl sx={{ flex: 2 }}>
                  <InputLabel>Material</InputLabel>
                  <Select value={line.rm_id} label="Material" onChange={(e) => updateLine(idx, 'rm_id', e.target.value as number)} size="small" disabled={!poForm.supplier_id}>
                    {filteredMaterials.length === 0 && poForm.supplier_id ? (
                      <MenuItem disabled value="">No materials linked to this supplier</MenuItem>
                    ) : (
                      filteredMaterials.map((m) => <MenuItem key={m.id} value={m.id}>{m.rm_name} ({m.unit_of_measure})</MenuItem>)
                    )}
                  </Select>
                </FormControl>
                <TextField label="Qty" type="number" value={line.ordered_qty} onChange={(e) => updateLine(idx, 'ordered_qty', e.target.value)} size="small" sx={{ flex: 1 }} inputProps={{ min: 0, step: 0.01 }} />
                <TextField label="Unit Cost" type="number" value={line.unit_cost} onChange={(e) => updateLine(idx, 'unit_cost', e.target.value)} size="small" sx={{ flex: 1 }} inputProps={{ min: 0, step: 0.01 }} />
                <Typography variant="body2" sx={{ flex: 0.8, textAlign: 'right', minWidth: 80 }}>
                  RM {((Number(line.ordered_qty) || 0) * (Number(line.unit_cost) || 0)).toFixed(2)}
                </Typography>
                <IconButton size="small" color="error" onClick={() => removeLine(idx)} disabled={poForm.line_items.length <= 1}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            ))}
            <Button variant="outlined" size="small" startIcon={<Add />} onClick={addLine} sx={{ alignSelf: 'flex-start' }}>Add Line</Button>
            <Divider />
            <Typography variant="subtitle1" fontWeight={700} textAlign="right">Total: RM {calcTotal.toFixed(2)}</Typography>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setPODialogOpen(false)} variant="outlined" size="small">Cancel</Button>
          <Button onClick={handleSavePO} variant="contained" size="small" disabled={saving}>{saving ? 'Creating...' : 'Create PO'}</Button>
        </DialogActions>
      </Dialog>

      {/* Per-line Receive Dialog */}
      <Dialog open={receiveDialogOpen} onClose={() => setReceiveDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
        <DialogTitle sx={{ fontWeight: 600 }}>Receive: {receiveLine?.rm_name}</DialogTitle>
        {receiveLine && (
          <DialogContent dividers>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
              <Typography variant="body2" color="text.secondary">
                Ordered: {receiveLine.ordered_qty} | Already received: {receiveLine.already_received}
              </Typography>
              <TextField label="Quantity Received" type="number" value={receiveLine.qty_received} onChange={(e) => setReceiveLine({ ...receiveLine, qty_received: e.target.value })} required fullWidth inputProps={{ min: 0, step: 0.01 }} />
              <TextField label="Expiry Date (optional)" type="date" value={receiveLine.expiry_date} onChange={(e) => setReceiveLine({ ...receiveLine, expiry_date: e.target.value })} fullWidth InputLabelProps={{ shrink: true }} />
              <FormControl fullWidth required>
                <InputLabel>Storage Location</InputLabel>
                <Select value={receiveLine.storage_location} label="Storage Location" onChange={(e) => setReceiveLine({ ...receiveLine, storage_location: e.target.value })}>
                  {(storageLocations.length > 0 ? storageLocations.map((l) => l.name) : DEFAULT_STORAGE_LOCATIONS)
                    .map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                </Select>
              </FormControl>
              <Typography variant="caption" color="text.secondary">Batch code will be auto-generated.</Typography>
            </Box>
          </DialogContent>
        )}
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setReceiveDialogOpen(false)} variant="outlined" size="small">Cancel</Button>
          <Button onClick={handleReceiveLine} variant="contained" color="success" size="small" disabled={receiving}>{receiving ? 'Receiving...' : 'Confirm Receive'}</Button>
        </DialogActions>
      </Dialog>

      {/* Shortage Dialog */}
      <Dialog open={shortageDialogOpen} onClose={() => setShortageDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
        <DialogTitle sx={{ fontWeight: 600 }}>Record Shortage</DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField label="Shortage Quantity" type="number" value={shortageForm.shortage_qty} onChange={(e) => setShortageForm({ ...shortageForm, shortage_qty: e.target.value })} required fullWidth inputProps={{ min: 0, step: 0.01 }} />
            <FormControl fullWidth required>
              <InputLabel>Reason</InputLabel>
              <Select value={shortageForm.shortage_reason} label="Reason" onChange={(e) => setShortageForm({ ...shortageForm, shortage_reason: e.target.value })}>
                <MenuItem value="Supplier short delivery">Supplier short delivery</MenuItem>
                <MenuItem value="Quality rejected">Quality rejected</MenuItem>
                <MenuItem value="Damaged in transit">Damaged in transit</MenuItem>
                <MenuItem value="Wrong item delivered">Wrong item delivered</MenuItem>
                <MenuItem value="Other">Other</MenuItem>
              </Select>
            </FormControl>
            <TextField label="Notes (for finance)" value={shortageForm.shortage_notes} onChange={(e) => setShortageForm({ ...shortageForm, shortage_notes: e.target.value })} fullWidth multiline rows={2} placeholder="Credit note reference, follow-up actions, etc." />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setShortageDialogOpen(false)} variant="outlined" size="small">Cancel</Button>
          <Button onClick={handleSaveShortage} variant="contained" color="warning" size="small">Save Shortage</Button>
        </DialogActions>
      </Dialog>

      {/* Close PO Dialog */}
      <Dialog open={closeDialogOpen} onClose={() => setCloseDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
        <DialogTitle sx={{ fontWeight: 600 }}>Close Purchase Order</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Closing will auto-calculate shortage for any lines where received &lt; ordered.
          </Typography>
          <TextField label="Close Notes (optional)" value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} fullWidth multiline rows={2} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setCloseDialogOpen(false)} variant="outlined" size="small">Cancel</Button>
          <Button onClick={handleClosePO} variant="contained" size="small">Close PO</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancel}
        title="Cancel Purchase Order"
        message="Are you sure you want to cancel this PO? This action cannot be undone."
        confirmColor="error"
        confirmLabel="Cancel PO"
      />
    </Box>
  );
}
