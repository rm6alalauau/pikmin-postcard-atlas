'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  Box,
  Typography,
  Chip,
  Button,
  IconButton,
  Avatar,
  Fab,
  Divider,
  TextField,
  Snackbar,
  Alert,
  Slide,
  CircularProgress,
  DialogTitle,
  DialogActions,
} from '@mui/material';
import { TransitionProps } from '@mui/material/transitions';
import { useLocale } from '@/components/providers/LocaleProvider';
import CloseIcon from '@mui/icons-material/Close';
import NavigationIcon from '@mui/icons-material/Navigation';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import AddIcon from '@mui/icons-material/Add';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import type { Postcard, Holder } from '@/types';
import { encodePostcardSnapshot } from '@/lib/sharedPostcard';
import { formatDistance } from '@/lib/mockData';
import { fetchHolders, fetchCommunityTags, addHolder, addPostcardTag, reportPostcardTag, fetchWishlistCount, addToWishlist, removeFromWishlist } from '@/lib/supabase/api';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useRegion } from '@/components/providers/RegionProvider';
import { getSubRegionNameKey } from '@/lib/regions';
import { useRouter } from 'next/navigation';
import { heroUrl } from '@/lib/imageUtils';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import BookmarkIcon from '@mui/icons-material/Bookmark';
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
  onHolderUpdate?: () => void;
  subRegionLabel?: string;
}

