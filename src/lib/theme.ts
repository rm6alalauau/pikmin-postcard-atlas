'use client';

import { createTheme } from '@mui/material/styles';

// =============================================
// 🌿 Pikmin Postcard Hub — MD3 Theme
// Natural, garden-inspired color palette
// =============================================

const pikminLightPalette = {
  primary: {
    main: '#4A7C59',        // Muted forest green (Pikmin leaf)
    light: '#6B9E6E',
    dark: '#336B42',
    contrastText: '#FFFFFF',
  },
  secondary: {
    main: '#C17B50',        // Warm terracotta (Red Pikmin inspired)
    light: '#D49A76',
    dark: '#A5623A',
    contrastText: '#FFFFFF',
  },
  info: {
    main: '#5B8DB8',        // Muted sky blue (Blue Pikmin)
    light: '#7BAFD4',
    dark: '#3E6F96',
    contrastText: '#FFFFFF',
  },
  warning: {
    main: '#D4A843',        // Golden yellow (Yellow Pikmin)
    light: '#E0C06A',
    dark: '#B58F2E',
    contrastText: '#1A1C19',
  },
  error: {
    main: '#BA1A1A',
    light: '#DA6161',
    dark: '#93000A',
    contrastText: '#FFFFFF',
  },
  success: {
    main: '#4A7C59',
    light: '#6B9E6E',
    dark: '#336B42',
    contrastText: '#FFFFFF',
  },
  background: {
    default: '#F9FAF5',     // Warm off-white with green tint
    paper: '#FFFFFF',
  },
  text: {
    primary: '#1A1C19',
    secondary: '#44483E',
  },
  divider: 'rgba(116, 121, 109, 0.2)',
};

const pikminDarkPalette = {
  primary: {
    main: '#A8D5B0',        // Pastel sage green
    light: '#C8E8D0',
    dark: '#6B9E6E',
    contrastText: '#0A3818',
  },
  secondary: {
    main: '#FFDCC8',        // Peach cream
    light: '#FFEEDD',
    dark: '#D49A76',
    contrastText: '#3B1800',
  },
  info: {
    main: '#A4CBE8',        // Soft blue
    light: '#C8E0F4',
    dark: '#7BAFD4',
    contrastText: '#0A2D4A',
  },
  warning: {
    main: '#E0C06A',
    light: '#F0D88A',
    dark: '#D4A843',
    contrastText: '#1A1C19',
  },
  error: {
    main: '#FFB4AB',
    light: '#FFDAD6',
    dark: '#DA6161',
    contrastText: '#690005',
  },
  success: {
    main: '#A8D5B0',
    light: '#C8E8D0',
    dark: '#6B9E6E',
    contrastText: '#0A3818',
  },
  background: {
    default: '#1A1C19',     // Deep moss black
    paper: '#2B2D2A',       // Dark surface
  },
  text: {
    primary: '#E2E3DC',
    secondary: '#C5C7BC',
  },
  divider: 'rgba(197, 199, 188, 0.15)',
};

const sharedThemeOptions = {
  typography: {
    fontFamily: '"Outfit", "Noto Sans TC", "Roboto", "Helvetica", sans-serif',
    h1: { fontWeight: 700 },
    h2: { fontWeight: 700 },
    h3: { fontWeight: 600 },
    h4: { fontWeight: 600 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
    button: {
      fontWeight: 600,
      textTransform: 'none' as const,
    },
  },
  shape: {
    borderRadius: 16,  // MD3 rounded corners
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 20,
          padding: '10px 24px',
          fontSize: '0.9rem',
        },
        containedPrimary: {
          boxShadow: 'none',
          '&:hover': {
            boxShadow: '0 2px 8px rgba(74, 124, 89, 0.3)',
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 20,
          boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 500,
        },
      },
    },
    MuiFab: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        },
      },
    },
    MuiBottomNavigation: {
      styleOverrides: {
        root: {
          height: 80,
          borderTop: '1px solid',
        },
      },
    },
    MuiBottomNavigationAction: {
      styleOverrides: {
        root: {
          minWidth: 0,
          padding: '6px 0',
          '&.Mui-selected': {
            fontSize: '0.75rem',
          },
        },
      },
    },
    MuiSlider: {
      styleOverrides: {
        root: {
          height: 6,
        },
        thumb: {
          width: 20,
          height: 20,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 28,
        },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        root: {
          width: 48,
          height: 26,
          padding: 0,
        },
        switchBase: {
          padding: 2,
          '&.Mui-checked': {
            transform: 'translateX(22px)',
            color: '#fff',
            '& + .MuiSwitch-track': {
              opacity: 1,
            },
          },
        },
        thumb: {
          width: 22,
          height: 22,
          boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
        },
        track: {
          borderRadius: 26 / 2,
          opacity: 1,
          backgroundColor: 'rgba(150, 150, 150, 0.4)',
        },
      },
    },
  },
};

export const lightTheme = createTheme({
  ...sharedThemeOptions,
  palette: {
    mode: 'light',
    ...pikminLightPalette,
  },
  components: {
    ...sharedThemeOptions.components,
    MuiBottomNavigation: {
      styleOverrides: {
        root: {
          ...sharedThemeOptions.components.MuiBottomNavigation.styleOverrides.root,
          borderTopColor: 'rgba(116, 121, 109, 0.15)',
          backgroundColor: '#FFFFFF',
        },
      },
    },
  },
});

export const darkTheme = createTheme({
  ...sharedThemeOptions,
  palette: {
    mode: 'dark',
    ...pikminDarkPalette,
  },
  components: {
    ...sharedThemeOptions.components,
    MuiBottomNavigation: {
      styleOverrides: {
        root: {
          ...sharedThemeOptions.components.MuiBottomNavigation.styleOverrides.root,
          borderTopColor: 'rgba(197, 199, 188, 0.1)',
          backgroundColor: '#2B2D2A',
        },
      },
    },
  },
});
