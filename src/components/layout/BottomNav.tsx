'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  BottomNavigation,
  BottomNavigationAction,
  Paper,
} from '@mui/material';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import PhotoLibraryOutlinedIcon from '@mui/icons-material/PhotoLibraryOutlined';
import BackpackOutlinedIcon from '@mui/icons-material/BackpackOutlined';
import { useLocale } from '@/components/providers/LocaleProvider';
import type { TranslationKeys } from '@/lib/i18n';

import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';

const NAV_ITEMS: { labelKey: TranslationKeys; icon: React.ReactElement; basePath: string }[] = [
  { labelKey: 'nav.radar', icon: <ExploreOutlinedIcon />, basePath: '/radar' },
  { labelKey: 'nav.explore', icon: <PhotoLibraryOutlinedIcon />, basePath: '/explore' },
  { labelKey: 'nav.leaderboard', icon: <EmojiEventsOutlinedIcon />, basePath: '/leaderboard' },
  { labelKey: 'nav.profile', icon: <BackpackOutlinedIcon />, basePath: '/profile' },
];

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, t } = useLocale();

  const currentIndex = NAV_ITEMS.findIndex(
    (item) => pathname.endsWith(item.basePath) || pathname.includes(item.basePath + '/')
  );

  return (
    <Paper
      sx={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1100,
        display: { xs: 'block', md: 'none' },
      }}
      elevation={8}
    >
      <BottomNavigation
        value={currentIndex === -1 ? 0 : currentIndex}
        showLabels
        onChange={(_, newValue) => {
          router.push(`/${locale}${NAV_ITEMS[newValue].basePath}`);
        }}
        sx={{
          '& .MuiBottomNavigationAction-root': {
            transition: 'all 0.2s ease',
            touchAction: 'manipulation',
            WebkitTapHighlightColor: 'transparent',
            '&.Mui-selected': {
              '& .MuiSvgIcon-root': {
                transform: 'scale(1.15)',
                transition: 'transform 0.2s ease',
              },
            },
          },
        }}
      >
        {NAV_ITEMS.map((item, idx) => (
          <BottomNavigationAction
            key={item.basePath}
            label={t(item.labelKey)}
            icon={item.icon}
            onTouchStart={() => {
              if (currentIndex !== idx) {
                router.push(`/${locale}${item.basePath}`);
              }
            }}
          />
        ))}
      </BottomNavigation>
    </Paper>
  );
}
