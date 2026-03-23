'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  TextField,
  Button,
  Typography,
  Alert,
  CircularProgress,
  LinearProgress,
  Fade,
} from '@mui/material';
import { Check } from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '../../store/authStore';

const LOGIN_STEPS = [
  'Authenticating...',
  'Verifying credentials...',
  'Loading your workspace...',
  'Preparing dashboard...',
];

function LoginTransitionOverlay({ currentStep }: { currentStep: number }) {
  const progress = ((currentStep + 1) / LOGIN_STEPS.length) * 100;

  return (
    <Fade in>
      <Box
        sx={{
          position: 'fixed',
          inset: 0,
          bgcolor: '#F0FDFA',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
        }}
      >
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontWeight: 'bold',
            fontSize: '1.4rem',
            mb: 3,
          }}
        >
          V
        </Box>

        <Box sx={{ width: 320, mb: 3 }}>
          <LinearProgress
            variant="determinate"
            value={progress}
            sx={{
              height: 6,
              borderRadius: 3,
              bgcolor: '#CCFBF1',
              '& .MuiLinearProgress-bar': {
                borderRadius: 3,
                background: 'linear-gradient(90deg, #0D9488, #2DD4BF)',
                transition: 'transform 0.4s ease',
              },
            }}
          />
        </Box>

        <Box sx={{ width: 280 }}>
          {LOGIN_STEPS.map((step, idx) => (
            <Box
              key={step}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                py: 0.5,
                opacity: idx <= currentStep ? 1 : 0.3,
                transition: 'opacity 0.3s ease',
              }}
            >
              {idx < currentStep ? (
                <Check sx={{ fontSize: 18, color: '#0D9488' }} />
              ) : idx === currentStep ? (
                <CircularProgress size={16} sx={{ color: '#0D9488' }} />
              ) : (
                <Box sx={{ width: 18, height: 18 }} />
              )}
              <Typography
                variant="body2"
                sx={{
                  color: idx <= currentStep ? '#1F2937' : '#9CA3AF',
                  fontWeight: idx === currentStep ? 600 : 400,
                }}
              >
                {step}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </Fade>
  );
}

export default function LoginPage() {
  const [formData, setFormData] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [transitionStep, setTransitionStep] = useState(0);
  const { login, isLoading, error, clearError } = useAuthStore();
  const router = useRouter();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) clearError();
  };

  // Animate through steps after successful login
  useEffect(() => {
    if (!loginSuccess) return;
    if (transitionStep >= LOGIN_STEPS.length - 1) {
      router.push('/dashboard');
      return;
    }
    const timer = setTimeout(() => {
      setTransitionStep((s) => s + 1);
    }, 600);
    return () => clearTimeout(timer);
  }, [loginSuccess, transitionStep, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await login(formData);
      setLoginSuccess(true);
    } catch {
      // Error handled by store
    }
  };

  if (loginSuccess) {
    return <LoginTransitionOverlay currentStep={transitionStep} />;
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: '#F0FDFA',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Decorative gradient blobs */}
      <Box
        sx={{
          position: 'absolute',
          top: '-20%',
          right: '-10%',
          width: 500,
          height: 500,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(13, 148, 136, 0.12) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <Box
        sx={{
          position: 'absolute',
          bottom: '-15%',
          left: '-5%',
          width: 400,
          height: 400,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(45, 212, 191, 0.1) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <Box sx={{ width: '100%', maxWidth: 420, px: 2, position: 'relative', zIndex: 1 }}>
        <Paper
          elevation={0}
          sx={{
            p: 5,
            borderRadius: '20px',
            border: '1px solid #CCFBF1',
            bgcolor: 'background.paper',
            boxShadow: '0 4px 24px rgba(13, 148, 136, 0.08)',
          }}
        >
          <Box sx={{ textAlign: 'center', mb: 4 }}>
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                fontWeight: 'bold',
                fontSize: '1.4rem',
                mb: 2,
              }}
            >
              V
            </Box>
            <Typography component="h1" variant="h4" fontWeight={800} gutterBottom>
              Velorize
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Democratizing Demand Planning
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              margin="normal"
              required
              fullWidth
              id="username"
              label="Username"
              name="username"
              autoComplete="username"
              autoFocus
              value={formData.username}
              onChange={handleChange}
              disabled={isLoading}
            />
            <TextField
              margin="normal"
              required
              fullWidth
              name="password"
              label="Password"
              type={showPassword ? 'text' : 'password'}
              id="password"
              autoComplete="current-password"
              value={formData.password}
              onChange={handleChange}
              disabled={isLoading}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              sx={{
                mt: 3,
                mb: 2,
                py: 1.2,
                fontWeight: 600,
                fontSize: '0.95rem',
              }}
              disabled={isLoading || !formData.username || !formData.password}
              startIcon={isLoading ? <CircularProgress size={20} /> : null}
            >
              {isLoading ? 'Signing In...' : 'Sign In'}
            </Button>

            <Box sx={{ mt: 3, p: 2, bgcolor: '#F0FDFA', borderRadius: '12px', border: '1px solid #CCFBF1' }}>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5, fontWeight: 600 }}>
                Demo Credentials
              </Typography>
              <Typography variant="caption" display="block" color="text.secondary">
                Admin: admin / admin123
              </Typography>
              <Typography variant="caption" display="block" color="text.secondary">
                S&OP Leader: sop_leader / sop123
              </Typography>
              <Typography variant="caption" display="block" color="text.secondary">
                Viewer: viewer / viewer123
              </Typography>
            </Box>
          </Box>
        </Paper>

        <Typography variant="caption" color="text.disabled" align="center" display="block" sx={{ mt: 3 }}>
          From Chaos to Clarity. Your First Lap of S&OP.
        </Typography>
      </Box>
    </Box>
  );
}
