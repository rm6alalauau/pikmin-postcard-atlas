'use client';

import React from 'react';
import {
  Box,
  Typography,
  Paper,
  Divider,
  Button,
  Stack,
} from '@mui/material';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import BackpackOutlinedIcon from '@mui/icons-material/BackpackOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import PublicIcon from '@mui/icons-material/Public';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import GitHubIcon from '@mui/icons-material/GitHub';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useThemeMode } from '@/components/providers/ThemeProvider';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useRegion } from '@/components/providers/RegionProvider';
import CountryDataControls from '@/components/shared/CountryDataControls';
import { REGION_GROUPS, type Region } from '@/lib/regions';
import { LOCALES, type TranslationKeys } from '@/lib/i18n';
import { GITHUB_REPO_URL, openSunsetLetter } from '@/lib/siteConfig';
import type { ThemeMode } from '@/types';

const THEME_OPTIONS: { mode: ThemeMode; icon: React.ReactElement; labelKey: TranslationKeys }[] = [
  { mode: 'light', icon: <LightModeOutlinedIcon />, labelKey: 'profile.theme_light' },
  { mode: 'dark', icon: <DarkModeOutlinedIcon />, labelKey: 'profile.theme_dark' },
  { mode: 'system', icon: <SettingsBrightnessIcon />, labelKey: 'profile.theme_system' },
];

export default function ProfilePage() {
  const { mode, setMode } = useThemeMode();
  const { t, locale, setLocale } = useLocale();
  const { region, setRegion, allRegions } = useRegion();

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1200, mx: 'auto' }}>
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <BackpackOutlinedIcon sx={{ fontSize: 32, color: '#5B8DB8' }} />
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              color: '#5B8DB8',
            }}
          >
            {t('profile.title')}
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary">
          {t('profile.settings_subtitle')}
        </Typography>
      </Box>

      <Box sx={{ maxWidth: 640 }}>
        {/* Region + Offline Data + Language + Theme Settings */}
        <Paper
          elevation={0}
          sx={{
            mb: 3,
            p: 2.5,
            borderRadius: '24px',
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            width: '100%',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}>
            <PublicIcon fontSize="small" color="action" />
            <Typography variant="subtitle2" color="text.secondary">
              {t('profile.region_title')}
            </Typography>
          </Box>
          {REGION_GROUPS.map((group, gi) => {
            const groupRegions = group.codes
              .map((code) => allRegions.find((r) => r.code === code))
              .filter((r): r is Region => !!r);
            if (groupRegions.length === 0) return null;
            return (
              <Box key={gi} sx={{ mb: gi < REGION_GROUPS.length - 1 ? 1.5 : 0 }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontWeight: 600, mb: 0.5, display: 'block', letterSpacing: '0.05em' }}
                >
                  {t(group.labelKey as TranslationKeys)}
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1 }}>
                  {groupRegions.map((r) => (
                    <Button
                      key={r.code}
                      variant={region === r.code ? 'contained' : 'outlined'}
                      onClick={() => setRegion(r.code)}
                      disabled={r.subRegions.length === 0 || r.disabled}
                      sx={{
                        borderRadius: 3,
                        textTransform: 'none',
                        whiteSpace: 'nowrap',
                        minWidth: 0,
                        fontSize: '0.8125rem',
                        px: 1,
                        ...(region === r.code && {
                          bgcolor: 'primary.main',
                          '&:hover': { bgcolor: 'primary.dark' },
                        }),
                      }}
                      size="small"
                    >
                      {t(r.nameKey as TranslationKeys)}
                    </Button>
                  ))}
                </Box>
              </Box>
            );
          })}

          <CountryDataControls countryCode={region} />

          <Divider sx={{ my: 2.5 }} />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}>
            <LanguageOutlinedIcon fontSize="small" color="action" />
            <Typography variant="subtitle2" color="text.secondary">
              {t('profile.language_title')}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            {LOCALES.map((loc) => (
              <Button
                key={loc.code}
                variant={locale === loc.code ? 'contained' : 'outlined'}
                onClick={() => setLocale(loc.code)}
                sx={{
                  flex: 1,
                  borderRadius: 3,
                  textTransform: 'none',
                  whiteSpace: 'nowrap',
                  minWidth: 0,
                  fontSize: { xs: '0.75rem', sm: '0.8125rem' },
                  px: { xs: 1, sm: 2 },
                  ...(locale === loc.code && {
                    bgcolor: 'primary.main',
                    '&:hover': { bgcolor: 'primary.dark' },
                  }),
                }}
                size="small"
              >
                {loc.label}
              </Button>
            ))}
          </Box>

          <Divider sx={{ my: 2.5 }} />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}>
            <PaletteOutlinedIcon fontSize="small" color="action" />
            <Typography variant="subtitle2" color="text.secondary">
              {t('profile.theme_title')}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            {THEME_OPTIONS.map((opt) => (
              <Button
                key={opt.mode}
                variant={mode === opt.mode ? 'contained' : 'outlined'}
                startIcon={opt.icon}
                onClick={() => setMode(opt.mode)}
                sx={{
                  flex: 1,
                  borderRadius: 3,
                  textTransform: 'none',
                  whiteSpace: 'nowrap',
                  minWidth: 0,
                  fontSize: { xs: '0.75rem', sm: '0.8125rem' },
                  px: { xs: 1, sm: 2 },
                  ...(mode === opt.mode && {
                    bgcolor: 'primary.main',
                    '&:hover': { bgcolor: 'primary.dark' },
                  }),
                }}
                size="small"
              >
                {t(opt.labelKey)}
              </Button>
            ))}
          </Box>
        </Paper>

        {/* Sunset & Open-Source Notice Card */}
        <Paper
          elevation={0}
          sx={{
            mb: 3,
            p: 2.5,
            borderRadius: '24px',
            bgcolor: (theme) =>
              theme.palette.mode === 'dark'
                ? 'rgba(224, 192, 106, 0.08)'
                : 'rgba(212, 168, 67, 0.1)',
            border: 1,
            borderColor: (theme) =>
              theme.palette.mode === 'dark'
                ? 'rgba(224, 192, 106, 0.25)'
                : 'rgba(193, 123, 80, 0.25)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
            <CampaignOutlinedIcon
              fontSize="small"
              sx={{ color: (theme) => (theme.palette.mode === 'dark' ? 'warning.light' : 'secondary.dark') }}
            />
            <Typography variant="subtitle2" fontWeight={700}>
              {t('sunset.card_title')}
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.6 }}>
            {t('sunset.card_desc')}
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button
              size="small"
              variant="contained"
              color="secondary"
              disableElevation
              startIcon={<MailOutlineIcon />}
              onClick={openSunsetLetter}
            >
              {t('sunset.bar_cta')}
            </Button>
            <Button
              component="a"
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              size="small"
              variant="outlined"
              startIcon={<GitHubIcon />}
              endIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
            >
              {t('sunset.github_cta')}
            </Button>
          </Stack>
        </Paper>

        {/* Disclaimer */}
        <Typography
          variant="caption"
          sx={{
            display: 'block',
            textAlign: 'center',
            color: (theme) => (theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.45)' : 'text.disabled'),
            lineHeight: 1.5,
            fontSize: '0.72rem',
            px: 1,
          }}
        >
          {t('profile.disclaimer')}
        </Typography>
      </Box>
    </Box>
  );
}
