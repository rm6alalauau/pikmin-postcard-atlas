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
  Chip,
  CircularProgress,
  Divider,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import { fetchMyContributions, type Contribution } from '@/lib/supabase/api';
import { useLocale } from '@/components/providers/LocaleProvider';

export default function MyContributions() {
  const { t, locale } = useLocale();
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMyContributions().then(data => {
      setContributions(data);
      setLoading(false);
    });
  }, []);

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'approved':
        return { label: t('my_contributions.status_approved'), color: 'success' as const, icon: <CheckCircleOutlineIcon fontSize="small" /> };
      case 'rejected':
        return { label: t('my_contributions.status_rejected'), color: 'error' as const, icon: <CancelOutlinedIcon fontSize="small" /> };
      default:
        return { label: t('my_contributions.status_pending'), color: 'warning' as const, icon: <HourglassEmptyIcon fontSize="small" /> };
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (contributions.length === 0) {
    return (
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          {t('my_contributions.empty')}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          {t('my_contributions.empty_hint')}
        </Typography>
      </Box>
    );
  }

  return (
    <List sx={{ p: 0 }}>
      {contributions.map((contrib, idx) => {
        const statusConfig = getStatusConfig(contrib.status);
        return (
          <React.Fragment key={contrib.id}>
            <ListItem
              sx={{ py: 1.5, px: 2 }}
              secondaryAction={
                <Box sx={{ textAlign: 'right' }}>
                  <Chip
                    icon={statusConfig.icon}
                    label={statusConfig.label}
                    size="small"
                    color={statusConfig.color}
                    variant={contrib.status === 'approved' ? 'filled' : 'outlined'}
                    sx={{ fontWeight: 600, height: 24 }}
                  />
                  {contrib.status === 'approved' && (
                    <Typography variant="caption" color="primary.main" fontWeight={700} sx={{ display: 'block', mt: 0.5 }}>
                      +{contrib.points_awarded} pts
                    </Typography>
                  )}
                </Box>
              }
            >
              <ListItemAvatar>
                <Avatar
                  variant="rounded"
                  src={contrib.image_urls[0] || ''}
                  alt={contrib.name}
                  sx={{ width: 56, height: 56, borderRadius: 2, mr: 1 }}
                />
              </ListItemAvatar>
              <ListItemText
                primary={
                  <Typography variant="body2" fontWeight={600} noWrap>
                    {contrib.name}
                  </Typography>
                }
                secondary={
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 0.5 }}>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(contrib.created_at).toLocaleDateString(locale === 'en' ? 'en-US' : locale === 'ja' ? 'ja-JP' : locale === 'ko' ? 'ko-KR' : 'zh-TW')}
                    </Typography>
                    {contrib.reject_reason && contrib.status === 'rejected' && (
                      <Typography variant="caption" color="error.main">
                        {t('my_contributions.reason')}{contrib.reject_reason}
                      </Typography>
                    )}
                  </Box>
                }
              />
            </ListItem>
            {idx < contributions.length - 1 && <Divider variant="inset" />}
          </React.Fragment>
        );
      })}
    </List>
  );
}
