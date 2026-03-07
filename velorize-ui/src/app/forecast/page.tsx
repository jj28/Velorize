'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Box,
  Button,
  Alert,
  CircularProgress,
  Chip,
  Snackbar,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
} from '@mui/material';
import {
  PlayArrow,
  Save,
  Undo,
} from '@mui/icons-material';
import { AgGridReact } from 'ag-grid-react';
import {
  AllCommunityModule,
  ModuleRegistry,
  type ColDef,
  type CellValueChangedEvent,
  type CellClassParams,
} from 'ag-grid-community';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/common';
import { FormDialog } from '@/components/common';
import { planningApi, finishedGoodsApi } from '../../lib/api/apiClient';
import type {
  ForecastWorkingRecord,
  ForecastWorkingBulkUpdateItem,
  FinishedGood,
} from '@/types/planning';

ModuleRegistry.registerModules([AllCommunityModule]);

// Pivot row: one per FG, with dynamic week fields
interface ForecastGridRow {
  fg_id: number;
  fg_name: string;
  fg_sku: string;
  total: number;
  [weekKey: string]: number | string | boolean | undefined;
}

// Track which cells have been manually edited (dirty)
interface DirtyCell {
  fg_id: number;
  week_start_date: string;
  forecasted_qty: number;
}

export default function ForecastPage() {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  const gridRef = useRef<AgGridReact>(null);

  const [workingData, setWorkingData] = useState<ForecastWorkingRecord[]>([]);
  const [fgList, setFgList] = useState<FinishedGood[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dirtyCells, setDirtyCells] = useState<Map<string, DirtyCell>>(new Map());
  const [horizonWeeks, setHorizonWeeks] = useState(12);

  // Generate dialog
  const [generateOpen, setGenerateOpen] = useState(false);
  const [genFgId, setGenFgId] = useState<number | ''>('');
  const [genHorizon, setGenHorizon] = useState(12);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [fgs, working] = await Promise.all([
        finishedGoodsApi.list(),
        planningApi.getWorkingForecast({ weeks: horizonWeeks }),
      ]);
      setFgList(fgs.filter((f) => f.is_active));
      setWorkingData(working);
      setDirtyCells(new Map());
    } catch {
      setError('Failed to load forecast data.');
    } finally {
      setLoading(false);
    }
  }, [horizonWeeks]);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  // Derive unique sorted weeks
  const weeks = useMemo(() => {
    const weekSet = new Set<string>();
    workingData.forEach((r) => weekSet.add(r.week_start_date));
    return Array.from(weekSet).sort();
  }, [workingData]);

  // Build pivot row data: one row per FG
  const rowData: ForecastGridRow[] = useMemo(() => {
    const fgMap = new Map<number, ForecastGridRow>();

    // Initialize rows for all active FGs
    for (const fg of fgList) {
      fgMap.set(fg.id, {
        fg_id: fg.id,
        fg_name: fg.fg_name,
        fg_sku: fg.fg_sku,
        total: 0,
      });
    }

    // Fill in data from working records
    for (const r of workingData) {
      let row = fgMap.get(r.fg_id);
      if (!row) {
        row = {
          fg_id: r.fg_id,
          fg_name: `FG-${r.fg_id}`,
          fg_sku: '',
          total: 0,
        };
        fgMap.set(r.fg_id, row);
      }
      row[`w_${r.week_start_date}`] = r.forecasted_qty;
      row[`src_${r.week_start_date}`] = r.source;
      row[`edited_${r.week_start_date}`] = r.is_edited;
    }

    // Compute totals
    for (const row of fgMap.values()) {
      let total = 0;
      for (const wk of weeks) {
        const val = row[`w_${wk}`];
        if (typeof val === 'number') total += val;
      }
      row.total = total;
    }

    return Array.from(fgMap.values()).sort((a, b) => a.fg_name.localeCompare(b.fg_name));
  }, [workingData, fgList, weeks]);

  // Build dynamic column defs
  const columnDefs: ColDef[] = useMemo(() => {
    const cols: ColDef[] = [
      {
        headerName: 'Product',
        field: 'fg_name',
        pinned: 'left',
        width: 200,
        lockPinned: true,
        cellStyle: { fontWeight: 600 },
      },
      {
        headerName: 'SKU',
        field: 'fg_sku',
        pinned: 'left',
        width: 120,
        lockPinned: true,
        cellStyle: { color: '#64748B', fontSize: '0.8125rem' },
      },
    ];

    // One column per week
    for (const wk of weeks) {
      const weekDate = new Date(wk);
      const label = weekDate.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });

      cols.push({
        headerName: label,
        field: `w_${wk}`,
        width: 100,
        editable: true,
        type: 'numericColumn',
        cellStyle: (params: CellClassParams) => {
          const dirtyKey = `${params.data.fg_id}_${wk}`;
          if (dirtyCells.has(dirtyKey)) {
            return { backgroundColor: '#FEF3C7' }; // Unsaved yellow
          }
          const isEdited = params.data[`edited_${wk}`];
          if (isEdited) {
            return { backgroundColor: '#F0FDFA' }; // Saved teal tint
          }
          return undefined;
        },
        valueParser: (params) => {
          const val = Number(params.newValue);
          return isNaN(val) || val < 0 ? params.oldValue : Math.round(val);
        },
      });
    }

    // Total column
    cols.push({
      headerName: 'Total',
      field: 'total',
      width: 100,
      pinned: 'right',
      lockPinned: true,
      type: 'numericColumn',
      cellStyle: { fontWeight: 700, backgroundColor: '#FAFAFF' },
    });

    return cols;
  }, [weeks, dirtyCells]);

  // Handle cell edits
  const onCellValueChanged = useCallback(
    (event: CellValueChangedEvent) => {
      if (event.oldValue === event.newValue) return;

      const fgId = event.data.fg_id;
      const field = event.colDef.field;
      if (!field?.startsWith('w_')) return;

      const weekDate = field.replace('w_', '');
      const key = `${fgId}_${weekDate}`;

      setDirtyCells((prev) => {
        const next = new Map(prev);
        next.set(key, {
          fg_id: fgId,
          week_start_date: weekDate,
          forecasted_qty: event.newValue,
        });
        return next;
      });

      // Recalculate total for the row
      let total = 0;
      for (const wk of weeks) {
        const val = event.data[`w_${wk}`];
        if (typeof val === 'number') total += val;
      }
      event.data.total = total;
      event.api.refreshCells({ rowNodes: [event.node!], columns: ['total'] });
    },
    [weeks]
  );

  // Save dirty cells
  const handleSave = async () => {
    if (dirtyCells.size === 0) return;

    try {
      setSaving(true);
      const items: ForecastWorkingBulkUpdateItem[] = Array.from(dirtyCells.values());
      await planningApi.bulkUpdateWorkingForecast(items);
      setDirtyCells(new Map());
      setToast(`Saved ${items.length} cell${items.length > 1 ? 's' : ''}`);
      await loadData();
    } catch {
      setError('Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  // Generate forecast
  const handleGenerate = async () => {
    try {
      setGenerating(true);
      await planningApi.generateOverwriteWorkingForecast({
        fg_id: genFgId === '' ? undefined : Number(genFgId),
        horizon_weeks: genHorizon,
      });
      setGenerateOpen(false);
      setDirtyCells(new Map());
      setToast('Forecast generated successfully');
      await loadData();
    } catch {
      setError('Failed to generate forecast.');
    } finally {
      setGenerating(false);
    }
  };

  // Discard unsaved changes
  const handleDiscard = () => {
    setDirtyCells(new Map());
    loadData();
  };

  const hasDirty = dirtyCells.size > 0;

  return (
    <Box>
      <PageHeader
        title="Demand Forecast"
        subtitle="Edit forecasts directly in the grid. Generate statistical forecasts or manually adjust per week."
        breadcrumbs={[
          { label: 'Planning', href: '/dashboard' },
          { label: 'Forecast' },
        ]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            {hasDirty && (
              <Chip
                label={`${dirtyCells.size} unsaved`}
                size="small"
                color="warning"
                sx={{ fontWeight: 600 }}
              />
            )}
            <Button
              variant="outlined"
              size="small"
              startIcon={<Undo />}
              onClick={handleDiscard}
              disabled={!hasDirty}
            >
              Discard
            </Button>
            <Button
              variant="contained"
              size="small"
              startIcon={saving ? <CircularProgress size={16} /> : <Save />}
              onClick={handleSave}
              disabled={!hasDirty || saving}
            >
              {saving ? 'Saving...' : 'Save'}
            </Button>
            <Button
              variant="contained"
              size="small"
              color="secondary"
              startIcon={<PlayArrow />}
              onClick={() => setGenerateOpen(true)}
            >
              Generate
            </Button>
          </Box>
        }
      />

      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      {workingData.length === 0 && !loading ? (
        <Alert severity="info" sx={{ borderRadius: '8px' }}>
          No forecast data yet. Click &quot;Generate&quot; to create a statistical forecast for all products.
        </Alert>
      ) : (
        <Box
          className="ag-theme-alpine"
          sx={{ height: 'calc(100vh - 240px)', width: '100%', minHeight: 400 }}
        >
          <AgGridReact
            ref={gridRef}
            rowData={rowData}
            columnDefs={columnDefs}
            defaultColDef={{
              sortable: true,
              resizable: true,
            }}
            animateRows
            stopEditingWhenCellsLoseFocus
            onCellValueChanged={onCellValueChanged}
            getRowId={(params) => String(params.data.fg_id)}
            loading={loading}
          />
        </Box>
      )}

      {/* Generate Forecast Dialog */}
      <FormDialog
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Generate Forecast"
        subtitle="This will overwrite working forecast values with statistical projections."
        onSubmit={handleGenerate}
        submitLabel={generating ? 'Generating...' : 'Generate'}
        submitDisabled={generating}
        loading={generating}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <FormControl fullWidth size="small">
            <InputLabel>Product</InputLabel>
            <Select
              value={genFgId}
              label="Product"
              onChange={(e) => setGenFgId(e.target.value as number | '')}
            >
              <MenuItem value="">All Products</MenuItem>
              {fgList.map((fg) => (
                <MenuItem key={fg.id} value={fg.id}>
                  {fg.fg_name} ({fg.fg_sku})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField
            label="Horizon (weeks)"
            type="number"
            size="small"
            value={genHorizon}
            onChange={(e) =>
              setGenHorizon(Math.max(1, Math.min(52, Number(e.target.value))))
            }
            inputProps={{ min: 1, max: 52 }}
            fullWidth
          />
        </Box>
      </FormDialog>

      {/* Toast */}
      <Snackbar
        open={!!toast}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        message={toast}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
}
