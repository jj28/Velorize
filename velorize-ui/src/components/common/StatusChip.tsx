'use client';

import React from 'react';
import { Chip, ChipProps } from '@mui/material';

type StatusType =
  | 'CRITICAL'
  | 'LOW'
  | 'OK'
  | 'URGENT'
  | 'PLAN'
  | 'FUTURE'
  | 'HIGH'
  | 'NORMAL'
  | 'On Track'
  | 'At Risk'
  | 'Behind'
  | 'draft'
  | 'submitted'
  | 'confirmed'
  | 'delivered'
  | 'cancelled'
  | 'active'
  | 'inactive';

const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  CRITICAL: { bg: '#FEF2F2', color: '#991B1B' },
  LOW: { bg: '#FFFBEB', color: '#92400E' },
  OK: { bg: '#D1FAE5', color: '#065F46' },
  URGENT: { bg: '#FEF2F2', color: '#991B1B' },
  PLAN: { bg: '#FFFBEB', color: '#92400E' },
  FUTURE: { bg: '#F0FDFA', color: '#6B7280' },
  HIGH: { bg: '#FEF2F2', color: '#991B1B' },
  NORMAL: { bg: '#D1FAE5', color: '#065F46' },
  'On Track': { bg: '#D1FAE5', color: '#065F46' },
  'At Risk': { bg: '#FFFBEB', color: '#92400E' },
  Behind: { bg: '#FEF2F2', color: '#991B1B' },
  draft: { bg: '#F1F5F9', color: '#475569' },
  submitted: { bg: '#F0FDFA', color: '#0D9488' },
  confirmed: { bg: '#CCFBF1', color: '#0F766E' },
  delivered: { bg: '#D1FAE5', color: '#065F46' },
  cancelled: { bg: '#FEF2F2', color: '#991B1B' },
  active: { bg: '#D1FAE5', color: '#065F46' },
  inactive: { bg: '#F1F5F9', color: '#475569' },
};

interface StatusChipProps extends Omit<ChipProps, 'color'> {
  status: string;
}

export function StatusChip({ status, ...rest }: StatusChipProps) {
  const colors = STATUS_COLORS[status] || { bg: '#F1F5F9', color: '#475569' };

  return (
    <Chip
      label={status}
      size="small"
      sx={{
        backgroundColor: colors.bg,
        color: colors.color,
        fontWeight: 600,
        fontSize: '0.75rem',
        borderRadius: '6px',
        ...rest.sx,
      }}
      {...rest}
    />
  );
}
