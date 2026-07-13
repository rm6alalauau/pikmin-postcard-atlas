'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Box,
  Typography,
  Slider,
  ToggleButtonGroup,
  ToggleButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
  IconButton,
  Chip,
  Paper,
  Skeleton,
  Alert,
  Button,
  TextField,
  InputAdornment,
  ClickAwayListener,
  CircularProgress,
} from '@mui/material';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import ViewListOutlinedIcon from '@mui/icons-material/ViewListOutlined';
import NavigationIcon from '@mui/icons-material/Navigation';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import PlaceIcon from '@mui/icons-material/Place';
import CloseIcon from '@mui/icons-material/Close';
import type { Postcard, ViewMode } from '@/types';
import { formatDistance } from '@/lib/mockData';
import { fetchNearbyPostcards } from '@/lib/localPostcardAPI';
import { haversineMeters } from '@/lib/geoUtils';
import { LOCAL_DATA_CHANGED_EVENT } from '@/lib/dataSyncManager';
import { thumbnailUrl } from '@/lib/imageUtils';
import PostcardDetailModal from '@/components/shared/PostcardDetailModal';
import { useLocale } from '@/components/providers/LocaleProvider';
import dynamic from 'next/dynamic';

// Dynamically import map component (Leaflet requires browser)
const RadarMap = dynamic(() => import('@/components/radar/MapView'), {
  ssr: false,
  loading: () => (
    <Box sx={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover', borderRadius: 4 }}>
      <Typography color="text.secondary">Loading map...</Typography>
    </Box>
  ),
});

const RADIUS_MARKS = [
  { value: 500, label: '500m' },
  { value: 5000, label: '5km' },
];

// Nominatim search result type
interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export default function RadarPage() {
  const { t, locale } = useLocale();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [radius, setRadius] = useState(2000);
  const [userLat, setUserLat] = useState<number | null>(null);
  const [userLng, setUserLng] = useState<number | null>(null);
  const [locError, setLocError] = useState<string | null>(null);
  const [selectedPostcard, setSelectedPostcard] = useState<Postcard | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  
  // 快取邏輯相關狀態
  const [allCachedPostcards, setAllCachedPostcards] = useState<(Postcard & { distance_m: number; holder_count: number })[]>([]);
  const [displayPostcards, setDisplayPostcards] = useState<(Postcard & { distance_m: number; holder_count: number })[]>([]);
  const lastFetchPos = useRef<{ lat: number; lng: number } | null>(null);
  
  const [forceLoadAll, setForceLoadAll] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  
  const [loading, setLoading] = useState(true);

  // === Address Search State ===
  const [addressInput, setAddressInput] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [activeLocationLabel, setActiveLocationLabel] = useState<string | null>(null);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const fetchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 載入使用者偏好設定 (Load saved preferences)
  useEffect(() => {
    const savedMode = localStorage.getItem('pikmin-radar-view-mode') as ViewMode | null;
    if (savedMode === 'list' || savedMode === 'map') setViewMode(savedMode);

    const savedRadius = localStorage.getItem('pikmin-radar-radius');
    if (savedRadius) setRadius(Number(savedRadius));
  }, []);

  useEffect(() => {
    const handleDataChange = () => {
      setAllCachedPostcards([]);
      setRefreshTrigger((value) => value + 1);
    };
    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleDataChange);
    return () => window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleDataChange);
  }, []);

  const refreshLocation = () => {
    setLoading(true);
    if (!navigator.geolocation) {
      setLocError(t('radar.geo_unsupported'));
      setUserLat(25.0339);
      setUserLng(121.5645);
      lastFetchPos.current = null;
      setRefreshTrigger(prev => prev + 1);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLat(pos.coords.latitude);
        setUserLng(pos.coords.longitude);
        setLocError(null);
        lastFetchPos.current = null;
        setRefreshTrigger(prev => prev + 1);
      },
      () => {
        setLocError(t('radar.geo_failed'));
        setUserLat(25.0339);
        setUserLng(121.5645);
        lastFetchPos.current = null;
        setRefreshTrigger(prev => prev + 1);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Get user location on mount
  useEffect(() => {
    refreshLocation();
  }, []);

  // === Address Search with Nominatim ===


  // 根據使用者選擇的語言設定 Nominatim 回傳語言優先順序
  // 避免出現簡體中文結果（zh-TW 使用者），同時保留各語系自然體驗
  const nominatimLang = useMemo(() => {
    const langMap: Record<string, string> = {
      'zh-TW': 'zh-TW,en',  // 繁體中文優先，English fallback（不含 zh 避免簡體）
      'ja': 'ja,en',
      'ko': 'ko,en',
      'en': 'en',
    };
    return langMap[locale] || 'en';
  }, [locale]);

  const searchAddress = useCallback(async (query: string) => {
    if (!query.trim() || query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&accept-language=${nominatimLang}`,
        { headers: { 'User-Agent': 'PikminPostcardHub/1.0' } }
      );
      if (res.ok) {
        const data: NominatimResult[] = await res.json();
        setSearchResults(data);
        setSearchOpen(data.length > 0);
      }
    } catch (err) {
      console.error('Nominatim search failed:', err);
    } finally {
      setSearchLoading(false);
    }
  }, [nominatimLang]);

  // Debounced address search
  const handleAddressInput = (val: string) => {
    setAddressInput(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (!val.trim()) {
      setSearchResults([]);
      setSearchOpen(false);
      return;
    }
    searchDebounceRef.current = setTimeout(() => searchAddress(val), 600);
  };

  // Select a search result
  const handleSelectAddress = (result: NominatimResult) => {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    setUserLat(lat);
    setUserLng(lng);
    setLocError(null);
    setActiveLocationLabel(result.display_name.split(',').slice(0, 3).join(', '));
    lastFetchPos.current = null;
    setRefreshTrigger(prev => prev + 1);
    setSearchOpen(false);
    setAddressInput('');
    setSearchResults([]);
  };

  // Clear custom location and go back to GPS
  const handleClearCustomLocation = () => {
    setActiveLocationLabel(null);
    refreshLocation();
  };

  // 🔄 當位置或半徑變化時的智慧快取邏輯
  useEffect(() => {
    if (userLat === null || userLng === null) return;

    // 定義「是否需要重新從資料庫抓取」
    // 條件：移動距離 > 2000m 或 快取為空
    const needsFetch = !lastFetchPos.current || 
      allCachedPostcards.length === 0 ||
      haversineMeters(userLat, userLng, lastFetchPos.current.lat, lastFetchPos.current.lng) > 2000;

    if (!needsFetch) {
      // ✅ 情況一：在快取緩衝區內，直接進行本地過濾 (瞬間反應)
      const filtered = allCachedPostcards
        .map(p => ({
          ...p,
          distance_m: haversineMeters(userLat, userLng, p.lat, p.lng)
        }))
        .filter(p => p.distance_m <= radius)
        .sort((a, b) => a.distance_m - b.distance_m);
      
      setDisplayPostcards(filtered);
      setLoading(false);
      return;
    }

    // ✅ 情況二：超出快取區，發起新的 API 請求 (Fetch 10km Buffer)
    if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current);

    fetchTimeoutRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        // 永遠索取 10km 的大範圍，傳入 limit
        const data = await fetchNearbyPostcards(userLat, userLng, 10000, forceLoadAll ? -1 : 300);
        setAllCachedPostcards(data);
        lastFetchPos.current = { lat: userLat, lng: userLng };
        
        // 同時更新顯示列表 (根據當前 Slider 半徑)
        const currentFiltered = data
          .filter(p => p.distance_m <= radius)
          .sort((a, b) => a.distance_m - b.distance_m);
        setDisplayPostcards(currentFiltered);
      } catch (err) {
        console.error('Fetch error:', err);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current);
    };
  }, [userLat, userLng, radius, allCachedPostcards.length, forceLoadAll, refreshTrigger]);

  const handleLoadAll = () => {
    setForceLoadAll(true);
    setAllCachedPostcards([]); // 強制觸發重新獲取
  };

  const handleOpenDetail = (postcard: Postcard) => {
    setSelectedPostcard(postcard);
    setModalOpen(true);
  };

  const handleNavigate = (lat: number, lng: number) => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
      '_blank'
    );
  };

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1200, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <ExploreOutlinedIcon sx={{ fontSize: 32, color: '#4A7C59' }} />
            <Typography
              variant="h4"
              sx={{
                fontWeight: 700,
                color: '#4A7C59', // 改為純色
              }}
            >
              {t('radar.title')}
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {t('radar.subtitle')}
          </Typography>
        </Box>
        <IconButton 
          onClick={refreshLocation} 
          disabled={loading}
          sx={{ 
            bgcolor: 'action.hover',
            '&:hover': { bgcolor: 'action.selected' }
          }}
          title={t('radar.refresh')}
        >
          <RefreshIcon sx={{ 
            animation: loading ? 'spin 1s linear infinite' : 'none',
            '@keyframes spin': {
              '0%': { transform: 'rotate(0deg)' },
              '100%': { transform: 'rotate(360deg)' }
            }
          }} />
        </IconButton>
      </Box>

      {/* Address Search Bar */}
      <ClickAwayListener onClickAway={() => setSearchOpen(false)}>
        <Box sx={{ position: 'relative', mb: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder={t('radar.search_placeholder')}
            value={addressInput}
            onChange={(e) => handleAddressInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && addressInput.trim()) {
                if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
                searchAddress(addressInput);
              }
            }}
            onFocus={() => { if (searchResults.length > 0) setSearchOpen(true); }}
            sx={{
              '& .MuiOutlinedInput-root': {
                borderRadius: 3,
                bgcolor: 'background.paper',
              },
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon color="action" />
                </InputAdornment>
              ),
              endAdornment: searchLoading ? (
                <InputAdornment position="end">
                  <CircularProgress size={18} />
                </InputAdornment>
              ) : addressInput ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => { setAddressInput(''); setSearchResults([]); setSearchOpen(false); }}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />

          {/* Search Results Dropdown */}
          {searchOpen && searchResults.length > 0 && (
            <Paper
              elevation={8}
              sx={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                mt: 0.5,
                zIndex: 1200,
                borderRadius: 3,
                overflow: 'hidden',
                maxHeight: 280,
                overflowY: 'auto',
              }}
            >
              {searchResults.map((result) => (
                <Box
                  key={result.place_id}
                  onClick={() => handleSelectAddress(result)}
                  sx={{
                    px: 2,
                    py: 1.5,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 1.5,
                    cursor: 'pointer',
                    transition: 'background 0.15s',
                    '&:hover': { bgcolor: 'action.hover' },
                    borderBottom: 1,
                    borderColor: 'divider',
                    '&:last-child': { borderBottom: 0 },
                  }}
                >
                  <PlaceIcon sx={{ color: 'primary.main', mt: 0.25, flexShrink: 0 }} fontSize="small" />
                  <Typography variant="body2" sx={{ lineHeight: 1.5 }}>
                    {result.display_name}
                  </Typography>
                </Box>
              ))}
            </Paper>
          )}
        </Box>
      </ClickAwayListener>

      {/* Active Custom Location Indicator */}
      {activeLocationLabel && (
        <Alert
          severity="success"
          icon={<PlaceIcon fontSize="small" />}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<MyLocationIcon />}
              onClick={handleClearCustomLocation}
              sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              {t('radar.use_gps')}
            </Button>
          }
          sx={{ mb: 2, borderRadius: 3, alignItems: 'center' }}
        >
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {activeLocationLabel}
          </Typography>
        </Alert>
      )}

      {locError && (
        <Alert severity="info" sx={{ mb: 2, borderRadius: 3 }}>
          {locError}
        </Alert>
      )}

      {/* Warning when max limit is hit */}
      {displayPostcards.length >= 300 && !forceLoadAll && (
        <Alert
          severity="warning"
          sx={{
            mb: 2,
            borderRadius: '24px',
            alignItems: { xs: 'flex-start', sm: 'center' },
            '& .MuiAlert-message': {
              width: '100%',
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'flex-start', sm: 'center' },
              justifyContent: 'space-between',
              gap: 2,
            }
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 500, lineHeight: 1.5, mt: { xs: 0.5, sm: 0 } }}>
            {t('radar.limit_warning')}
          </Typography>
          
          <Button
            onClick={handleLoadAll}
            disabled={loading}
            variant="contained"
            color="primary"
            disableElevation
            sx={{
              borderRadius: '100px',
              px: 3,
              py: 0.75,
              fontWeight: 600,
              flexShrink: 0,
              width: { xs: '100%', sm: 'auto' },
            }}
          >
            {t('radar.load_all')}
          </Button>
        </Alert>
      )}

      {/* Controls Bar */}
      <Paper
        elevation={0}
        sx={{
          px: 2.5,
          py: 2,
          mb: 2,
          borderRadius: '24px',
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
        }}
      >
        {/* Radius Slider — 上下分層排列 */}
        <Box sx={{ mb: 2, px: 0.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <MyLocationIcon color="primary" fontSize="small" />
              <Typography variant="body2" fontWeight={600}>
                {t('radar.radius')}
              </Typography>
            </Box>
            <Chip
              label={radius >= 1000 ? `${radius / 1000}km` : `${radius}m`}
              size="small"
              sx={{
                bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(168, 213, 176, 0.15)' : 'rgba(74, 124, 89, 0.1)',
                color: 'primary.main',
                fontWeight: 700,
                fontSize: '0.8rem',
                border: 'none',
              }}
            />
          </Box>
          <Slider
            aria-label={t('radar.radius')}
            value={radius}
            min={500}
            max={5000}
            step={100}
            marks={RADIUS_MARKS}
            onChange={(_, val) => setRadius(val as number)}
            onChangeCommitted={(_, val) => localStorage.setItem('pikmin-radar-radius', String(val))}
            valueLabelDisplay="auto"
            valueLabelFormat={(v) => (v >= 1000 ? `${v / 1000}km` : `${v}m`)}
          />
        </Box>

        {/* View Mode Toggle */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
          >
            📍 {t('radar.found', { count: displayPostcards.length })}
          </Typography>
          <ToggleButtonGroup
            value={viewMode}
            exclusive
            onChange={(_, val) => {
              if (val) {
                setViewMode(val);
                localStorage.setItem('pikmin-radar-view-mode', val);
              }
            }}
            size="small"
          >
            <ToggleButton value="list" aria-label={t('radar.list_mode')}>
              <ViewListOutlinedIcon fontSize="small" />
            </ToggleButton>
            <ToggleButton value="map" aria-label={t('radar.map_mode')}>
              <MapOutlinedIcon fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Paper>

      {/* Content: List or Map */}
      {userLat === null || loading ? (
        // Loading skeleton
        <Box>
          {[1, 2, 3, 4].map((i) => (
            <Skeleton
              key={i}
              variant="rounded"
              height={80}
              sx={{ mb: 1.5, borderRadius: '12px' }}
            />
          ))}
        </Box>
      ) : viewMode === 'list' ? (
        <List sx={{ p: 0 }}>
          {displayPostcards.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 6 }}>
              <Typography variant="h6" sx={{ mb: 1 }}>
                {t('radar.no_results_title')}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t('radar.no_results_subtitle')}
              </Typography>
            </Box>
          ) : (
            displayPostcards.map((postcard, idx) => (
              <ListItem
                key={postcard.guid}
                className="animate-fade-in-up"
                sx={{
                  bgcolor: 'background.paper',
                  mb: 1,
                  borderRadius: 3,
                  border: 1,
                  borderColor: 'divider',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  animationDelay: `${Math.min(idx, 15) * 50}ms`, // 💡 限制最多只有前 15 個有動畫延遲，避免幾百個項目癱瘓手機效能
                  animationFillMode: 'backwards',
                  '&:hover': {
                    borderColor: 'primary.main',
                    boxShadow: '0 2px 12px rgba(74, 124, 89, 0.12)',
                    transform: 'translateY(-1px)',
                  },
                }}
                onClick={() => handleOpenDetail(postcard)}
                secondaryAction={
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      color="primary.main"
                    >
                      {formatDistance(postcard.distance_m!)}
                    </Typography>
                    <IconButton
                      edge="end"
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNavigate(postcard.lat, postcard.lng);
                      }}
                      sx={{ color: 'secondary.main' }}
                    >
                      <NavigationIcon fontSize="small" />
                    </IconButton>
                  </Box>
                }
              >
                <ListItemAvatar>
                  <Avatar
                    variant="rounded"
                    src={thumbnailUrl(postcard.image_url)}
                    alt={postcard.name}
                    sx={{
                      width: 56,
                      height: 56,
                      borderRadius: 2,
                      mr: 1,
                    }}
                  />
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Typography variant="body1" fontWeight={600} noWrap>
                      {postcard.name}
                    </Typography>
                  }
                  secondary={
                    <Box component="span" sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                      {postcard.tags.slice(0, 3).map((tag) => (
                        <Chip
                          key={tag}
                          label={tag}
                          size="small"
                          sx={{
                            height: 20,
                            fontSize: '0.65rem',
                            bgcolor: 'action.hover',
                          }}
                        />
                      ))}
                    </Box>
                  }
                  secondaryTypographyProps={{ component: 'div' }}
                />
              </ListItem>
            ))
          )}
        </List>
      ) : (
        <Box sx={{ borderRadius: 4, overflow: 'hidden', height: { xs: 400, sm: 500 } }}>
          <RadarMap
            userLat={userLat!}
            userLng={userLng!}
            postcards={displayPostcards}
            radius={radius}
            onSelectPostcard={handleOpenDetail}
          />
        </Box>
      )}

      {/* Detail Modal */}
      <PostcardDetailModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        postcard={selectedPostcard}
        userLat={userLat ?? undefined}
        userLng={userLng ?? undefined}
      />
    </Box>
  );
}
