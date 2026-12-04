'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  Box,
  Typography,
  Chip,
  Button,
  IconButton,
  Divider,
  Snackbar,
  Alert,
  Slide,
} from '@mui/material';
import { TransitionProps } from '@mui/material/transitions';
import { useLocale } from '@/components/providers/LocaleProvider';
import CloseIcon from '@mui/icons-material/Close';
import NavigationIcon from '@mui/icons-material/Navigation';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import type { Postcard } from '@/types';
import { encodePostcardSnapshot } from '@/lib/sharedPostcard';
import { formatDistance } from '@/lib/mockData';
import { useRegion } from '@/components/providers/RegionProvider';
import { getSubRegionNameKey } from '@/lib/regions';
import { useRouter } from 'next/navigation';
import { heroUrl } from '@/lib/imageUtils';
import { withBasePath } from '@/lib/siteConfig';
import type { TranslationKeys } from '@/lib/i18n';

const SlideTransition = React.forwardRef(function Transition(
  props: TransitionProps & { children: React.ReactElement },
  ref: React.Ref<unknown>,
) {
  return <Slide direction="up" ref={ref} {...props} />;
});

interface PostcardDetailModalProps {
  open: boolean;
  onClose: () => void;
  postcard: Postcard | null;
  userLat?: number;
  userLng?: number;
  subRegionLabel?: string;
}

export default function PostcardDetailModal({
  open,
  onClose,
  postcard,
  userLat,
  userLng,
  subRegionLabel,
}: PostcardDetailModalProps) {
  const { locale, t } = useLocale();
  const { region } = useRegion();
  const router = useRouter();

  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });

  if (!postcard) return null;

  const computedSubRegionLabel = (() => {
    if (subRegionLabel) return subRegionLabel;
    if (!postcard.sub_region) return undefined;
    const key = getSubRegionNameKey(postcard.country_code || region, postcard.sub_region);
    if (!key) return postcard.sub_region;
    const translated = t(key as TranslationKeys);
    return translated === key ? postcard.sub_region : translated;
  })();

  const distanceText =
    postcard.distance_m != null
      ? formatDistance(postcard.distance_m)
      : userLat && userLng
        ? formatDistance(
          haversineMeters(userLat, userLng, postcard.lat, postcard.lng),
        )
        : null;

  const handleNavigate = () => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${postcard.lat},${postcard.lng}`,
      '_blank',
    );
  };

  const handleShareUrl = () => {
    const shareUrl = new URL(withBasePath(`/${locale}/explore/`), window.location.origin);
    shareUrl.searchParams.set('p', postcard.guid);
    shareUrl.searchParams.set('s', encodePostcardSnapshot(postcard));
    navigator.clipboard.writeText(shareUrl.toString()).then(() => {
      setSnackbar({ open: true, message: t('detail.copied_link') });
    });
  };

  const tags = postcard.tags || [];

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        fullScreen
        TransitionComponent={SlideTransition}
        sx={{
          '& .MuiDialog-paper': {
            bgcolor: 'background.default',
            borderRadius: { xs: 0, sm: '28px 28px 0 0' },
            maxWidth: { sm: 560 },
            mx: 'auto',
            mt: { sm: '5vh' },
            maxHeight: { sm: '95vh' },
          },
        }}
      >
        <DialogContent sx={{ p: 0, position: 'relative' }}>
          {/* Hero Image */}
          <Box
            sx={{
              position: 'relative',
              width: '100%',
              height: { xs: 260, sm: 320 },
              overflow: 'hidden',
            }}
          >
            <Box
              component="img"
              src={heroUrl(postcard.image_url)}
              alt={postcard.name}
              sx={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 80,
                background: 'linear-gradient(rgba(0,0,0,0.5), transparent)',
              }}
            />
            <Box
              sx={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: 120,
                background: 'linear-gradient(transparent, rgba(0,0,0,0.6))',
              }}
            />
            {/* Top Toolbar */}
            <Box sx={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 1 }}>
              <IconButton
                onClick={handleShareUrl}
                sx={{
                  bgcolor: 'rgba(0,0,0,0.3)',
                  color: '#fff',
                  backdropFilter: 'blur(8px)',
                  '&:hover': { bgcolor: 'rgba(0,0,0,0.5)' },
                }}
              >
                <ShareOutlinedIcon />
              </IconButton>
              <IconButton
                onClick={onClose}
                sx={{
                  bgcolor: 'rgba(0,0,0,0.3)',
                  color: '#fff',
                  backdropFilter: 'blur(8px)',
                  '&:hover': { bgcolor: 'rgba(0,0,0,0.5)' },
                }}
              >
                <CloseIcon />
              </IconButton>
            </Box>
            {/* Title on image */}
            <Box sx={{ position: 'absolute', bottom: 16, left: 20, right: 20 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="h5" sx={{ color: '#fff', fontWeight: 700 }}>
                  {postcard.name}
                </Typography>
                {computedSubRegionLabel && (
                  <Chip
                    label={computedSubRegionLabel}
                    size="small"
                    sx={{
                      height: 22,
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      bgcolor: 'rgba(255,255,255,0.2)',
                      color: '#fff',
                      backdropFilter: 'blur(4px)',
                      border: '1px solid rgba(255,255,255,0.3)',
                    }}
                  />
                )}
              </Box>
              {distanceText && (
                <Typography
                  variant="body2"
                  sx={{ color: 'rgba(255,255,255,0.85)', mt: 0.5 }}
                >
                  {t('detail.distance', { distance: distanceText })}
                </Typography>
              )}
            </Box>
          </Box>

          {/* Content */}
          <Box sx={{ px: 2.5, py: 2.5 }}>
            {/* Navigate Button */}
            <Button
              variant="outlined"
              startIcon={<NavigationIcon />}
              fullWidth
              onClick={handleNavigate}
              sx={{ mb: 2.5, borderRadius: 3 }}
            >
              {t('detail.navigate')}
            </Button>

            {/* Tags */}
            {tags.length > 0 && (
              <Box sx={{ mb: 2.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}>
                  <LocalOfferOutlinedIcon fontSize="small" color="action" />
                  <Typography variant="subtitle2" color="text.secondary">
                    {t('detail.tags_title')}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
                  {tags.map((tag) => (
                    <Chip
                      key={tag}
                      label={`#${tag}`}
                      size="small"
                      variant="outlined"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                        router.push(`/${locale}/explore?tag=${encodeURIComponent(tag)}`);
                      }}
                      sx={{
                        borderColor: 'primary.main',
                        color: 'primary.main',
                        cursor: 'pointer',
                        '&:hover': { bgcolor: 'primary.main', color: '#fff' },
                        transition: 'all 0.2s',
                      }}
                    />
                  ))}
                </Box>
              </Box>
            )}

            <Divider sx={{ mb: 2 }} />

            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', lineHeight: 1.6 }}>
              {t('detail.static_mode_note')}
            </Typography>
          </Box>
        </DialogContent>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={2500}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity="success"
          variant="filled"
          sx={{ borderRadius: 3 }}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
