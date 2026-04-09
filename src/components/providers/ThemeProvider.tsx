'use client';

import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { ThemeProvider as MuiThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { lightTheme, darkTheme } from '@/lib/theme';
import type { ThemeMode } from '@/types';

interface ThemeContextType {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  resolvedMode: 'light' | 'dark';
}

const ThemeContext = createContext<ThemeContextType>({
  mode: 'system',
  setMode: () => {},
  resolvedMode: 'light',
});

export const useThemeMode = () => useContext(ThemeContext);

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('system');
  const [systemPreference, setSystemPreference] = useState<'light' | 'dark'>('light');
  const [mounted, setMounted] = useState(false);

  // Load saved preference
  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem('pikmin-theme-mode') as ThemeMode | null;
    if (saved) setMode(saved);
  }, []);

  // Listen for system preference changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPreference(mq.matches ? 'dark' : 'light');

    const handler = (e: MediaQueryListEvent) => {
      setSystemPreference(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const handleSetMode = (newMode: ThemeMode) => {
    setMode(newMode);
    localStorage.setItem('pikmin-theme-mode', newMode);
  };

  const resolvedMode = mode === 'system' ? systemPreference : mode;
  const theme = useMemo(
    () => (resolvedMode === 'dark' ? darkTheme : lightTheme),
    [resolvedMode]
  );

  // Sync theme mode to HTML element for global CSS matching (like scrollbars)
  useEffect(() => {
    if (resolvedMode === 'dark') {
      document.documentElement.classList.add('theme-dark');
      document.documentElement.classList.remove('theme-light');
    } else {
      document.documentElement.classList.add('theme-light');
      document.documentElement.classList.remove('theme-dark');
    }
  }, [resolvedMode]);

  return (
    <ThemeContext.Provider value={{ mode, setMode: handleSetMode, resolvedMode }}>
      <MuiThemeProvider theme={theme}>
        <CssBaseline />
        {/* 只在客戶端載入完畢後顯示內容，避免 Mui Emotion 與 Next AppRouter 的 SSR Hydration 衝突造成點擊失效 */}
        <div style={{ visibility: mounted ? 'visible' : 'hidden' }} suppressHydrationWarning>
          {children}
        </div>
      </MuiThemeProvider>
    </ThemeContext.Provider>
  );
}
