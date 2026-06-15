'use client';

import React from 'react';
import { Box, Typography, Paper, Divider } from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import ContributionLeaderboard from '@/components/profile/ContributionLeaderboard';
import { useLocale } from '@/components/providers/LocaleProvider';

export default function LeaderboardPageContent() {
  const { t } = useLocale();

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1200, mx: 'auto', minHeight: '100vh', pb: 10 }}>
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
        <Typography variant="body1" color="text.secondary" sx={{ mt: 1 }}>
          {t('leaderboard.subtitle')}
        </Typography>
      </Box>

      <Paper elevation={0} sx={{ borderRadius: '24px', bgcolor: 'background.paper', border: 1, borderColor: 'divider', overflow: 'hidden' }}>
        <Box sx={{ p: 2, bgcolor: 'action.hover' }}>
          <Typography variant="subtitle1" fontWeight={700} color="primary.main">
            {t('leaderboard.top_contributors')}
          </Typography>
        </Box>
        <Divider />
        <ContributionLeaderboard />
      </Paper>
    </Box>
  );
}
