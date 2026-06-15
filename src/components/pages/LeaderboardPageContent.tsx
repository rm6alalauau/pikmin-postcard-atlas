'use client';

import React from 'react';
import { Box, Typography, Paper, Divider } from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import ContributionLeaderboard from '@/components/profile/ContributionLeaderboard';

export default function LeaderboardPageContent() {
  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 800, mx: 'auto', minHeight: '100vh', pb: 10 }}>
      <Box sx={{ mb: 4, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <EmojiEventsIcon sx={{ fontSize: 36, color: '#D4A843' }} />
        <Typography variant="h4" fontWeight={800} color="primary.main">
          貢獻排行榜
        </Typography>
      </Box>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        感謝所有為 Pikmin 明信片圖鑑貢獻心力的玩家！這裡展示了回報被採納次數最多的貢獻者們。
      </Typography>

      <Paper elevation={0} sx={{ borderRadius: '24px', bgcolor: 'background.paper', border: 1, borderColor: 'divider', overflow: 'hidden' }}>
        <Box sx={{ p: 2, bgcolor: 'action.hover' }}>
          <Typography variant="subtitle1" fontWeight={700} color="primary.main">
            Top 100 貢獻者
          </Typography>
        </Box>
        <Divider />
        <ContributionLeaderboard />
      </Paper>
    </Box>
  );
}
