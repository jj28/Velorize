import { createTheme } from '@mui/material/styles';

// Layout constants
export const SIDEBAR_WIDTH = 280;
export const SIDEBAR_COLLAPSED = 64;
export const HEADER_HEIGHT = 64;

// Sidebar design tokens
export const SIDEBAR_ACTIVE_BG = '#F0FDFA';
export const SIDEBAR_ACTIVE_COLOR = '#0D9488';
export const SIDEBAR_HOVER_BG = '#F0FDFA';
export const SIDEBAR_TEXT = '#6B7280';
export const SIDEBAR_TEXT_ACTIVE = '#1F2937';

const theme = createTheme({
  palette: {
    primary: {
      main: '#0D9488',
      light: '#2DD4BF',
      dark: '#0F766E',
      contrastText: '#fff',
    },
    secondary: {
      main: '#6B7280',
      light: '#9CA3AF',
      dark: '#4B5563',
      contrastText: '#fff',
    },
    success: {
      main: '#10B981',
      light: '#6EE7B7',
      dark: '#059669',
    },
    warning: {
      main: '#F59E0B',
      light: '#FCD34D',
      dark: '#D97706',
    },
    error: {
      main: '#EF4444',
      light: '#FCA5A5',
      dark: '#DC2626',
    },
    background: {
      default: '#F0FDFA',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#1F2937',
      secondary: '#6B7280',
      disabled: '#D1D5DB',
    },
    divider: '#CCFBF1',
  },
  typography: {
    fontFamily: [
      '"DM Sans"',
      '-apple-system',
      'BlinkMacSystemFont',
      '"Segoe UI"',
      'sans-serif',
    ].join(','),
    h1: {
      fontSize: '2.5rem',
      fontWeight: 700,
      letterSpacing: '-0.025em',
    },
    h2: {
      fontSize: '2rem',
      fontWeight: 700,
      letterSpacing: '-0.025em',
    },
    h3: {
      fontSize: '1.75rem',
      fontWeight: 600,
      letterSpacing: '-0.025em',
    },
    h4: {
      fontSize: '1.5rem',
      fontWeight: 600,
      letterSpacing: '-0.025em',
    },
    h5: {
      fontSize: '1.25rem',
      fontWeight: 600,
      letterSpacing: '-0.025em',
    },
    h6: {
      fontSize: '1rem',
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 16,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          borderRadius: '10px',
          boxShadow: 'none',
          padding: '8px 16px',
          '&:hover': {
            boxShadow: '0 2px 8px rgba(13, 148, 136, 0.15)',
          },
        },
        containedPrimary: {
          background: 'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)',
          '&:hover': {
            background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 100%)',
          },
        },
        containedError: {
          background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
          '&:hover': {
            background: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
          },
        },
        outlined: {
          borderColor: '#CCFBF1',
          '&:hover': {
            borderColor: '#2DD4BF',
            backgroundColor: '#F0FDFA',
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          boxShadow: '0 1px 3px rgba(13, 148, 136, 0.06), 0 1px 2px rgba(0,0,0,0.04)',
          border: '1px solid #CCFBF1',
          backgroundImage: 'none',
          borderRadius: '16px',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
        outlined: {
          border: '1px solid #CCFBF1',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 600,
          fontSize: '0.75rem',
        },
        colorSuccess: {
          backgroundColor: '#D1FAE5',
          color: '#065F46',
        },
        colorWarning: {
          backgroundColor: '#FFFBEB',
          color: '#92400E',
        },
        colorError: {
          backgroundColor: '#FEF2F2',
          color: '#991B1B',
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        filledError: {
          backgroundColor: '#FEF2F2',
          color: '#991B1B',
          border: '1px solid #FCA5A5',
        },
        filledWarning: {
          backgroundColor: '#FFFBEB',
          color: '#92400E',
          border: '1px solid #FCD34D',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
          color: '#1F2937',
        },
      },
    },
    MuiToolbar: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: '10px',
            '& fieldset': {
              borderColor: '#CCFBF1',
            },
            '&:hover fieldset': {
              borderColor: '#2DD4BF',
            },
            '&.Mui-focused fieldset': {
              borderColor: '#0D9488',
            },
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: '16px',
          border: '1px solid #CCFBF1',
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        root: {
          borderRadius: '10px',
        },
      },
    },
  },
});

export const DASHBOARD_PALETTE = {
  lightGrey: '#F0FDFA',
  teal: '#2DD4BF',
  blue: '#0D9488',
  darkNavy: '#1F2937',
};

export default theme;