export default function PostcardDetailModal({
  open,
  onClose,
  postcard,
  userLat,
  userLng,
  onHolderUpdate,
  subRegionLabel,
}: PostcardDetailModalProps) {
  const { user } = useAuth();
  const { locale, t } = useLocale();
  const { region } = useRegion();
  const router = useRouter();

  // Compute the translated sub_region label
  const computedSubRegionLabel = (() => {
    if (subRegionLabel) return subRegionLabel;
    if (!postcard?.sub_region) return undefined;
    const key = getSubRegionNameKey(postcard.country_code || region, postcard.sub_region);
    if (!key) return postcard.sub_region;
    const translated = t(key as TranslationKeys);
    return translated === key ? postcard.sub_region : translated;
  })();
  const [showAddForm, setShowAddForm] = useState(false);
  const [friendCode, setFriendCode] = useState('');
  const [nickname, setNickname] = useState('');

  // 嘗試載入使用者的預設資料
  useEffect(() => {
    if (user?.user_metadata) {
      setFriendCode(user.user_metadata.friendCode || '');
      setNickname(user.user_metadata.nickname || '');
    }
  }, [user]);
  const [note, setNote] = useState('');
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });
  const [holders, setHolders] = useState<Holder[]>([]);
  const [holdersLoading, setHoldersLoading] = useState(false);
  const [localTags, setLocalTags] = useState<string[]>([]);
  
  // Tags Actions State
  const [addingTag, setAddingTag] = useState(false);
  const [newTagVal, setNewTagVal] = useState('');
  const [tagActionLoading, setTagActionLoading] = useState(false);
  const [tagReportTarget, setTagReportTarget] = useState<string | null>(null);

  // Wishlist State
  const [wishlistCount, setWishlistCount] = useState(0);
  const [userWishlisted, setUserWishlisted] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);

  // 當 Modal 開啟時，從 Supabase 抓取持有者資料與重設標籤
  useEffect(() => {
    if (!open || !postcard) {
      setHolders([]);
      setLocalTags([]);
      return;
    }
    let cancelled = false;
    
    async function loadHolders() {
      setHoldersLoading(true);
      try {
        const data = await fetchHolders(postcard!.guid);
        if (!cancelled) setHolders(data);
      } catch (err) {
        console.error('Failed to load holders:', err);
      } finally {
        if (!cancelled) setHoldersLoading(false);
      }
    }
    setLocalTags(postcard.tags || []);
    fetchCommunityTags(postcard.guid).then((communityTags) => {
      if (cancelled) return;
      setLocalTags((current) => [...new Set([...current, ...communityTags])]);
    });
    loadHolders();

    // Fetch wishlist count
    fetchWishlistCount(postcard.guid).then(({ count, user_wishlisted }) => {
      if (cancelled) return;
      setWishlistCount(count);
      setUserWishlisted(user_wishlisted);
    });
    return () => {
      cancelled = true;
    };
  }, [open, postcard]);

  if (!postcard) return null;

  const distanceText =
    postcard.distance_m != null
      ? formatDistance(postcard.distance_m)
      : userLat && userLng
        ? formatDistance(
            haversineMeters(userLat, userLng, postcard.lat, postcard.lng)
          )
        : null;

  const handleCopyCode = (code: string) => {
    // 遊戲內的好友代碼只接受純數字，因此將 "-" 或空白等非數字字元過濾掉
    const cleanCode = code.replace(/\D/g, '');
    navigator.clipboard.writeText(cleanCode).then(() => {
      setSnackbar({ open: true, message: t('detail.copied_code', { code: cleanCode }) });
    });
  };

  const handleNavigate = () => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${postcard.lat},${postcard.lng}`,
      '_blank'
    );
  };

  const handleShareUrl = () => {
    const shareUrl = new URL(`/${locale}/explore/`, window.location.origin);
    shareUrl.searchParams.set('p', postcard.guid);
    shareUrl.searchParams.set('s', encodePostcardSnapshot(postcard));
    navigator.clipboard.writeText(shareUrl.toString()).then(() => {
      setSnackbar({ open: true, message: t('detail.copied_link') });
    });
  };

  const formatTimeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return t('time.just_now');
    if (mins < 60) return t('time.mins_ago', { count: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('time.hours_ago', { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 30) return t('time.days_ago', { count: days });
    const months = Math.floor(days / 30);
    return t('time.months_ago', { count: months });
  };

  // Tag Actions
  const executeAddTag = async () => {
    if (!newTagVal.trim() || tagActionLoading) return;
    if (localTags.length >= 8) {
      setSnackbar({ open: true, message: t('detail.tags_limit') });
      return;
    }
    if (newTagVal.length > 10) {
      setSnackbar({ open: true, message: t('detail.tags_too_long') });
      return;
    }

    setTagActionLoading(true);
    const res = await addPostcardTag({ ...postcard, tags: localTags }, newTagVal);
    if (res.success) {
      setLocalTags([...localTags, newTagVal.trim()]);
      setAddingTag(false);
      setNewTagVal('');
      setSnackbar({ open: true, message: t('detail.tags_added') });
    } else {
      setSnackbar({ open: true, message: res.error || t('detail.tags_add_failed') });
    }
    setTagActionLoading(false);
  };

  const executeReportTag = async () => {
    if (!tagReportTarget || tagActionLoading) return;
    setTagActionLoading(true);
    
    const res = await reportPostcardTag({ ...postcard, tags: localTags }, tagReportTarget);
    if (res.success) {
      setSnackbar({ open: true, message: t('detail.report_success') });
    } else {
      setSnackbar({ open: true, message: res.error || t('detail.report_failed') });
    }
    
    setTagActionLoading(false);
    setTagReportTarget(null);
  };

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
            {/* Gradient overlay */}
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
          <Box sx={{ px: 2.5, py: 2 }}>
            {/* Navigate Button */}
            <Button
              variant="outlined"
              startIcon={<NavigationIcon />}
              fullWidth
              onClick={handleNavigate}
              sx={{ mb: 2, borderRadius: 3 }}
            >
              {t('detail.navigate')}
            </Button>

            {/* Tags */}
            <Box sx={{ mb: 2.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}>
                <LocalOfferOutlinedIcon fontSize="small" color="action" />
                <Typography variant="subtitle2" color="text.secondary">
                  {t('detail.tags_title')}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
                {localTags.map((tag) => (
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
                    onDelete={user ? () => setTagReportTarget(tag) : undefined}
                    sx={{
                      borderColor: 'primary.main',
                      color: 'primary.main',
                      cursor: 'pointer',
                      '&:hover': { bgcolor: 'primary.main', color: '#fff' },
                      transition: 'all 0.2s',
                    }}
                  />
                ))}
                
                {(!addingTag && user && localTags.length < 8) && (
                  <Chip
                    label={t('detail.tags_add')}
                    size="small"
                    variant="outlined"
                    onClick={() => setAddingTag(true)}
                    sx={{ borderStyle: 'dashed', color: 'text.secondary' }}
                  />
                )}
                
                {addingTag && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, bgcolor: 'background.paper', borderRadius: 4, p: 0.5, border: 1, borderColor: 'primary.main' }}>
                    <TextField
                      size="small"
                      variant="standard"
                      autoFocus
                      placeholder={t('detail.tags_max_chars')}
                      value={newTagVal}
                      onChange={(e) => setNewTagVal(e.target.value)}
                      inputProps={{ maxLength: 10, style: { fontSize: '0.8125rem', paddingLeft: 8 } }}
                      InputProps={{ disableUnderline: true }}
                      sx={{ width: 80 }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') executeAddTag();
                        if (e.key === 'Escape') { setAddingTag(false); setNewTagVal(''); }
                      }}
                    />
                    <IconButton size="small" color="primary" onClick={executeAddTag} disabled={tagActionLoading || !newTagVal.trim()} sx={{ p: 0.5 }}>
                      <NavigationIcon sx={{ transform: 'rotate(90deg)' }} fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => { setAddingTag(false); setNewTagVal(''); }} sx={{ p: 0.5 }}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Box>
                )}
              </Box>
            </Box>

            <Divider sx={{ mb: 2 }} />

            {/* Holders Section */}
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}>
                <PersonOutlineIcon fontSize="small" color="action" />
                <Typography variant="subtitle2" color="text.secondary">
                  {t('detail.holders_title')}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                  {t('detail.holders_count', { count: holders.length })}
                </Typography>
              </Box>

              {holders.length === 0 ? (
                <Box
                  sx={{
                    textAlign: 'center',
                    py: 4,
                    bgcolor: 'action.hover',
                    borderRadius: '16px',
                  }}
                >
                  <Typography color="text.secondary" variant="body2">
                    {t('detail.holders_empty')}
                  </Typography>
                  <Typography color="text.secondary" variant="caption">
                    {t('detail.holders_be_first')}
                  </Typography>
                </Box>
              ) : (
                holders.map((holder) => (
                  <Box
                    key={holder.id}
                    className="animate-fade-in-up"
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      p: 1.5,
                      mb: 1,
                      bgcolor: 'background.paper',
                      borderRadius: '16px',
                      border: 1,
                      borderColor: 'divider',
                      transition: 'box-shadow 0.2s',
                      '&:hover': {
                        boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                      },
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: 'primary.main',
                        width: 40,
                        height: 40,
                        fontSize: 16,
                      }}
                    >
                      {holder.nickname.charAt(0)}
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600}>
                        {holder.nickname}
                      </Typography>
                      {holder.note && (
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {holder.note}
                        </Typography>
                      )}
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                          mt: 0.25,
                        }}
                      >
                        <AccessTimeIcon sx={{ fontSize: 12, color: 'text.secondary' }} />
                        <Typography variant="caption" color="text.secondary">
                          {formatTimeAgo(holder.updated_at)}
                        </Typography>
                      </Box>
                    </Box>
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<ContentCopyIcon sx={{ fontSize: '14px !important' }} />}
                      onClick={() => handleCopyCode(holder.friend_code)}
                      sx={{
                        fontSize: '0.7rem',
                        px: 1.5,
                        py: 0.75,
                        minWidth: 0,
                        bgcolor: 'secondary.main',
                        '&:hover': { bgcolor: 'secondary.dark' },
                      }}
                    >
                      {holder.friend_code}
                    </Button>
                  </Box>
                ))
              )}
            </Box>

            {/* Wishlist count display */}
            {wishlistCount > 0 && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  px: 2,
                  py: 1.5,
                  borderRadius: '12px',
                  bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(255, 183, 77, 0.1)' : 'rgba(255, 152, 0, 0.08)',
                  mb: 2,
                }}
              >
                <BookmarkIcon sx={{ fontSize: 18, color: 'warning.main' }} />
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                  {t('wishlist.wanted_count', { count: wishlistCount })}
                </Typography>
              </Box>
            )}

            {/* Add Form (toggle) */}
            {showAddForm && (
              <Box
                className="animate-fade-in-up"
                sx={{
                  p: 2.5,
                  bgcolor: 'background.paper',
                  borderRadius: '24px',
                  border: 1,
                  borderColor: 'primary.main',
                  mb: 2,
                }}
              >
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  {t('detail.add_form_title')}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                  {t('detail.add_form_hint')}
                </Typography>
                <TextField
                  size="small"
                  label={t('detail.friend_code')}
                  placeholder="123456789012"
                  value={friendCode}
                  onChange={(e) => setFriendCode(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  fullWidth
                  required
                  sx={{ mb: 1.5 }}
                />
                <TextField
                  size="small"
                  label={t('detail.nickname')}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  fullWidth
                  required
                  sx={{ mb: 1.5 }}
                />
                <TextField
                  size="small"
                  label={t('detail.note')}
                  placeholder={t('detail.note_placeholder')}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  fullWidth
                  sx={{ mb: 1.5 }}
                />
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    variant="outlined"
                    onClick={() => setShowAddForm(false)}
                    sx={{ flex: 1 }}
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button
                    variant="contained"
                    onClick={async () => {
                      const result = await addHolder(
                        { ...postcard, tags: localTags },
                        nickname,
                        friendCode,
                        note
                      );
                      if (result.success) {
                        // 若使用者有登入，且資料與原有設定不同，順手更新使用者 metadata，讓他下次不用重填
                        if (user) {
                          const meta = user.user_metadata || {};
                          if (meta.nickname !== nickname || meta.friendCode !== friendCode) {
                            const supabase = createClient();
                            await supabase.auth.updateUser({
                              data: { nickname, friendCode }
                            });
                          }
                        }

                        setSnackbar({ open: true, message: t('detail.registered') });
                        // 重新抓取持有者清單
                        const updated = await fetchHolders(postcard.guid);
                        setHolders(updated);
                      } else {
                        setSnackbar({ open: true, message: result.error || t('detail.register_failed') });
                      }
                      setShowAddForm(false);
                    }}
                    sx={{ flex: 1 }}
                    disabled={!nickname.trim() || !friendCode.trim()}
                  >
                    {t('detail.submit')}
                  </Button>
                </Box>
              </Box>
            )}

            {/* Spacer for FAB */}
            <Box sx={{ height: 100 }} />
          </Box>
        </DialogContent>

        {/* FABs - "I have this" + "Want" */}
        {!showAddForm && (
          <Box sx={{ position: 'fixed', bottom: 24, right: 24, zIndex: 1300, display: 'flex', gap: 1.5, alignItems: 'center' }}>
            {user && (
              <Fab
                color={userWishlisted ? 'primary' : 'default'}
                variant="extended"
                disabled={wishlistLoading}
                onClick={async () => {
                  if (!user) {
                    setSnackbar({ open: true, message: t('common.login_required') });
                    return;
                  }
                  setWishlistLoading(true);
                  if (userWishlisted) {
                    const res = await removeFromWishlist(postcard.guid);
                    if (res.success) {
                      setUserWishlisted(false);
                      setWishlistCount(c => Math.max(0, c - 1));
                      setSnackbar({ open: true, message: t('wishlist.removed') });
                    } else {
                      setSnackbar({ open: true, message: res.error || t('wishlist.remove_failed') });
                    }
                  } else {
                    const res = await addToWishlist({ ...postcard, tags: localTags });
                    if (res.success) {
                      setUserWishlisted(true);
                      if (!res.already_exists) setWishlistCount(c => c + 1);
                      setSnackbar({ open: true, message: t('wishlist.added') });
                    } else {
                      setSnackbar({ open: true, message: res.error || t('wishlist.add_failed') });
                    }
                  }
                  setWishlistLoading(false);
                }}
                sx={{ px: 3 }}
              >
                {userWishlisted ? <BookmarkIcon sx={{ mr: 1 }} /> : <BookmarkBorderIcon sx={{ mr: 1 }} />}
                {userWishlisted ? t('wishlist.already_wanted') : t('wishlist.want_this')}
              </Fab>
            )}
            <Fab
              color="secondary"
              variant="extended"
              onClick={() => setShowAddForm(true)}
              sx={{ px: 3 }}
            >
              <AddIcon sx={{ mr: 1 }} />
              {t('detail.i_have_this')}
            </Fab>
          </Box>
        )}
      </Dialog>

      {/* 檢舉標籤用的防呆確認對話框 */}
      <Dialog 
        open={!!tagReportTarget} 
        onClose={() => setTagReportTarget(null)}
        PaperProps={{ sx: { borderRadius: 3, p: 1 } }}
      >
        <DialogTitle sx={{ fontWeight: 800 }}>{t('detail.report_tag_title')}</DialogTitle>
        <DialogContent>
          <Typography>
            {t('detail.report_tag_body', { tag: tagReportTarget || '' })}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t('detail.report_tag_hint')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTagReportTarget(null)} color="inherit" sx={{ fontWeight: 600 }}>
            {t('common.cancel')}
          </Button>
          <Button onClick={executeReportTag} color="error" variant="contained" disableElevation disabled={tagActionLoading} sx={{ borderRadius: 2, fontWeight: 600 }}>
            {tagActionLoading ? <CircularProgress size={20} color="inherit" /> : t('detail.report_confirm')}
          </Button>
        </DialogActions>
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

// Haversine in meters
function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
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
