'use client';

import React from 'react';
import { Box, Skeleton, Card, CardContent, Grid } from '@mui/material';

export function StatCardSkeleton() {
  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
          <Box>
            <Skeleton width={100} height={16} />
            <Skeleton width={60} height={36} sx={{ mt: 0.5 }} />
          </Box>
          <Skeleton variant="rounded" width={40} height={40} />
        </Box>
        <Skeleton width={120} height={14} />
      </CardContent>
    </Card>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <Card>
      <Box sx={{ p: 2 }}>
        <Skeleton width="30%" height={24} sx={{ mb: 2 }} />
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} height={48} sx={{ mb: 0.5, borderRadius: 1 }} />
        ))}
      </Box>
    </Card>
  );
}

export function PageSkeleton({ statCards = 4 }: { statCards?: number }) {
  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Skeleton width={200} height={32} />
        <Skeleton width={300} height={18} sx={{ mt: 0.5 }} />
      </Box>
      <Grid container spacing={3} sx={{ mb: 3 }}>
        {Array.from({ length: statCards }).map((_, i) => (
          <Grid item xs={12} sm={6} md={3} key={i}>
            <StatCardSkeleton />
          </Grid>
        ))}
      </Grid>
      <TableSkeleton />
    </Box>
  );
}
