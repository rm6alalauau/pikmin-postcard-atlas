'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Avatar,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Divider,
  Switch,
  Chip,
  IconButton,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  Snackbar,
  Card,
  CardContent,
  TextField,
  ListItemButton,
} from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import LiveHelpOutlinedIcon from '@mui/icons-material/LiveHelpOutlined';
import LogoutIcon from '@mui/icons-material/Logout';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import { useThemeMode } from '@/components/providers/ThemeProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import BackpackOutlinedIcon from '@mui/icons-material/BackpackOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import type { ThemeMode, Postcard, WishlistItem } from '@/types';
import { fetchUserPostcards, toggleHolderActive, removeHolder, fetchUserWishlist, removeFromWishlist, backfillHoldersMeta, toggleWishlistPublic } from '@/lib/supabase/api';
import { thumbnailUrl } from '@/lib/imageUtils';
import PostcardDetailModal from '@/components/shared/PostcardDetailModal';
import FeedbackModal from '@/components/shared/FeedbackModal';
import MyFeedbacks from '@/components/profile/MyFeedbacks';
import MyContributions from '@/components/profile/MyContributions';
import ContributionLeaderboard from '@/components/profile/ContributionLeaderboard';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useRegion } from '@/components/providers/RegionProvider';
import { REGION_GROUPS, type Region } from '@/lib/regions';
import { LOCALES, type TranslationKeys } from '@/lib/i18n';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import PublicIcon from '@mui/icons-material/Public';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import AddLocationAltIcon from '@mui/icons-material/AddLocationAlt';

const THEME_OPTIONS: { mode: ThemeMode; icon: React.ReactElement; labelKey: TranslationKeys }[] = [
  { mode: 'light', icon: <LightModeOutlinedIcon />, labelKey: 'profile.theme_light' },
  { mode: 'dark', icon: <DarkModeOutlinedIcon />, labelKey: 'profile.theme_dark' },
  { mode: 'system', icon: <SettingsBrightnessIcon />, labelKey: 'profile.theme_system' },
];

