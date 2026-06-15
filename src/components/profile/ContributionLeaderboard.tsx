'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
  CircularProgress,
  Divider,
} from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import { fetchContributionLeaderboard, type LeaderboardEntry } from '@/lib/supabase/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLocale } from '@/components/providers/LocaleProvider';

export default function ContributionLeaderboard() {
  const { t } = useLocale();
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    fetchContributionLeaderboard().then(data => {
      setLeaderboard(data);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (leaderboard.length === 0) {
    return (
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          {t('leaderboard.empty')}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          {t('leaderboard.empty_hint')}
        </Typography>
      </Box>
    );
  }

  const getRankMedal = (rank: number) => {
    switch (rank) {
      case 1: return <EmojiEventsIcon sx={{ color: '#FFD700' }} />; // 金
      case 2: return <EmojiEventsIcon sx={{ color: '#C0C0C0' }} />; // 銀
      case 3: return <EmojiEventsIcon sx={{ color: '#CD7F32' }} />; // 銅
      default: return <Typography fontWeight={700} color="text.secondary" sx={{ width: 24, textAlign: 'center' }}>{rank}</Typography>;
    }
  };

  return (
    <Box>
      <List sx={{ p: 0 }}>
        {leaderboard.map((entry, idx) => {
          const rank = idx + 1;
          const isMe = user?.id === entry.user_id;
          const displayName = entry.nickname || t('leaderboard.anonymous');
          const isAnonymous = displayName === t('leaderboard.anonymous');
          const avatarLetter = isAnonymous ? '?' : displayName.charAt(0).toUpperCase();
          
          return (
            <React.Fragment key={`rank-${rank}`}>
              <ListItem
                sx={{
                  py: 1.5,
                  px: 2,
                  bgcolor: isMe ? 'action.selected' : 'transparent',
                }}
              >
                <ListItemAvatar sx={{ minWidth: 40, display: 'flex', alignItems: 'center' }}>
                  {getRankMedal(rank)}
                </ListItemAvatar>
                
                <ListItemAvatar>
                  <Avatar sx={{ width: 40, height: 40, bgcolor: isMe ? 'primary.main' : 'grey.400' }}>
                    {avatarLetter}
                  </Avatar>
                </ListItemAvatar>
                
                <ListItemText
                  primary={
                    <Typography variant="body2" fontWeight={isMe ? 800 : 600} color={isMe ? 'primary.main' : 'text.primary'}>
                      {displayName} {isMe && t('leaderboard.you')}
                    </Typography>
                  }
                  secondary={
                    <Typography variant="caption" color="text.secondary">
                      {t('leaderboard.contributions_count', { count: entry.contribution_count })}
                    </Typography>
                  }
                />
                
                <Box sx={{ textAlign: 'right' }}>
                  <Typography variant="subtitle1" fontWeight={800} color="primary.main">
                    {entry.total_points}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    pts
                  </Typography>
                </Box>
              </ListItem>
              {idx < leaderboard.length - 1 && <Divider variant="inset" />}
            </React.Fragment>
          );
        })}
      </List>
    </Box>
  );
}
