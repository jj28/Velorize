'use client';

import React from 'react';
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Divider,
  Collapse,
  Tooltip,
  IconButton,
} from '@mui/material';
import {
  Dashboard,
  Inventory,
  LocalShipping,
  TrendingUp,
  Settings,
  ExpandLess,
  ExpandMore,
  AccountTree,
  AutoGraph,
  Category,
  Store,
  Business,
  Shield,
  ShoppingCart,
  Receipt,
  BarChart,
  History,
  Warning,
  ChevronLeft,
  ChevronRight,
  GridView,
  Assessment,
} from '@mui/icons-material';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '../../store/authStore';
import {
  SIDEBAR_WIDTH,
  SIDEBAR_COLLAPSED,
  SIDEBAR_ACTIVE_BG,
  SIDEBAR_ACTIVE_COLOR,
  SIDEBAR_HOVER_BG,
  SIDEBAR_TEXT,
  SIDEBAR_TEXT_ACTIVE,
} from '@/styles/theme';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onMobileClose?: () => void;
}

interface NavItem {
  label: string;
  path?: string;
  icon: React.ElementType;
  badge?: string;
  children?: NavItem[];
  roles?: string[];
}

const navigationItems: NavItem[] = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    icon: Dashboard,
  },
  {
    label: 'Executive Dashboard',
    path: '/executive-dashboard',
    icon: Assessment,
  },
  {
    label: 'Planning',
    icon: TrendingUp,
    children: [
      { label: 'Forecast', path: '/forecast', icon: TrendingUp },
      { label: 'Coverage', path: '/coverage', icon: Shield },
      { label: 'Coverage Matrix', path: '/coverage-matrix', icon: GridView },
      { label: 'PO Recommendations', path: '/po-recommendations', icon: ShoppingCart },
      { label: 'Margins', path: '/margins', icon: BarChart },
      { label: 'AOP Tracker', path: '/aop', icon: AutoGraph },
      { label: 'Expiry Risks', path: '/expiration', icon: Warning },
      { label: 'Safety Stock', path: '/safety-stock', icon: Shield },
    ],
  },
  {
    label: 'Master Data',
    icon: Category,
    children: [
      { label: 'Finished Goods', path: '/finished-goods', icon: Inventory },
      { label: 'Raw Materials', path: '/raw-materials', icon: Category },
      { label: 'Suppliers', path: '/suppliers', icon: LocalShipping },
      { label: 'Bill of Materials', path: '/bom', icon: AccountTree },
      { label: 'AOP Targets', path: '/aop-targets', icon: AutoGraph },
    ],
  },
  {
    label: 'Operations',
    icon: Store,
    children: [
      { label: 'Inventory', path: '/inventory', icon: Store },
      { label: 'Purchase Orders', path: '/purchase-orders', icon: Receipt },
      { label: 'Sales History', path: '/sales-history', icon: History },
    ],
  },
  {
    label: 'System',
    icon: Settings,
    children: [
      { label: 'Users', path: '/users', icon: Business, roles: ['admin'] },
      { label: 'Settings', path: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar({ collapsed, onToggleCollapse, onMobileClose }: SidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuthStore();
  const [openSections, setOpenSections] = React.useState<string[]>([]);

  React.useEffect(() => {
    const currentSection = navigationItems.find((item) =>
      item.children?.some((child) => pathname.startsWith(child.path || ''))
    );
    if (currentSection && !openSections.includes(currentSection.label)) {
      setOpenSections((prev) => [...prev, currentSection.label]);
    }
  }, [pathname]);

  const handleSectionToggle = (section: string) => {
    if (collapsed) return;
    setOpenSections((prev) =>
      prev.includes(section) ? prev.filter((s) => s !== section) : [...prev, section]
    );
  };

  const handleNavigation = (path: string) => {
    router.push(path);
    onMobileClose?.();
  };

  const isPathActive = (path: string) => {
    if (path === '/dashboard') return pathname === '/dashboard' || pathname === '/';
    return pathname.startsWith(path);
  };

  const hasPermission = (roles?: string[]) => {
    if (!roles || !user) return true;
    return roles.includes(user.role);
  };

  const renderNavItem = (item: NavItem, depth = 0) => {
    if (!hasPermission(item.roles)) return null;

    const isActive = item.path ? isPathActive(item.path) : false;
    const isOpen = openSections.includes(item.label);
    const hasChildren = item.children && item.children.length > 0;

    if (hasChildren) {
      const hasActiveChild = item.children?.some((c) => c.path && isPathActive(c.path));

      if (collapsed) {
        return (
          <React.Fragment key={item.label}>
            {item.children?.map((child) => {
              if (!hasPermission(child.roles)) return null;
              const childActive = child.path ? isPathActive(child.path) : false;
              return (
                <Tooltip key={child.label} title={child.label} placement="right" arrow>
                  <ListItem disablePadding>
                    <ListItemButton
                      onClick={() => child.path && handleNavigation(child.path)}
                      sx={{
                        minHeight: 40,
                        justifyContent: 'center',
                        py: 0.75,
                        mx: 0.5,
                        borderRadius: '10px',
                        backgroundColor: childActive ? SIDEBAR_ACTIVE_BG : 'transparent',
                        '&:hover': {
                          backgroundColor: childActive ? SIDEBAR_ACTIVE_BG : SIDEBAR_HOVER_BG,
                        },
                      }}
                    >
                      <ListItemIcon
                        sx={{
                          color: childActive ? SIDEBAR_ACTIVE_COLOR : SIDEBAR_TEXT,
                          minWidth: 0,
                          justifyContent: 'center',
                        }}
                      >
                        <child.icon sx={{ fontSize: 20 }} />
                      </ListItemIcon>
                    </ListItemButton>
                  </ListItem>
                </Tooltip>
              );
            })}
          </React.Fragment>
        );
      }

      return (
        <React.Fragment key={item.label}>
          <ListItem disablePadding>
            <ListItemButton
              onClick={() => handleSectionToggle(item.label)}
              sx={{
                pl: 2,
                py: 0.75,
                borderRadius: '10px',
                mx: 1,
                mb: 0.25,
                color: hasActiveChild ? SIDEBAR_TEXT_ACTIVE : SIDEBAR_TEXT,
                '&:hover': { backgroundColor: SIDEBAR_HOVER_BG },
              }}
            >
              <ListItemIcon sx={{ color: hasActiveChild ? SIDEBAR_ACTIVE_COLOR : SIDEBAR_TEXT, minWidth: 32 }}>
                <item.icon sx={{ fontSize: 20 }} />
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{
                  fontSize: '0.8125rem',
                  fontWeight: hasActiveChild ? 600 : 500,
                  color: hasActiveChild ? SIDEBAR_TEXT_ACTIVE : SIDEBAR_TEXT,
                }}
              />
              {isOpen ? (
                <ExpandLess sx={{ color: '#9CA3AF', fontSize: 18 }} />
              ) : (
                <ExpandMore sx={{ color: '#9CA3AF', fontSize: 18 }} />
              )}
            </ListItemButton>
          </ListItem>
          <Collapse in={isOpen} timeout="auto" unmountOnExit>
            <List component="div" disablePadding>
              {item.children?.map((child) => renderNavItem(child, depth + 1))}
            </List>
          </Collapse>
        </React.Fragment>
      );
    }

    const button = (
      <ListItem key={item.label} disablePadding>
        <ListItemButton
          onClick={() => item.path && handleNavigation(item.path)}
          sx={{
            minHeight: 40,
            py: 0.75,
            borderRadius: '10px',
            mx: collapsed ? 0.5 : 1,
            mb: 0.25,
            pl: collapsed ? undefined : 2 + depth * 1.5,
            justifyContent: collapsed ? 'center' : 'flex-start',
            backgroundColor: isActive ? SIDEBAR_ACTIVE_BG : 'transparent',
            color: isActive ? SIDEBAR_ACTIVE_COLOR : SIDEBAR_TEXT,
            '&:hover': {
              backgroundColor: isActive ? SIDEBAR_ACTIVE_BG : SIDEBAR_HOVER_BG,
            },
          }}
        >
          <ListItemIcon
            sx={{
              color: isActive ? SIDEBAR_ACTIVE_COLOR : SIDEBAR_TEXT,
              minWidth: collapsed ? 0 : 32,
              justifyContent: collapsed ? 'center' : undefined,
            }}
          >
            <item.icon sx={{ fontSize: 20 }} />
          </ListItemIcon>
          {!collapsed && (
            <ListItemText
              primary={item.label}
              primaryTypographyProps={{
                fontSize: '0.8125rem',
                fontWeight: isActive ? 600 : 500,
                color: isActive ? SIDEBAR_ACTIVE_COLOR : SIDEBAR_TEXT_ACTIVE,
              }}
            />
          )}
        </ListItemButton>
      </ListItem>
    );

    if (collapsed) {
      return (
        <Tooltip key={item.label} title={item.label} placement="right" arrow>
          {button}
        </Tooltip>
      );
    }

    return button;
  };

  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#FFFFFF',
        color: SIDEBAR_TEXT_ACTIVE,
        width: collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_WIDTH,
        transition: 'width 200ms ease',
        overflow: 'hidden',
        borderRight: '1px solid #CCFBF1',
      }}
    >
      {/* Header */}
      <Box
        sx={{
          p: collapsed ? 1 : 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'flex-start',
          gap: collapsed ? 0 : 1.5,
          minHeight: 64,
        }}
      >
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontWeight: 'bold',
            fontSize: '1.1rem',
            flexShrink: 0,
          }}
        >
          V
        </Box>
        {!collapsed && (
          <Box sx={{ overflow: 'hidden' }}>
            <Typography variant="subtitle1" fontWeight={700} sx={{ color: SIDEBAR_TEXT_ACTIVE, lineHeight: 1.2 }}>
              Velorize
            </Typography>
            <Typography variant="caption" sx={{ color: SIDEBAR_TEXT, fontSize: '0.7rem' }}>
              S&OP Platform
            </Typography>
          </Box>
        )}
      </Box>

      <Divider sx={{ borderColor: '#CCFBF1' }} />

      {/* Navigation */}
      <Box sx={{ flexGrow: 1, overflowY: 'auto', overflowX: 'hidden', py: 1 }}>
        <List disablePadding>{navigationItems.map((item) => renderNavItem(item))}</List>
      </Box>

      {/* Collapse Toggle */}
      <Divider sx={{ borderColor: '#CCFBF1' }} />
      <Box sx={{ p: 1, display: 'flex', justifyContent: 'center' }}>
        <IconButton
          onClick={onToggleCollapse}
          size="small"
          sx={{
            color: '#9CA3AF',
            '&:hover': { color: SIDEBAR_ACTIVE_COLOR, backgroundColor: SIDEBAR_HOVER_BG },
          }}
        >
          {collapsed ? <ChevronRight fontSize="small" /> : <ChevronLeft fontSize="small" />}
        </IconButton>
      </Box>
    </Box>
  );
}