export default function ProfilePage() {
  const { session, user, loading: authLoading, signInWithGoogle, signOut } = useAuth();
  const { mode, setMode } = useThemeMode();
  const { t, locale, setLocale } = useLocale();
  const { region, setRegion, allRegions } = useRegion();
  const supabase = createClient();

  // 編輯使用者 metadata
  const [editingMeta, setEditingMeta] = useState(false);
  const [nickname, setNickname] = useState('');
  const [friendCode, setFriendCode] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [regionExpanded, setRegionExpanded] = useState(false);

  useEffect(() => {
    if (user) {
      setNickname(user.user_metadata?.nickname || '');
      setFriendCode(user.user_metadata?.friendCode || '');
    }
  }, [user]);

  const handleSaveMeta = async () => {
    setSavingMeta(true);
    const { error } = await supabase.auth.updateUser({
      data: { nickname, friendCode },
    });
    setSavingMeta(false);
    if (!error) {
      setEditingMeta(false);
      // Auto-backfill empty holders records
      if (nickname.trim() && friendCode.trim()) {
        const backfillResult = await backfillHoldersMeta(nickname.trim(), friendCode.trim());
        if (backfillResult.success && backfillResult.updated > 0) {
          showMessage(t('wishlist.backfill_success', { count: backfillResult.updated }), 'success');
        }
      }
    } else {
      console.error('Failed to update meta:', error);
    }
  };

  // 使用者的明信片清單（真實抓取）
  const [myCards, setMyCards] = useState<(Postcard & { is_active: boolean })[]>([]);
  const [loadingCards, setLoadingCards] = useState(false);

  // 操作狀態與回饋
  const [processingGuid, setProcessingGuid] = useState<string | null>(null);
  const [openSnackbar, setOpenSnackbar] = useState(false);
  const [snackbarMsg, setSnackbarMsg] = useState({ text: '', severity: 'info' as 'error' | 'success' | 'info' });
  const [deleteConfirmDialog, setDeleteConfirmDialog] = useState<string | null>(null);
  const [selectedCard, setSelectedCard] = useState<Postcard | null>(null);

  // 回報表單 State
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  // Wishlist state
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [loadingWishlist, setLoadingWishlist] = useState(false);
  const [activeTab, setActiveTab] = useState<'owned' | 'wanted'>('owned');
  const [wishlistProcessing, setWishlistProcessing] = useState<string | null>(null);

  const showMessage = (text: string, severity: 'error' | 'success' | 'info' = 'info') => {
    setSnackbarMsg({ text, severity });
    setOpenSnackbar(true);
  };

  useEffect(() => {
    if (!session) return;
    setLoadingCards(true);
    fetchUserPostcards().then((postcards) => {
      setMyCards(postcards);
      setLoadingCards(false);
    });
    // Also fetch wishlist
    setLoadingWishlist(true);
    fetchUserWishlist().then((items) => {
      setWishlist(items);
      setLoadingWishlist(false);
    });
  }, [session]);

  const handleToggleCard = async (guid: string, currentActive: boolean) => {
    if (processingGuid) return;
    setProcessingGuid(guid);

    const res = await toggleHolderActive(guid, !currentActive);
    if (res.success) {
      setMyCards((prev) =>
        prev.map((c) => (c.guid === guid ? { ...c, is_active: !currentActive } : c))
      );
      showMessage(!currentActive ? '已開啟明信片分享' : '已關閉明信片分享', 'success');
    } else {
      showMessage(`切換失敗：${res.error}`, 'error');
    }
    setProcessingGuid(null);
  };

  const confirmDelete = (guid: string) => {
    setDeleteConfirmDialog(guid);
  };

  const executeDeleteCard = async () => {
    const guid = deleteConfirmDialog;
    if (!guid) return;

    setDeleteConfirmDialog(null);
    setProcessingGuid(guid);

    const res = await removeHolder(guid);
    if (res.success) {
      setMyCards((prev) => prev.filter((c) => c.guid !== guid));
      showMessage('明信片下架成功', 'success');
    } else {
      showMessage(`刪除失敗：${res.error}`, 'error');
    }
    setProcessingGuid(null);
  };

  const renderSettingsBlock = () => (
    <Paper
      elevation={0}
      sx={{
        mt: !session ? 6 : 0,
        mb: 3,
        p: 2,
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
          .map(code => allRegions.find(r => r.code === code))
          .filter((r): r is Region => !!r);
        if (groupRegions.length === 0) return null;
        return (
          <Box key={gi} sx={{ mb: gi < REGION_GROUPS.length - 1 ? 1.5 : 0 }}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 600, mb: 0.5, display: 'block', letterSpacing: '0.05em' }}
            >
              {t(group.labelKey as any)}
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
                  {t(r.nameKey as any)}
                </Button>
              ))}
            </Box>
          </Box>
        );
      })}

      <Divider sx={{ my: 2 }} />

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

      <Divider sx={{ my: 2 }} />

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
  );

  if (authLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!session) {
    return (
      <>
        <Box
        sx={{
          p: { xs: 2, sm: 3 },
          maxWidth: 500,
          mx: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '70vh',
        }}
      >
        {/* Pikmin Illustration */}
        <Box
          sx={{
            width: 120,
            height: 120,
            borderRadius: '50%',
            bgcolor: 'primary.main',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mb: 3,
            fontSize: 60,
            boxShadow: '0 8px 32px rgba(74, 124, 89, 0.25)',
          }}
          className="animate-float"
        >
          <BackpackOutlinedIcon sx={{ fontSize: 60, color: '#fff' }} />
        </Box>

        <Typography variant="h5" fontWeight={700} sx={{ mb: 1 }}>
          {t('profile.login_title')}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          textAlign="center"
          sx={{ mb: 4, maxWidth: 300 }}
        >
          {t('profile.login_subtitle')}
        </Typography>

        <Button
          variant="contained"
          size="large"
          startIcon={<GoogleIcon />}
          onClick={signInWithGoogle}
          sx={{
            px: 4,
            py: 1.5,
            borderRadius: 30,
            fontSize: '1rem',
            bgcolor: 'primary.main',
            boxShadow: '0 4px 16px rgba(74, 124, 89, 0.3)',
            '&:hover': {
              boxShadow: '0 6px 20px rgba(74, 124, 89, 0.4)',
              transform: 'translateY(-1px)',
            },
            transition: 'all 0.2s',
          }}
        >
          {t('profile.login_button')}
        </Button>

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ mt: 2, textAlign: 'center' }}
        >
          {t('profile.privacy_notice')}
        </Typography>

        {/* Theme + Language + Region Selector (accessible without login) */}
        {renderSettingsBlock()}

        {/* 測試模式：直接顯示排行榜 */}
        <Paper elevation={0} sx={{ mt: 3, borderRadius: '24px', bgcolor: 'background.paper', border: 1, borderColor: 'divider', overflow: 'hidden', width: '100%' }}>
          <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <EmojiEventsIcon fontSize="small" color="action" />
            <Typography variant="subtitle1" fontWeight={700}>貢獻排行榜 (預覽模式)</Typography>
          </Box>
          <Divider />
          <ContributionLeaderboard />
        </Paper>

          {/* 意見回饋按鈕 */}
          <Button
            variant="text"
            startIcon={<LiveHelpOutlinedIcon />}
            onClick={() => setFeedbackOpen(true)}
            sx={{ mt: 3, display: 'flex', mx: 'auto', borderRadius: 3, px: 3, color: 'text.secondary', '&:hover': { bgcolor: 'action.hover' } }}
          >
            {t('profile.feedback_button')}
          </Button>

          {/* 免責聲明 (未登入版) */}
          <Typography 
            variant="caption" 
            sx={{ 
              mt: 2, 
              display: 'block', 
              textAlign: 'center', 
              color: (theme) => theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.45)' : 'text.disabled',
              lineHeight: 1.5,
              fontSize: '0.7rem'
            }}
          >
            {t('profile.disclaimer')}
          </Typography>
        </Box>

        <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      </>
    );
  }

  // ===== Logged In State =====
  const avatarLetter = (user?.user_metadata?.nickname || user?.email)?.[0]?.toUpperCase() || '?';

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1200, mx: 'auto' }}>
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <BackpackOutlinedIcon sx={{ fontSize: 32, color: '#5B8DB8' }} />
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              color: '#5B8DB8', // 改為純色
            }}
          >
            {t('profile.title')}
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary">
          {t('profile.login_subtitle')}
        </Typography>
      </Box>

      {/* Content area - narrower for forms/cards */}
      <Box sx={{ maxWidth: 600 }}>
        <Card
          elevation={0}
          sx={{
            mb: 3,
            borderRadius: '24px',
            border: 1,
            borderColor: 'divider',
            overflow: 'visible',
          }}
        >
          <CardContent sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, p: 2.5 }}>
            <Avatar
              sx={{
                width: 56,
                height: 56,
                bgcolor: 'primary.main',
                fontSize: 24,
                fontWeight: 700,
                mt: 0.5,
              }}
            >
              {avatarLetter}
            </Avatar>
            <Box sx={{ flex: 1 }}>
              {!editingMeta ? (
                <>
                  <Typography variant="h6" fontWeight={700}>
                    {user?.user_metadata?.nickname || t('profile.no_nickname')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {user?.email}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                    <Chip
                      label={`${t('profile.code_prefix')}: ${user?.user_metadata?.friendCode || t('profile.code_empty')}`}
                      size="small"
                      color="primary"
                      variant="outlined"
                      onClick={() => {
                        const code = user?.user_metadata?.friendCode;
                        if (code) {
                          navigator.clipboard.writeText(code);
                          showMessage(t('profile.copied_code'), 'success');
                        }
                      }}
                      sx={{ cursor: user?.user_metadata?.friendCode ? 'pointer' : 'default' }}
                    />
                    <IconButton size="small" onClick={() => setEditingMeta(true)}>
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <TextField
                    label={t('profile.nickname_label')}
                    size="small"
                    value={nickname}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNickname(e.target.value)}
                    fullWidth
                  />
                  <TextField
                    label={t('profile.friend_code_label')}
                    size="small"
                    value={friendCode}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFriendCode(e.target.value.replace(/\D/g, ''))}
                    inputProps={{ maxLength: 12 }}
                    fullWidth
                  />
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button
                      size="small"
                      variant="contained"
                      onClick={handleSaveMeta}
                      disabled={savingMeta}
                      startIcon={savingMeta ? <CircularProgress size={14} /> : <CheckIcon />}
                    >
                      {t('profile.save')}
                    </Button>
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => {
                        setEditingMeta(false);
                        setNickname(user?.user_metadata?.nickname || '');
                        setFriendCode(user?.user_metadata?.friendCode || '');
                      }}
                      disabled={savingMeta}
                      sx={{ color: 'text.secondary' }}
                    >
                      {t('profile.cancel')}
                    </Button>
                  </Box>
                </Box>
              )}
            </Box>
            <IconButton
              onClick={signOut}
              sx={{ color: 'text.secondary' }}
            >
              <LogoutIcon />
            </IconButton>
          </CardContent>
        </Card>

        {/* Region + Language + Theme Selector */}
        {renderSettingsBlock()}

        {/* My Cards Section */}
        <Paper
          elevation={0}
          sx={{
            borderRadius: '24px',
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            overflow: 'hidden',
          }}
        >
          <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <MailOutlineIcon fontSize="small" color="action" />
              <Typography variant="subtitle1" fontWeight={700}>
                {t('profile.my_postcards')}
              </Typography>
            </Box>
            <Chip
              label={activeTab === 'owned' 
                ? t('profile.cards_listed', { active: myCards.filter((c) => c.is_active).length, total: myCards.length })
                : `${wishlist.length}`
              }
              size="small"
              sx={{
                bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(168, 213, 176, 0.15)' : 'rgba(74, 124, 89, 0.1)',
                color: 'primary.main',
                fontWeight: 600,
                border: 'none',
              }}
            />
          </Box>

          {/* Tabs */}
          <Box sx={{ display: 'flex', gap: 1, px: 2, pb: 1.5 }}>
            <Chip
              label={t('wishlist.tab_owned')}
              onClick={() => setActiveTab('owned')}
              color={activeTab === 'owned' ? 'primary' : 'default'}
              variant={activeTab === 'owned' ? 'filled' : 'outlined'}
              sx={{ fontWeight: activeTab === 'owned' ? 700 : 400 }}
            />
            <Chip
              label={t('wishlist.tab_wanted')}
              onClick={() => setActiveTab('wanted')}
              color={activeTab === 'wanted' ? 'primary' : 'default'}
              variant={activeTab === 'wanted' ? 'filled' : 'outlined'}
              sx={{ fontWeight: activeTab === 'wanted' ? 700 : 400 }}
            />
          </Box>

          <Divider />

          {activeTab === 'owned' && (
          <>
          <Alert severity="info" sx={{ mx: 2, mt: 1.5, borderRadius: 2 }}>
            {t('profile.toggle_hint')}
          </Alert>

          {loadingCards ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
              <CircularProgress />
            </Box>
          ) : myCards.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {t('profile.no_cards')}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {t('profile.no_cards_hint')}
              </Typography>
            </Box>
          ) : (
            <List sx={{ p: 0 }}>
              {myCards.map((card, idx) => (
                <React.Fragment key={card.guid}>
                  <ListItem
                    className="animate-fade-in-up"
                    sx={{
                      py: 1.5,
                      px: 2,
                      animationDelay: `${idx * 50}ms`,
                      animationFillMode: 'backwards',
                      opacity: card.is_active ? 1 : 0.5,
                      transition: 'opacity 0.3s ease',
                    }}
                    secondaryAction={
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Switch
                          checked={card.is_active}
                          onChange={() => handleToggleCard(card.guid, card.is_active)}
                          color="primary"
                          disabled={processingGuid === card.guid}
                        />
                        <IconButton
                          edge="end"
                          size="small"
                          color="error"
                          aria-label={t('profile.delete')}
                          onClick={() => confirmDelete(card.guid)}
                          disabled={processingGuid === card.guid}
                        >
                          {processingGuid === card.guid ? (
                            <CircularProgress size={20} color="inherit" />
                          ) : (
                            <DeleteOutlineIcon fontSize="small" />
                          )}
                        </IconButton>
                      </Box>
                    }
                  >
                    <ListItemAvatar>
                      <Avatar
                        variant="rounded"
                        src={thumbnailUrl(card.image_url)}
                        alt={card.name}
                        sx={{ width: 56, height: 56, borderRadius: 2, cursor: 'pointer', mr: 1 }}
                        onClick={() => setSelectedCard(card)}
                      />
                    </ListItemAvatar>
                    <ListItemText
                      primary={
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          noWrap
                          sx={{ cursor: 'pointer', '&:hover': { color: 'primary.main' } }}
                          onClick={() => setSelectedCard(card)}
                        >
                          {card.name}
                        </Typography>
                      }
                      secondary={
                        <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                          {card.tags?.slice(0, 2).map((tag: string) => (
                            <Chip
                              key={tag}
                              label={tag}
                              size="small"
                              sx={{ height: 18, fontSize: '0.6rem' }}
                            />
                          ))}
                        </Box>
                      }
                      secondaryTypographyProps={{ component: 'div' }}
                    />
                  </ListItem>
                  {idx < myCards.length - 1 && <Divider variant="inset" />}
                </React.Fragment>
              ))}
            </List>
          )}
          </> /* end owned tab */
          )}

          {/* Wanted Tab */}
          {activeTab === 'wanted' && (
            <>
              {loadingWishlist ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                  <CircularProgress />
                </Box>
              ) : wishlist.length === 0 ? (
                <Box sx={{ py: 6, textAlign: 'center' }}>
                  <Typography variant="body2" color="text.secondary">
                    {t('wishlist.no_items')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                    {t('wishlist.no_items_hint')}
                  </Typography>
                </Box>
              ) : (
                <List sx={{ p: 0 }}>
                  {wishlist.map((item, idx) => (
                    <React.Fragment key={item.postcard_guid}>
                      <ListItem
                        className="animate-fade-in-up"
                        sx={{
                          py: 1.5,
                          px: 2,
                          animationDelay: `${idx * 50}ms`,
                          animationFillMode: 'backwards',
                        }}
                        secondaryAction={
                          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Switch
                              checked={item.is_public}
                              disabled={wishlistProcessing === item.postcard_guid}
                              onChange={async () => {
                                setWishlistProcessing(item.postcard_guid);
                                const res = await toggleWishlistPublic(item.postcard_guid, !item.is_public);
                                if (res.success) {
                                  setWishlist(prev => prev.map(w => w.postcard_guid === item.postcard_guid ? { ...w, is_public: !item.is_public } : w));
                                }
                                setWishlistProcessing(null);
                              }}
                              color="primary"
                            />
                            <IconButton
                              size="small"
                              color="error"
                              disabled={wishlistProcessing === item.postcard_guid}
                              onClick={async () => {
                                setWishlistProcessing(item.postcard_guid);
                                const res = await removeFromWishlist(item.postcard_guid);
                                if (res.success) {
                                  setWishlist(prev => prev.filter(w => w.postcard_guid !== item.postcard_guid));
                                  showMessage(t('wishlist.removed'), 'success');
                                } else {
                                  showMessage(t('wishlist.remove_failed'), 'error');
                                }
                                setWishlistProcessing(null);
                              }}
                            >
                              {wishlistProcessing === item.postcard_guid ? (
                                <CircularProgress size={20} color="inherit" />
                              ) : (
                                <DeleteOutlineIcon fontSize="small" />
                              )}
                            </IconButton>
                          </Box>
                        }
                      >
                        <ListItemAvatar>
                          <Avatar
                            variant="rounded"
                            src={thumbnailUrl(item.image_url)}
                            alt={item.name}
                            sx={{ width: 56, height: 56, borderRadius: 2, cursor: 'pointer', mr: 1 }}
                            onClick={() => setSelectedCard({ guid: item.guid, name: item.name, lat: item.lat, lng: item.lng, image_url: item.image_url, tags: item.tags } as Postcard)}
                          />
                        </ListItemAvatar>
                        <ListItemText
                          primary={
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              noWrap
                              sx={{ cursor: 'pointer', '&:hover': { color: 'primary.main' } }}
                              onClick={() => setSelectedCard({ guid: item.guid, name: item.name, lat: item.lat, lng: item.lng, image_url: item.image_url, tags: item.tags } as Postcard)}
                            >
                              {item.name}
                            </Typography>
                          }
                          secondary={
                            <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                              <Chip
                                label={item.is_public ? t('wishlist.public') : t('wishlist.private')}
                                size="small"
                                sx={{ height: 20, fontSize: '0.6rem' }}
                              />
                              {item.tags?.slice(0, 2).map((tag: string) => (
                                <Chip
                                  key={tag}
                                  label={tag}
                                  size="small"
                                  sx={{ height: 18, fontSize: '0.6rem' }}
                                />
                              ))}
                            </Box>
                          }
                          secondaryTypographyProps={{ component: 'div' }}
                        />
                      </ListItem>
                      {idx < wishlist.length - 1 && <Divider variant="inset" />}
                    </React.Fragment>
                  ))}
                </List>
              )}
            </>
          )}
        </Paper>

        {/* 我的回報明細 */}
        <MyFeedbacks />

        {/* 貢獻排行榜 */}
        <Paper
          elevation={0}
          sx={{
            mt: 3,
            borderRadius: '24px',
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            overflow: 'hidden',
          }}
        >
          <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <EmojiEventsIcon fontSize="small" color="action" />
            <Typography variant="subtitle1" fontWeight={700}>
              貢獻排行榜
            </Typography>
          </Box>
          <Divider />
          <ContributionLeaderboard />
        </Paper>

        {/* 我的貢獻明細 */}
        <Paper
          elevation={0}
          sx={{
            mt: 3,
            borderRadius: '24px',
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            overflow: 'hidden',
          }}
        >
          <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <AddLocationAltIcon fontSize="small" color="action" />
            <Typography variant="subtitle1" fontWeight={700}>
              我的貢獻紀錄
            </Typography>
          </Box>
          <Divider />
          <MyContributions />
        </Paper>

        {/* 自訂對話框：取代 window.confirm，避免被瀏覽器靜默阻擋 */}
        <Dialog
          open={!!deleteConfirmDialog}
          onClose={() => setDeleteConfirmDialog(null)}
          PaperProps={{ sx: { borderRadius: 3, p: 1 } }}
        >
          <DialogTitle sx={{ fontWeight: 800 }}>{t('profile.delete_confirm_title')}</DialogTitle>
          <DialogContent>
            <DialogContentText>
              {t('profile.delete_confirm_text')}
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleteConfirmDialog(null)} color="inherit" sx={{ fontWeight: 600 }}>
              {t('common.cancel')}
            </Button>
            <Button onClick={executeDeleteCard} color="error" variant="contained" disableElevation sx={{ borderRadius: 2, fontWeight: 600 }}>
              {t('profile.delete')}
            </Button>
          </DialogActions>
        </Dialog>

        {/* 錯誤與成功的回饋浮窗：取代 alert */}
        <Snackbar
          open={openSnackbar}
          autoHideDuration={6000}
          onClose={() => setOpenSnackbar(false)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert
            onClose={() => setOpenSnackbar(false)}
            severity={snackbarMsg.severity}
            sx={{ width: '100%', borderRadius: 2, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
          >
            {/* 若回傳字串包含換行，我們使用 pre-line 讓其正常渲染 */}
            <span style={{ whiteSpace: 'pre-line' }}>{snackbarMsg.text}</span>
          </Alert>
        </Snackbar>

        {/* 點擊看大圖的詳細資訊 Modal */}
        {selectedCard && (
          <PostcardDetailModal
            open={!!selectedCard}
            postcard={selectedCard}
            onClose={() => setSelectedCard(null)}
          />
        )}
        
        {/* 意見回饋按鈕 */}
        <Button
          variant="text"
          startIcon={<LiveHelpOutlinedIcon />}
          onClick={() => setFeedbackOpen(true)}
          sx={{ mt: 4, mb: 1, display: 'flex', mx: 'auto', borderRadius: 3, px: 3, color: 'text.secondary', '&:hover': { bgcolor: 'action.hover' } }}
        >
          {t('profile.feedback_button')}
        </Button>

        {/* 免責聲明 (已登入版) */}
        <Typography 
          variant="caption" 
          sx={{ 
            display: 'block', 
            mt: 6, 
            textAlign: 'center',
            color: (theme) => theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.45)' : 'text.disabled',
            lineHeight: 1.5
          }}
        >
          {t('profile.disclaimer')}
        </Typography>
      </Box> {/* end content area */}

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </Box>
  );
}
