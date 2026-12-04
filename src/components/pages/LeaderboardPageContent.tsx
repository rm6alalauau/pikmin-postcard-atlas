'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import PhotoLibraryOutlinedIcon from '@mui/icons-material/PhotoLibraryOutlined';
import { useLocale } from '@/components/providers/LocaleProvider';
import { openSunsetLetter } from '@/lib/siteConfig';

export default function LeaderboardPageContent() {
  const { locale, t } = useLocale();
  const router = useRouter();

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 800, mx: 'auto', minHeight: '70vh', pb: 10 }}>
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <EmojiEventsIcon sx={{ fontSize: 32, color: '#D4A843' }} />
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              color: '#D4A843',
            }}
          >
            {t('leaderboard.title')}
          </Typography>
        </Box>
      </Box>

      <Paper
        elevation={0}
        sx={{
          p: { xs: 3, sm: 4 },
          borderRadius: '24px',
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          textAlign: 'center',
        }}
      >
        <Typography variant="h6" fontWeight={700} sx={{ mb: 1.5 }}>
          {t('sunset.archived_page_title')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3, lineHeight: 1.7 }}>
          {t('sunset.archived_page_desc')}
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center">
          <Button
            variant="contained"
            startIcon={<PhotoLibraryOutlinedIcon />}
            onClick={() => router.push(`/${locale}/explore`)}
          >
            {t('sunset.back_to_explore')}
          </Button>
          <Button
            variant="outlined"
            color="secondary"
            startIcon={<MailOutlineIcon />}
            onClick={openSunsetLetter}
          >
            {t('sunset.bar_cta')}
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
