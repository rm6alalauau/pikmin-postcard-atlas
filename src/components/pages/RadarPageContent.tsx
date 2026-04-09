'use client';

import React, { useState, useEffect, useRef } from 'react';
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
} from '@mui/material';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import ViewListOutlinedIcon from '@mui/icons-material/ViewListOutlined';
import NavigationIcon from '@mui/icons-material/Navigation';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { Postcard, ViewMode } from '@/types';
import { formatDistance } from '@/lib/mockData';
import { fetchNearbyPostcards, haversineMeters } from '@/lib/supabase/api';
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
  { value: 2000, label: '2km' },
  { value: 5000, label: '5km' },
];

export default function RadarPage() {
  const { t } = useLocale();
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
  
  const [loading, setLoading] = useState(true);
  const fetchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 載入使用者偏好設定 (Load saved preferences)
  useEffect(() => {
    const savedMode = localStorage.getItem('pikmin-radar-view-mode') as ViewMode | null;
    if (savedMode === 'list' || savedMode === 'map') setViewMode(savedMode);

    const savedRadius = localStorage.getItem('pikmin-radar-radius');
    if (savedRadius) setRadius(Number(savedRadius));
  }, []);

  const refreshLocation = () => {
    setLoading(true);
    if (!navigator.geolocation) {
      setLocError(t('radar.geo_unsupported'));
      setUserLat(25.0339);
      setUserLng(121.5645);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLat(pos.coords.latitude);
        setUserLng(pos.coords.longitude);
        setLocError(null);
      },
      () => {
        setLocError(t('radar.geo_failed'));
        setUserLat(25.0339);
        setUserLng(121.5645);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Get user location on mount
  useEffect(() => {
    refreshLocation();
  }, []);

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
      return;
    }

    // ✅ 情況二：超出快取區，發起新的 API 請求 (Fetch 10km Buffer)
    if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current);

    fetchTimeoutRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        // 永遠索取 10km 的大範圍
        const data = await fetchNearbyPostcards(userLat, userLng, 10000);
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
  }, [userLat, userLng, radius, allCachedPostcards.length]);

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

      {locError && (
        <Alert severity="info" sx={{ mb: 2, borderRadius: 3 }}>
          {locError}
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
        {/* Radius Slider */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3.5, px: 0.5 }}>
          <MyLocationIcon color="primary" fontSize="small" />
          <Typography variant="body2" fontWeight={600} sx={{ minWidth: 65, mr: 1 }}>
            {t('radar.radius')} {radius >= 1000 ? `${radius / 1000}km` : `${radius}m`}
          </Typography>
          <Slider
            value={radius}
            min={500}
            max={5000}
            step={100}
            marks={RADIUS_MARKS}
            onChange={(_, val) => setRadius(val as number)}
            onChangeCommitted={(_, val) => localStorage.setItem('pikmin-radar-radius', String(val))}
            valueLabelDisplay="auto"
            valueLabelFormat={(v) => (v >= 1000 ? `${v / 1000}km` : `${v}m`)}
            sx={{ flex: 1 }}
          />
        </Box>

        {/* View Mode Toggle */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Chip
            label={t('radar.found', { count: displayPostcards.length })}
            color="primary"
            variant="outlined"
            size="small"
          />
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
                    src={postcard.image_url}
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
