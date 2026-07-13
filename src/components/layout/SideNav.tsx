'use client';

import React, { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  IconButton,
  Tooltip,
  Typography,
  Divider,
} from '@mui/material';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import PhotoLibraryOutlinedIcon from '@mui/icons-material/PhotoLibraryOutlined';
import BackpackOutlinedIcon from '@mui/icons-material/BackpackOutlined';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import AutoStoriesOutlinedIcon from '@mui/icons-material/AutoStoriesOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import LiveHelpOutlinedIcon from '@mui/icons-material/LiveHelpOutlined';
import StorageOutlinedIcon from '@mui/icons-material/StorageOutlined';
import { useThemeMode } from '@/components/providers/ThemeProvider';
import { useLocale } from '@/components/providers/LocaleProvider';
import type { ThemeMode } from '@/types';
import type { TranslationKeys } from '@/lib/i18n';
import FeedbackModal from '@/components/shared/FeedbackModal';
import DataDownloadModal from '@/components/shared/DataDownloadModal';

const NAV_ITEMS: { labelKey: TranslationKeys; icon: React.ReactElement; basePath: string }[] = [
  { labelKey: 'nav.radar_full', icon: <ExploreOutlinedIcon />, basePath: '/radar' },
  { labelKey: 'nav.explore_full', icon: <PhotoLibraryOutlinedIcon />, basePath: '/explore' },
  { labelKey: 'nav.leaderboard_full', icon: <EmojiEventsOutlinedIcon />, basePath: '/leaderboard' },
  { labelKey: 'nav.profile_full', icon: <BackpackOutlinedIcon />, basePath: '/profile' },
];

const THEME_OPTIONS: { mode: ThemeMode; icon: React.ReactNode; labelKey: TranslationKeys }[] = [
  { mode: 'light', icon: <LightModeOutlinedIcon fontSize="small" />, labelKey: 'profile.theme_light' },
  { mode: 'dark', icon: <DarkModeOutlinedIcon fontSize="small" />, labelKey: 'profile.theme_dark' },
  { mode: 'system', icon: <SettingsBrightnessIcon fontSize="small" />, labelKey: 'profile.theme_system' },
];

const RAIL_WIDTH = 72;
const DRAWER_WIDTH = 240;

interface SideNavProps {
  expanded: boolean;
  onToggle: () => void;
}

