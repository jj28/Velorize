'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Button,
  TextField,
  Switch,
  FormControlLabel,
  Divider,
  Avatar,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Paper,
  Typography,
} from '@mui/material';
import {
  Person,
  Security,
  Notifications,
  Business,
  Settings as SettingsIcon,
  ChevronRight,
  Warehouse,
  Add,
  Delete as DeleteIcon,
  Edit as EditIcon,
} from '@mui/icons-material';
import { useAuthStore } from '../../store/authStore';
import { useRouter } from 'next/navigation';
import { PageHeader, ConfirmDialog } from '@/components/common';
import { usersApi, storageLocationsApi } from '../../lib/api/apiClient';
import type { StorageLocation } from '@/types/planning';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const { isAuthenticated, user } = useAuthStore();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState('profile');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const [profileForm, setProfileForm] = useState({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
    email: user?.email || '',
  });

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });

  const [notificationSettings, setNotificationSettings] = useState({
    email_notifications: true,
    push_notifications: true,
    inventory_alerts: true,
    forecast_alerts: true,
    system_maintenance: true,
  });

  const [systemSettings, setSystemSettings] = useState({
    language: 'en',
    timezone: 'Asia/Kuala_Lumpur',
    currency: 'MYR',
    date_format: 'DD/MM/YYYY',
  });

  const [companySettings, setCompanySettings] = useState({
    company_name: 'Velorize Foods Sdn Bhd',
    business_registration: '123456789',
    tax_id: 'GST-123456',
    address: '123 Business Park, Kuala Lumpur',
    phone: '+60 3-1234 5678',
    email: 'contact@velorize.com',
  });

  const [saving, setSaving] = useState(false);

  // Storage Locations state
  const [storageLocations, setStorageLocations] = useState<StorageLocation[]>([]);
  const [locLoading, setLocLoading] = useState(false);
  const [locForm, setLocForm] = useState({ name: '', description: '' });
  const [locEditId, setLocEditId] = useState<number | null>(null);
  const [locAddOpen, setLocAddOpen] = useState(false);
  const [locDeleteTarget, setLocDeleteTarget] = useState<number | null>(null);

  useEffect(() => {
    if (isAuthenticated && activeSection === 'storage_locations') {
      loadStorageLocations();
    }
  }, [isAuthenticated, activeSection]);

  const loadStorageLocations = async () => {
    try {
      setLocLoading(true);
      const result = await storageLocationsApi.list();
      setStorageLocations(result);
    } catch {
      toast.error('Failed to load storage locations');
    } finally {
      setLocLoading(false);
    }
  };

  const handleSaveLocation = async () => {
    if (!locForm.name.trim()) { toast.error('Name is required'); return; }
    try {
      setSaving(true);
      if (locEditId) {
        await storageLocationsApi.update(locEditId, locForm);
        toast.success('Location updated');
      } else {
        await storageLocationsApi.create(locForm);
        toast.success('Location created');
      }
      setLocAddOpen(false);
      setLocEditId(null);
      setLocForm({ name: '', description: '' });
      loadStorageLocations();
    } catch {
      toast.error('Failed to save location');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLocation = async () => {
    if (!locDeleteTarget) return;
    try {
      await storageLocationsApi.delete(locDeleteTarget);
      toast.success('Location deleted');
      setLocDeleteTarget(null);
      loadStorageLocations();
    } catch {
      toast.error('Failed to delete location');
    }
  };

  const handleToggleActive = async (loc: StorageLocation) => {
    try {
      await storageLocationsApi.update(loc.id, { is_active: !loc.is_active });
      loadStorageLocations();
    } catch {
      toast.error('Failed to update location');
    }
  };

  const handleSaveProfile = async () => {
    try {
      setSaving(true);
      await usersApi.updateMe(profileForm);
      toast.success('Profile updated');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      toast.error('Passwords do not match');
      return;
    }
    if (passwordForm.new_password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    try {
      setSaving(true);
      await usersApi.updateMe({ password: passwordForm.new_password });
      toast.success('Password updated');
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
    } catch {
      toast.error('Failed to update password');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotifications = () => {
    toast.success('Notification preferences saved');
  };

  const handleSaveSystem = () => {
    toast.success('System configuration saved');
  };

  const handleSaveCompany = () => {
    toast.success('Company details saved');
  };

  const getRoleColor = (role: string) => {
    const colors: Record<string, 'error' | 'warning' | 'info' | 'default'> = {
      admin: 'error',
      sop_leader: 'warning',
      viewer: 'info',
    };
    return colors[role] || 'default';
  };

  const navItems = [
    { id: 'profile', label: 'Profile', icon: <Person />, description: 'Personal information and contact details' },
    { id: 'security', label: 'Security', icon: <Security />, description: 'Password and account security' },
    { id: 'notifications', label: 'Notifications', icon: <Notifications />, description: 'Email and push notification preferences' },
    { id: 'system', label: 'System', icon: <SettingsIcon />, description: 'Language, timezone, and display settings' },
    { id: 'company', label: 'Company', icon: <Business />, description: 'Company details and business information' },
    { id: 'storage_locations', label: 'Storage Locations', icon: <Warehouse />, description: 'Manage warehouse storage locations for inventory' },
  ];

  return (
    <Box>
      <PageHeader
        title="Settings"
        subtitle="Manage your account settings and preferences."
        breadcrumbs={[{ label: 'System', href: '/dashboard' }, { label: 'Settings' }]}
      />

      <Grid container spacing={3}>
        {/* Sidebar Navigation */}
        <Grid item xs={12} md={3}>
          <Paper variant="outlined" sx={{ overflow: 'hidden', borderRadius: '12px' }}>
            <List component="nav" disablePadding>
              {navItems.map((item, idx) => (
                <React.Fragment key={item.id}>
                  <ListItemButton
                    selected={activeSection === item.id}
                    onClick={() => setActiveSection(item.id)}
                    sx={{
                      py: 1.5,
                      borderLeft: activeSection === item.id ? '3px solid' : '3px solid transparent',
                      borderColor: 'primary.main',
                      '&.Mui-selected': { bgcolor: 'rgba(37, 99, 235, 0.08)' },
                      '&.Mui-selected:hover': { bgcolor: 'rgba(37, 99, 235, 0.12)' },
                    }}
                  >
                    <ListItemIcon sx={{ color: activeSection === item.id ? 'primary.main' : 'text.secondary', minWidth: 36 }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText
                      primary={item.label}
                      primaryTypographyProps={{
                        fontSize: '0.875rem',
                        fontWeight: activeSection === item.id ? 600 : 500,
                        color: activeSection === item.id ? 'primary.main' : 'text.primary',
                      }}
                    />
                    {activeSection === item.id && <ChevronRight color="primary" fontSize="small" />}
                  </ListItemButton>
                  {idx < navItems.length - 1 && <Divider />}
                </React.Fragment>
              ))}
            </List>
          </Paper>
        </Grid>

        {/* Content Area */}
        <Grid item xs={12} md={9}>
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" fontWeight={700} gutterBottom>
              {navItems.find((i) => i.id === activeSection)?.label}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {navItems.find((i) => i.id === activeSection)?.description}
            </Typography>
          </Box>

          {/* Profile Section */}
          {activeSection === 'profile' && (
            <Grid container spacing={3}>
              <Grid item xs={12} md={4}>
                <Card variant="outlined" sx={{ borderRadius: '12px' }}>
                  <CardContent sx={{ textAlign: 'center', py: 4 }}>
                    <Avatar
                      sx={{ width: 80, height: 80, mx: 'auto', mb: 2, fontSize: '2rem', bgcolor: 'primary.main' }}
                    >
                      {user?.first_name?.[0]}{user?.last_name?.[0]}
                    </Avatar>
                    <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                      {user?.first_name} {user?.last_name}
                    </Typography>
                    <Chip
                      label={user?.role?.replace('_', ' ').toUpperCase()}
                      color={getRoleColor(user?.role || '')}
                      size="small"
                      sx={{ fontWeight: 600 }}
                    />
                    <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>
                      @{user?.username}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} md={8}>
                <Card variant="outlined" sx={{ borderRadius: '12px' }}>
                  <CardContent>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom sx={{ mb: 2 }}>
                      Personal Details
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          size="small"
                          label="First Name"
                          value={profileForm.first_name}
                          onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Last Name"
                          value={profileForm.last_name}
                          onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Email"
                          type="email"
                          value={profileForm.email}
                          onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <Button variant="contained" size="small" onClick={handleSaveProfile} disabled={saving}>
                            Save Changes
                          </Button>
                        </Box>
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          )}

          {/* Security Section */}
          {activeSection === 'security' && (
            <Grid container spacing={3}>
              <Grid item xs={12} md={7}>
                <Card variant="outlined" sx={{ borderRadius: '12px' }}>
                  <CardContent>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom sx={{ mb: 2 }}>
                      Change Password
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Current Password"
                          type={showPassword ? 'text' : 'password'}
                          value={passwordForm.current_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })}
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          size="small"
                          label="New Password"
                          type={showPassword ? 'text' : 'password'}
                          value={passwordForm.new_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                          helperText="Minimum 8 characters"
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Confirm New Password"
                          type={showPassword ? 'text' : 'password'}
                          value={passwordForm.confirm_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <FormControlLabel
                          control={<Switch checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} size="small" />}
                          label={<Typography variant="body2">Show passwords</Typography>}
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <Button variant="contained" size="small" onClick={handleChangePassword} disabled={saving}>
                            Update Password
                          </Button>
                        </Box>
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} md={5}>
                <Card variant="outlined" sx={{ borderRadius: '12px' }}>
                  <CardContent>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom sx={{ mb: 2 }}>
                      Account Info
                    </Typography>
                    <List disablePadding>
                      <ListItemButton disableGutters divider sx={{ py: 1 }}>
                        <ListItemText
                          primary="Account Created"
                          secondary={user?.created_at ? new Date(user.created_at).toLocaleDateString() : 'Unknown'}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                          secondaryTypographyProps={{ variant: 'caption' }}
                        />
                      </ListItemButton>
                      <ListItemButton disableGutters sx={{ py: 1 }}>
                        <ListItemText
                          primary="Role"
                          secondary={user?.role?.replace('_', ' ').toUpperCase() || 'Unknown'}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                          secondaryTypographyProps={{ variant: 'caption' }}
                        />
                      </ListItemButton>
                    </List>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          )}

          {/* Notifications Section */}
          {activeSection === 'notifications' && (
            <Card variant="outlined" sx={{ borderRadius: '12px' }}>
              <CardContent>
                <Typography variant="subtitle2" fontWeight={600} gutterBottom sx={{ mb: 2 }}>
                  Notification Preferences
                </Typography>
                <Grid container spacing={3}>
                  <Grid item xs={12} md={6}>
                    <Typography variant="caption" color="primary" fontWeight={600} gutterBottom display="block" sx={{ mb: 1 }}>
                      Channels
                    </Typography>
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={notificationSettings.email_notifications}
                          onChange={(e) => setNotificationSettings({ ...notificationSettings, email_notifications: e.target.checked })}
                        />
                      }
                      label={<Typography variant="body2">Email notifications</Typography>}
                    />
                    <br />
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={notificationSettings.push_notifications}
                          onChange={(e) => setNotificationSettings({ ...notificationSettings, push_notifications: e.target.checked })}
                        />
                      }
                      label={<Typography variant="body2">Browser push notifications</Typography>}
                    />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <Typography variant="caption" color="primary" fontWeight={600} gutterBottom display="block" sx={{ mb: 1 }}>
                      Alert Types
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            checked={notificationSettings.inventory_alerts}
                            onChange={(e) => setNotificationSettings({ ...notificationSettings, inventory_alerts: e.target.checked })}
                          />
                        }
                        label={<Typography variant="body2">Inventory alerts (Low stock, Expiry)</Typography>}
                      />
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            checked={notificationSettings.forecast_alerts}
                            onChange={(e) => setNotificationSettings({ ...notificationSettings, forecast_alerts: e.target.checked })}
                          />
                        }
                        label={<Typography variant="body2">Forecast updates & accuracy alerts</Typography>}
                      />
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            checked={notificationSettings.system_maintenance}
                            onChange={(e) => setNotificationSettings({ ...notificationSettings, system_maintenance: e.target.checked })}
                          />
                        }
                        label={<Typography variant="body2">System maintenance</Typography>}
                      />
                    </Box>
                  </Grid>
                  <Grid item xs={12}>
                    <Divider sx={{ mb: 2 }} />
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <Button variant="contained" size="small" onClick={handleSaveNotifications}>
                        Save Preferences
                      </Button>
                    </Box>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          )}

          {/* System Section */}
          {activeSection === 'system' && (
            <Card variant="outlined" sx={{ borderRadius: '12px' }}>
              <CardContent>
                <Typography variant="subtitle2" fontWeight={600} gutterBottom sx={{ mb: 2 }}>
                  System Configuration
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Language</InputLabel>
                      <Select value={systemSettings.language} label="Language" onChange={(e) => setSystemSettings({ ...systemSettings, language: e.target.value })}>
                        <MenuItem value="en">English</MenuItem>
                        <MenuItem value="ms">Bahasa Malaysia</MenuItem>
                        <MenuItem value="zh">Chinese</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Timezone</InputLabel>
                      <Select value={systemSettings.timezone} label="Timezone" onChange={(e) => setSystemSettings({ ...systemSettings, timezone: e.target.value })}>
                        <MenuItem value="Asia/Kuala_Lumpur">Asia/Kuala Lumpur (GMT+8)</MenuItem>
                        <MenuItem value="Asia/Singapore">Asia/Singapore (GMT+8)</MenuItem>
                        <MenuItem value="Asia/Bangkok">Asia/Bangkok (GMT+7)</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Currency</InputLabel>
                      <Select value={systemSettings.currency} label="Currency" onChange={(e) => setSystemSettings({ ...systemSettings, currency: e.target.value })}>
                        <MenuItem value="MYR">Malaysian Ringgit (MYR)</MenuItem>
                        <MenuItem value="SGD">Singapore Dollar (SGD)</MenuItem>
                        <MenuItem value="USD">US Dollar (USD)</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Date Format</InputLabel>
                      <Select value={systemSettings.date_format} label="Date Format" onChange={(e) => setSystemSettings({ ...systemSettings, date_format: e.target.value })}>
                        <MenuItem value="DD/MM/YYYY">DD/MM/YYYY</MenuItem>
                        <MenuItem value="MM/DD/YYYY">MM/DD/YYYY</MenuItem>
                        <MenuItem value="YYYY-MM-DD">YYYY-MM-DD</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                      <Button variant="contained" size="small" onClick={handleSaveSystem}>
                        Save Configuration
                      </Button>
                    </Box>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          )}

          {/* Company Section */}
          {activeSection === 'company' && (
            <Card variant="outlined" sx={{ borderRadius: '12px' }}>
              <CardContent>
                <Typography variant="subtitle2" fontWeight={600} gutterBottom sx={{ mb: 2 }}>
                  Company Details
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} md={6}>
                    <TextField fullWidth size="small" label="Company Name" value={companySettings.company_name} onChange={(e) => setCompanySettings({ ...companySettings, company_name: e.target.value })} />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField fullWidth size="small" label="Business Registration" value={companySettings.business_registration} onChange={(e) => setCompanySettings({ ...companySettings, business_registration: e.target.value })} />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField fullWidth size="small" label="Tax ID / GST Number" value={companySettings.tax_id} onChange={(e) => setCompanySettings({ ...companySettings, tax_id: e.target.value })} />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField fullWidth size="small" label="Phone" value={companySettings.phone} onChange={(e) => setCompanySettings({ ...companySettings, phone: e.target.value })} />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField fullWidth size="small" label="Address" multiline rows={2} value={companySettings.address} onChange={(e) => setCompanySettings({ ...companySettings, address: e.target.value })} />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField fullWidth size="small" label="Email" type="email" value={companySettings.email} onChange={(e) => setCompanySettings({ ...companySettings, email: e.target.value })} />
                  </Grid>
                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                      <Button variant="contained" size="small" onClick={handleSaveCompany}>
                        Save Company Details
                      </Button>
                    </Box>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          )}

          {/* Storage Locations Section */}
          {activeSection === 'storage_locations' && (
            <Card variant="outlined" sx={{ borderRadius: '12px' }}>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Typography variant="subtitle2" fontWeight={600}>
                    Storage Locations
                  </Typography>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<Add />}
                    onClick={() => { setLocEditId(null); setLocForm({ name: '', description: '' }); setLocAddOpen(true); }}
                  >
                    Add Location
                  </Button>
                </Box>

                {locLoading ? (
                  <Typography variant="body2" color="text.secondary">Loading...</Typography>
                ) : storageLocations.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No storage locations yet. Add one to get started.</Typography>
                ) : (
                  <List disablePadding>
                    {storageLocations.map((loc, idx) => (
                      <React.Fragment key={loc.id}>
                        <Box sx={{ display: 'flex', alignItems: 'center', py: 1.5, gap: 2 }}>
                          <Box sx={{ flexGrow: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography variant="body2" fontWeight={600}>{loc.name}</Typography>
                              <Chip
                                label={loc.is_active ? 'Active' : 'Inactive'}
                                size="small"
                                color={loc.is_active ? 'success' : 'default'}
                                sx={{ height: 18, fontSize: '0.65rem' }}
                              />
                            </Box>
                            {loc.description && (
                              <Typography variant="caption" color="text.secondary">{loc.description}</Typography>
                            )}
                          </Box>
                          <Switch
                            size="small"
                            checked={loc.is_active}
                            onChange={() => handleToggleActive(loc)}
                          />
                          <Button
                            size="small"
                            startIcon={<EditIcon />}
                            onClick={() => { setLocEditId(loc.id); setLocForm({ name: loc.name, description: loc.description || '' }); setLocAddOpen(true); }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="small"
                            color="error"
                            startIcon={<DeleteIcon />}
                            onClick={() => setLocDeleteTarget(loc.id)}
                          >
                            Delete
                          </Button>
                        </Box>
                        {idx < storageLocations.length - 1 && <Divider />}
                      </React.Fragment>
                    ))}
                  </List>
                )}

                {/* Add/Edit Dialog */}
                {locAddOpen && (
                  <Box sx={{ mt: 3, p: 2, border: '1px solid', borderColor: 'divider', borderRadius: '8px', bgcolor: 'grey.50' }}>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                      {locEditId ? 'Edit Location' : 'New Location'}
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={5}>
                        <TextField
                          fullWidth size="small" label="Name" required
                          value={locForm.name}
                          onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                          placeholder="e.g. Cold Room, Dry Store"
                        />
                      </Grid>
                      <Grid item xs={12} md={7}>
                        <TextField
                          fullWidth size="small" label="Description (optional)"
                          value={locForm.description}
                          onChange={(e) => setLocForm({ ...locForm, description: e.target.value })}
                          placeholder="e.g. Temperature-controlled at 4°C"
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                          <Button size="small" variant="outlined" onClick={() => { setLocAddOpen(false); setLocEditId(null); }}>Cancel</Button>
                          <Button size="small" variant="contained" onClick={handleSaveLocation} disabled={saving}>
                            {locEditId ? 'Update' : 'Create'}
                          </Button>
                        </Box>
                      </Grid>
                    </Grid>
                  </Box>
                )}
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>

      <ConfirmDialog
        open={locDeleteTarget !== null}
        onClose={() => setLocDeleteTarget(null)}
        onConfirm={handleDeleteLocation}
        title="Delete Storage Location"
        message="Are you sure you want to delete this storage location? Existing inventory batches that reference it will retain the location name as text."
        confirmColor="error"
        confirmLabel="Delete"
      />
    </Box>
  );
}
