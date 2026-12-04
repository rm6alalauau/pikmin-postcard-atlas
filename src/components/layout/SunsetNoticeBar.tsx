'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import CloseIcon from '@mui/icons-material/Close';
import GitHubIcon from '@mui/icons-material/GitHub';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useLocale } from '@/components/providers/LocaleProvider';
import { GITHUB_REPO_URL, OPEN_SUNSET_LETTER_EVENT } from '@/lib/siteConfig';

const DISMISS_STORAGE_KEY = 'pikmin-sunset-bar-dismissed';
const DISMISS_CHANGE_EVENT = 'pikmin-sunset-bar-dismiss-change';

function subscribeDismissed(callback: () => void): () => void {
  window.addEventListener(DISMISS_CHANGE_EVENT, callback);
  return () => window.removeEventListener(DISMISS_CHANGE_EVENT, callback);
}

function getDismissedSnapshot(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function SunsetNoticeBar() {
  const { t } = useLocale();
  const dismissed = useSyncExternalStore(subscribeDismissed, getDismissedSnapshot, () => false);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setDialogOpen(true);
    window.addEventListener(OPEN_SUNSET_LETTER_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_SUNSET_LETTER_EVENT, handleOpen);
  }, []);

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access failures.
    }
    window.dispatchEvent(new CustomEvent(DISMISS_CHANGE_EVENT));
  };

  return (
    <>
      {!dismissed && (
        <Box
          role="region"
          aria-label={t('sunset.nav_button')}
          sx={{
            width: '100%',
            px: { xs: 1.5, sm: 2.5 },
            py: 0.75,
            borderBottom: 1,
            borderColor: (theme) =>
              theme.palette.mode === 'dark'
                ? 'rgba(224, 192, 106, 0.24)'
                : 'rgba(193, 123, 80, 0.22)',
            bgcolor: (theme) =>
              theme.palette.mode === 'dark'
                ? 'rgba(224, 192, 106, 0.12)'
                : 'rgba(212, 168, 67, 0.14)',
          }}
        >
          <Box
            sx={{
              maxWidth: 1200,
              mx: 'auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              flexWrap: 'wrap',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flex: '1 1 240px' }}>
              <CampaignOutlinedIcon
                fontSize="small"
                sx={{
                  color: (theme) =>
                    theme.palette.mode === 'dark' ? 'warning.light' : 'secondary.dark',
                  flexShrink: 0,
                }}
              />
              <Typography
                variant="body2"
                sx={{
                  fontSize: { xs: '0.78rem', sm: '0.84rem' },
                  fontWeight: 500,
                  lineHeight: 1.45,
                  color: 'text.primary',
                }}
              >
                {t('sunset.bar_text')}
              </Typography>
            </Box>

            <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexShrink: 0, ml: 'auto' }}>
              <Button
                size="small"
                variant="contained"
                color="secondary"
                disableElevation
                startIcon={<MailOutlineIcon sx={{ fontSize: '16px !important' }} />}
                onClick={() => setDialogOpen(true)}
                sx={{
                  borderRadius: '999px',
                  px: 1.5,
                  py: 0.35,
                  minHeight: 28,
                  fontSize: '0.75rem',
                  whiteSpace: 'nowrap',
                }}
              >
                {t('sunset.bar_cta')}
              </Button>
              <Tooltip title={t('sunset.github_cta')}>
                <IconButton
                  component="a"
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="small"
                  aria-label={t('sunset.github_cta')}
                  sx={{ color: 'text.secondary' }}
                >
                  <GitHubIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t('common.close')}>
                <IconButton
                  size="small"
                  onClick={handleDismiss}
                  aria-label={t('common.close')}
                  sx={{ color: 'text.secondary' }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          </Box>
        </Box>
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        fullWidth
        maxWidth="sm"
        scroll="paper"
        PaperProps={{
          sx: {
            borderRadius: { xs: 3, sm: '24px' },
          },
        }}
      >
        <DialogTitle sx={{ pb: 1.5, pr: 6 }}>
          <Chip
            icon={<CampaignOutlinedIcon sx={{ fontSize: '16px !important' }} />}
            label={t('sunset.modal_badge')}
            size="small"
            color="warning"
            variant="outlined"
            sx={{ mb: 1, fontWeight: 600 }}
          />
          <Typography variant="h6" component="div" fontWeight={700} sx={{ lineHeight: 1.35 }}>
            {t('sunset.letter_title')}
          </Typography>
          <IconButton
            onClick={() => setDialogOpen(false)}
            aria-label={t('common.close')}
            size="small"
            sx={{ position: 'absolute', right: 12, top: 12, color: 'text.secondary' }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ py: 2.5 }}>
          {/* Quick practical facts */}
          <Box
            sx={{
              p: 1.75,
              mb: 2.5,
              borderRadius: 3,
              bgcolor: (theme) =>
                theme.palette.mode === 'dark'
                  ? 'rgba(168, 213, 176, 0.08)'
                  : 'rgba(74, 124, 89, 0.07)',
              border: 1,
              borderColor: 'divider',
            }}
          >
            <Stack spacing={0.75} component="ul" sx={{ m: 0, pl: 2.25 }}>
              <Typography component="li" variant="body2" color="text.secondary">
                {t('sunset.info_domain')}
              </Typography>
              <Typography component="li" variant="body2" color="text.secondary">
                {t('sunset.info_r2')}
              </Typography>
              <Typography component="li" variant="body2" color="text.secondary">
                {t('sunset.info_github')}
              </Typography>
              <Typography component="li" variant="body2" color="text.secondary">
                {t('sunset.info_supabase')}
              </Typography>
            </Stack>
          </Box>

          {/* The comedic farewell letter */}
          <Stack spacing={1.75} sx={{ '& p': { lineHeight: 1.85 } }}>
            <Typography variant="body1" fontWeight={600}>
              {t('sunset.letter_greeting')}
            </Typography>
            <Typography variant="body2">{t('sunset.letter_p1')}</Typography>
            <Typography variant="body2">{t('sunset.letter_p2')}</Typography>
            <Typography variant="body2">
              {t('sunset.letter_p3_prefix')}
              <Box component="strong" sx={{ fontWeight: 700, color: 'text.primary' }}>
                {t('sunset.letter_p3_bold')}
              </Box>
            </Typography>
            <Typography variant="body2">
              {t('sunset.letter_p4_prefix')}
              <Box component="strong" sx={{ fontWeight: 700, color: 'text.primary' }}>
                {t('sunset.letter_p4_bold')}
              </Box>
            </Typography>
            <Typography variant="body2">{t('sunset.letter_p5')}</Typography>
            <Typography variant="body2">{t('sunset.letter_p6')}</Typography>
            <Typography variant="body2">{t('sunset.letter_p7')}</Typography>
            <Typography variant="body2">{t('sunset.letter_p8')}</Typography>
            <Typography variant="body2">{t('sunset.letter_p9')}</Typography>
            <Typography variant="body2">{t('sunset.letter_p10')}</Typography>
            <Typography variant="body2" fontWeight={600}>
              {t('sunset.letter_closing')}
            </Typography>

            <Divider sx={{ my: 0.5 }} />

            <Box sx={{ textAlign: 'right' }}>
              <Typography variant="body2" fontWeight={700}>
                {t('sunset.letter_sign')}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', fontStyle: 'italic', mt: 0.25 }}
              >
                {t('sunset.letter_ps')}
              </Typography>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Button
            component="a"
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            variant="outlined"
            size="small"
            startIcon={<GitHubIcon />}
            endIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
          >
            {t('sunset.github_cta')}
          </Button>
          <Button
            variant="contained"
            size="small"
            onClick={() => setDialogOpen(false)}
          >
            {t('common.close')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
