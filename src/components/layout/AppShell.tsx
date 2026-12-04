'use client';

import React, { useState } from 'react';
import { Box } from '@mui/material';
import BottomNav from './BottomNav';
import SideNav from './SideNav';
import SunsetNoticeBar from './SunsetNoticeBar';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [sideNavExpanded, setSideNavExpanded] = useState(false);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* Desktop Side Nav */}
      <SideNav expanded={sideNavExpanded} onToggle={() => setSideNavExpanded(!sideNavExpanded)} />

      {/* Main Content Area */}
      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0, // 解決 Flexbox 子元素撐開父層的問題
          ml: { xs: 0, md: sideNavExpanded ? '240px' : '72px' }, // dynamic offset
          mb: { xs: '80px', md: 0 },  // offset for bottom nav
          minHeight: '100vh',
          transition: 'margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        <SunsetNoticeBar />
        {children}
      </Box>

      {/* Mobile Bottom Nav */}
      <BottomNav />
    </Box>
  );
}
