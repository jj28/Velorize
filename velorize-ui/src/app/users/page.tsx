'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box,
  Alert,
  Grid,
  Button,
  TextField,
  IconButton,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  InputAdornment,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { Add, Edit, Delete, Visibility, VisibilityOff } from '@mui/icons-material';
import { Person, CheckCircle, Block } from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, StatCard, StatCardSkeleton, StatusChip, FormDialog, ConfirmDialog } from '@/components/common';
import { usersApi } from '../../lib/api/apiClient';
import type { User } from '../../lib/api/apiClient';
import toast from 'react-hot-toast';

interface UserFormData {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  password: string;
  confirm_password: string;
}

const emptyForm: UserFormData = {
  username: '',
  email: '',
  first_name: '',
  last_name: '',
  role: 'viewer',
  password: '',
  confirm_password: '',
};

export default function UsersPage() {
  const { isAuthenticated, user: currentUser } = useAuthStore();
  const router = useRouter();
  const [data, setData] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<UserFormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setData(await usersApi.list());
    } catch {
      setError('Failed to load users. You may not have admin permissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, loadData]);

  const stats = useMemo(() => {
    const active = data.filter((u) => u.is_active).length;
    const admins = data.filter((u) => u.role === 'admin').length;
    const inactive = data.filter((u) => !u.is_active).length;
    return { total: data.length, active, admins, inactive };
  }, [data]);

  const handleAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowPassword(false);
    setDialogOpen(true);
  };

  const handleEdit = (row: User) => {
    setEditingId(row.id);
    setForm({
      username: row.username,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      role: row.role,
      password: '',
      confirm_password: '',
    });
    setShowPassword(false);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await usersApi.delete(deleteTarget);
      toast.success('User deleted');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Failed to delete user');
    }
  };

  const handleSave = async () => {
    if (!form.username || !form.email || !form.first_name || !form.last_name) {
      toast.error('Please fill in all required fields');
      return;
    }
    if (!editingId && !form.password) {
      toast.error('Password is required for new users');
      return;
    }
    if (form.password && form.password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    if (form.password && form.password !== form.confirm_password) {
      toast.error('Passwords do not match');
      return;
    }
    try {
      setSaving(true);
      const payload: Record<string, any> = {
        username: form.username,
        email: form.email,
        first_name: form.first_name,
        last_name: form.last_name,
        role: form.role,
      };
      if (form.password) payload.password = form.password;

      if (editingId) {
        await usersApi.update(editingId, payload);
        toast.success('User updated');
      } else {
        await usersApi.create(payload);
        toast.success('User created');
      }
      setDialogOpen(false);
      loadData();
    } catch {
      toast.error(editingId ? 'Failed to update user' : 'Failed to create user');
    } finally {
      setSaving(false);
    }
  };

  const columns: GridColDef[] = [
    { field: 'username', headerName: 'Username', flex: 0.8, minWidth: 110 },
    { field: 'email', headerName: 'Email', flex: 1.3, minWidth: 180 },
    { field: 'first_name', headerName: 'First Name', flex: 0.8, minWidth: 100 },
    { field: 'last_name', headerName: 'Last Name', flex: 0.8, minWidth: 100 },
    {
      field: 'role',
      headerName: 'Role',
      flex: 0.8,
      minWidth: 110,
      renderCell: (params) => {
        const role = params.value as string;
        const status = role === 'admin' ? 'CRITICAL' : role === 'sop_leader' ? 'LOW' : 'OK';
        return <StatusChip status={status} label={role.replace('_', ' ').toUpperCase()} />;
      },
    },
    {
      field: 'is_active',
      headerName: 'Status',
      flex: 0.6,
      minWidth: 90,
      renderCell: (params) => <StatusChip status={params.value ? 'active' : 'inactive'} />,
    },
    {
      field: 'created_at',
      headerName: 'Created',
      flex: 0.8,
      minWidth: 100,
      valueFormatter: (v: string) => new Date(v).toLocaleDateString(),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      flex: 0.6,
      minWidth: 90,
      sortable: false,
      filterable: false,
      renderCell: (params) => (
        <Box>
          <IconButton size="small" onClick={() => handleEdit(params.row)}>
            <Edit fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            color="error"
            onClick={() => setDeleteTarget(params.row.id)}
            disabled={params.row.id === currentUser?.id}
          >
            <Delete fontSize="small" />
          </IconButton>
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="User Management"
        subtitle="Manage system users, roles, and permissions."
        breadcrumbs={[{ label: 'System', href: '/dashboard' }, { label: 'Users' }]}
        onRefresh={loadData}
        loading={loading}
        actions={
          <Button variant="contained" size="small" startIcon={<Add />} onClick={handleAdd}>
            Add User
          </Button>
        }
      />

      {error && (
        <Alert severity="warning" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {[
          { title: 'TOTAL USERS', value: stats.total, icon: Person, color: 'primary' as const, sub: 'All accounts' },
          { title: 'ACTIVE', value: stats.active, icon: CheckCircle, color: 'success' as const, sub: 'Active accounts' },
          { title: 'ADMINS', value: stats.admins, icon: Person, color: 'warning' as const, sub: 'Admin role' },
          { title: 'INACTIVE', value: stats.inactive, icon: Block, color: 'error' as const, sub: 'Disabled accounts' },
        ].map((c) => (
          <Grid item xs={12} sm={6} md={3} key={c.title}>
            {loading ? <StatCardSkeleton /> : <StatCard title={c.title} value={c.value} icon={c.icon} color={c.color} subtitle={c.sub} />}
          </Grid>
        ))}
      </Grid>

      <Box sx={{ height: 550, width: '100%' }}>
        <DataGrid
          rows={data}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
            sorting: { sortModel: [{ field: 'username', sort: 'asc' }] },
          }}
          disableRowSelectionOnClick
          sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}
        />
      </Box>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSave}
        title={editingId ? 'Edit User' : 'Add User'}
        subtitle={editingId ? 'Update user details and role.' : 'Create a new user account.'}
        loading={saving}
      >
        <TextField
          label="Username"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          required
          fullWidth
          disabled={!!editingId}
          helperText={editingId ? 'Username cannot be changed' : undefined}
        />
        <Grid container spacing={2}>
          <Grid item xs={6}>
            <TextField
              label="First Name"
              value={form.first_name}
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              required
              fullWidth
            />
          </Grid>
          <Grid item xs={6}>
            <TextField
              label="Last Name"
              value={form.last_name}
              onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              required
              fullWidth
            />
          </Grid>
        </Grid>
        <TextField
          label="Email"
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
          fullWidth
        />
        <FormControl fullWidth required>
          <InputLabel>Role</InputLabel>
          <Select value={form.role} label="Role" onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <MenuItem value="viewer">Viewer — Read-only access</MenuItem>
            <MenuItem value="sop_leader">S&OP Leader — Planning & forecasting</MenuItem>
            <MenuItem value="admin">Admin — Full system access</MenuItem>
          </Select>
        </FormControl>
        <TextField
          label={editingId ? 'New Password (leave empty to keep current)' : 'Password'}
          type={showPassword ? 'text' : 'password'}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required={!editingId}
          fullWidth
          helperText="Minimum 8 characters"
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" size="small">
                  {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
        {(form.password || !editingId) && (
          <TextField
            label="Confirm Password"
            type={showPassword ? 'text' : 'password'}
            value={form.confirm_password}
            onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
            required={!editingId || !!form.password}
            fullWidth
          />
        )}
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete User"
        message="Are you sure you want to delete this user? This action cannot be undone."
        confirmColor="error"
      />
    </Box>
  );
}
