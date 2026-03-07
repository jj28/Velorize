'use client';

import React from 'react';
import { Box, Typography, Breadcrumbs, Link, Button } from '@mui/material';
import { Refresh, NavigateNext } from '@mui/icons-material';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: { label: string; href?: string }[];
  onRefresh?: () => void;
  loading?: boolean;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  onRefresh,
  loading,
  actions,
}: PageHeaderProps) {
  return (
    <Box sx={{ mb: 3 }}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumbs
          separator={<NavigateNext fontSize="small" />}
          sx={{ mb: 1 }}
        >
          {breadcrumbs.map((crumb, i) =>
            crumb.href ? (
              <Link
                key={i}
                href={crumb.href}
                underline="hover"
                color="text.secondary"
                fontSize="0.875rem"
              >
                {crumb.label}
              </Link>
            ) : (
              <Typography key={i} color="text.primary" fontSize="0.875rem">
                {crumb.label}
              </Typography>
            )
          )}
        </Breadcrumbs>
      )}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Box>
          <Typography variant="h5" fontWeight={700} color="text.primary" sx={{ wordBreak: 'break-word' }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          {onRefresh && (
            <Button
              variant="outlined"
              size="small"
              startIcon={
                <Refresh
                  sx={{
                    animation: loading ? 'spin 1s linear infinite' : 'none',
                    '@keyframes spin': {
                      '0%': { transform: 'rotate(0deg)' },
                      '100%': { transform: 'rotate(360deg)' },
                    },
                  }}
                />
              }
              onClick={onRefresh}
              disabled={loading}
            >
              Refresh
            </Button>
          )}
          {actions}
        </Box>
      </Box>
    </Box>
  );
}