export default function SideNav({ expanded, onToggle }: SideNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { mode, setMode } = useThemeMode();
  const { locale, t } = useLocale();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);

  const width = expanded ? DRAWER_WIDTH : RAIL_WIDTH;

  return (
    <Box
      component="nav"
      sx={{
        display: { xs: 'none', md: 'flex' },
        flexDirection: 'column',
        width,
        minWidth: width,
        height: '100vh',
        position: 'fixed',
        left: 0,
        top: 0,
        bgcolor: 'background.paper',
        borderRight: 1,
        borderColor: 'divider',
        transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden',
        zIndex: 1200,
      }}
    >
      {/* Header / Toggle */}
      <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1, minHeight: 64 }}>
        <IconButton onClick={onToggle} size="small">
          {expanded ? <ChevronLeftIcon /> : <MenuIcon />}
        </IconButton>
        {expanded && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, overflow: 'hidden' }}>
            <AutoStoriesOutlinedIcon sx={{ color: '#4A7C59', fontSize: 22, flexShrink: 0 }} />
            <Typography
              variant="h6"
              sx={{
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                fontSize: '1.1rem',
                background: 'linear-gradient(135deg, #4A7C59, #5B8DB8)',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              {t('app.title')}
            </Typography>
          </Box>
        )}
      </Box>

      <Divider />

      {/* Nav Items */}
      <List sx={{ flex: 1, py: 2 }}>
        {NAV_ITEMS.map((item) => {
          const fullPath = `/${locale}${item.basePath}`;
          const isActive =
            pathname.endsWith(item.basePath) || pathname.includes(item.basePath + '/');

          return (
            <ListItem key={item.basePath} disablePadding sx={{ mb: 0.5 }}>
              <Tooltip title={expanded ? '' : t(item.labelKey)} placement="right" arrow>
                <ListItemButton
                  onClick={() => router.push(fullPath)}
                  selected={isActive}
                  sx={{
                    mx: 1,
                    borderRadius: 3,
                    minHeight: 48,
                    justifyContent: expanded ? 'flex-start' : 'center',
                    px: expanded ? 2 : 1,
                    '&.Mui-selected': {
                      bgcolor: 'primary.main',
                      color: 'primary.contrastText',
                      '&:hover': {
                        bgcolor: 'primary.dark',
                      },
                      '& .MuiListItemIcon-root': {
                        color: 'primary.contrastText',
                      },
                    },
                    transition: 'all 0.2s ease',
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 0,
                      mr: expanded ? 2 : 0,
                      justifyContent: 'center',
                      color: isActive ? 'inherit' : 'text.secondary',
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  {expanded && <ListItemText primary={t(item.labelKey)} />}
                </ListItemButton>
              </Tooltip>
            </ListItem>
          );
        })}

        <ListItem disablePadding sx={{ mb: 0.5 }}>
          <Tooltip title={expanded ? '' : t('data.manage')} placement="right" arrow>
            <ListItemButton
              onClick={() => setDataOpen(true)}
              sx={{
                mx: 1,
                borderRadius: 3,
                minHeight: 48,
                justifyContent: expanded ? 'flex-start' : 'center',
                px: expanded ? 2 : 1,
              }}
            >
              <ListItemIcon sx={{ minWidth: 0, mr: expanded ? 2 : 0, justifyContent: 'center' }}>
                <StorageOutlinedIcon />
              </ListItemIcon>
              {expanded && <ListItemText primary={t('data.manage')} />}
            </ListItemButton>
          </Tooltip>
        </ListItem>

        {/* 意見回饋按鈕 */}
        <ListItem disablePadding sx={{ mt: 'auto', mb: 0.5 }}>
          <Tooltip title={expanded ? '' : t('profile.feedback_button')} placement="right" arrow>
            <ListItemButton
              onClick={() => setFeedbackOpen(true)}
              sx={{
                mx: 1,
                borderRadius: 3,
                minHeight: 48,
                justifyContent: expanded ? 'flex-start' : 'center',
                px: expanded ? 2 : 1,
                color: 'text.secondary',
                '&:hover': {
                  bgcolor: 'action.hover',
                  color: 'primary.main',
                  '& .MuiListItemIcon-root': {
                    color: 'primary.main',
                  },
                },
                transition: 'all 0.2s ease',
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: expanded ? 2 : 0,
                  justifyContent: 'center',
                  color: 'inherit',
                }}
              >
                <LiveHelpOutlinedIcon />
              </ListItemIcon>
              {expanded && <ListItemText primary={t('profile.feedback_button')} />}
            </ListItemButton>
          </Tooltip>
        </ListItem>
      </List>

      <Divider />

      {/* Theme Toggle */}
      <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        {expanded ? (
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ px: 1, mb: 0.5 }}>
              主題模式
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
                {THEME_OPTIONS.map((opt) => (
                <Tooltip key={opt.mode} title={t(opt.labelKey)}>
                  <IconButton
                    size="small"
                    onClick={() => setMode(opt.mode)}
                    sx={{
                      borderRadius: 2,
                      bgcolor: mode === opt.mode ? 'primary.main' : 'transparent',
                      color: mode === opt.mode ? 'primary.contrastText' : 'text.secondary',
                      '&:hover': {
                        bgcolor: mode === opt.mode ? 'primary.dark' : 'action.hover',
                      },
                    }}
                  >
                    {opt.icon}
                  </IconButton>
                </Tooltip>
              ))}
            </Box>
            
            {/* 免責聲明 */}
            <Typography 
              variant="caption" 
              sx={{ 
                display: 'block', 
                mt: 1.5, 
                px: 1, 
                fontSize: '0.65rem',
                color: (theme) => theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.45)' : 'text.disabled',
                lineHeight: 1.3
              }}
            >
              {t('profile.disclaimer')}
            </Typography>
          </Box>
        ) : (
          <Tooltip title={t('profile.theme_title')} placement="right">
            <IconButton
              size="small"
              onClick={() => {
                const next: ThemeMode =
                  mode === 'light' ? 'dark' : mode === 'dark' ? 'system' : 'light';
                setMode(next);
              }}
              sx={{ mx: 'auto' }}
            >
              {mode === 'light' ? (
                <LightModeOutlinedIcon fontSize="small" />
              ) : mode === 'dark' ? (
                <DarkModeOutlinedIcon fontSize="small" />
              ) : (
                <SettingsBrightnessIcon fontSize="small" />
              )}
            </IconButton>
          </Tooltip>
        )}
      </Box>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <DataDownloadModal open={dataOpen} onClose={() => setDataOpen(false)} />
    </Box>
  );
}
