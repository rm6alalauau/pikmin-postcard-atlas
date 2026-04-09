'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Typography,
  Chip,
  Card,
  CardMedia,
  CardContent,
  CardActionArea,
  Skeleton,
  Divider,
  TextField,
  InputAdornment,
  IconButton,
} from '@mui/material';
import Masonry from 'react-masonry-css';
import WhatshotIcon from '@mui/icons-material/Whatshot';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PhotoLibraryOutlinedIcon from '@mui/icons-material/PhotoLibraryOutlined';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import PublicIcon from '@mui/icons-material/Public';
import { fetchRandomPostcards, fetchAllTags, fetchPostcardByGuid, fetchTrendingPostcards, searchPostcards } from '@/lib/supabase/api';
import { getSubRegionFromCoords, getSubRegionBoundingBox, getSubRegionNames, getRegionBoundingBox } from '@/lib/regions';
import { useRegion } from '@/components/providers/RegionProvider';
import { useLocale } from '@/components/providers/LocaleProvider';
import PostcardDetailModal from '@/components/shared/PostcardDetailModal';
import type { Postcard } from '@/types';
import { useSearchParams } from 'next/navigation';

const MASONRY_BREAKPOINTS = {
  default: 4,
  1200: 3,
  900: 3,
  600: 2,
};

// 處理滑鼠滾輪轉為水平滾動 (繞過 React Passive Event 限制)
const handleNativeWheel = (e: WheelEvent) => {
  const target = e.currentTarget as HTMLDivElement;
  if (target.scrollWidth > target.clientWidth && e.deltaY !== 0) {
    target.scrollLeft += e.deltaY;
    e.preventDefault();
  }
};

const setScrollRef = (elem: HTMLDivElement | null) => {
  if (elem) {
    elem.removeEventListener('wheel', handleNativeWheel);
    elem.addEventListener('wheel', handleNativeWheel, { passive: false });
  }
};

const CARD_HEIGHTS = [200, 260, 180, 300, 220, 240, 280, 190, 250, 320, 210, 270];

export default function ExplorePage() {
  return (
    <React.Suspense fallback={<Box sx={{ p: 4, textAlign: 'center' }}><Skeleton variant="rectangular" height={300} /></Box>}>
      <ExplorePageContent />
    </React.Suspense>
  );
}

function ExplorePageContent() {
  const { t } = useLocale();
  const { region, setRegion, currentRegion, allRegions } = useRegion();

  const [allPostcards, setAllPostcards] = useState<Postcard[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedSubRegion, setSelectedSubRegion] = useState<string | null>(null);
  const [selectedPostcard, setSelectedPostcard] = useState<Postcard | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [trendingMode, setTrendingMode] = useState(false);
  const [paramsReady, setParamsReady] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const searchParams = useSearchParams();

  // 切換區域時清空子區域篩選
  useEffect(() => {
    setSelectedSubRegion(null);
  }, [region]);

  // 動態取得可用子區域名稱
  const availableSubRegions = useMemo(() => getSubRegionNames(region), [region]);

  // 1. Initial Data Fetch (Tags)
  useEffect(() => {
    async function loadInitialData() {
      try {
        const tags = await fetchAllTags();
        setAllTags(tags);
      } catch (err) {
        console.error('Failed to load tags:', err);
      }
    }
    loadInitialData();
  }, []);

  // Check URL parameters
  useEffect(() => {
    const pGuid = searchParams.get('p');
    if (pGuid) {
      fetchPostcardByGuid(pGuid).then((card) => {
        if (card) {
          setSelectedPostcard(card);
          setModalOpen(true);
        }
      });
    }
    const tagParam = searchParams.get('tag');
    if (tagParam) {
      setSelectedTag(tagParam);
      setTrendingMode(false);
    }
    setParamsReady(true);
  }, [searchParams]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 500);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // 2. Refresh Postcards
  useEffect(() => {
    if (!paramsReady) return;

    async function loadData() {
      setLoading(true);
      try {
        if (debouncedSearch) {
          const postcards = await searchPostcards(debouncedSearch, 50);
          setAllPostcards(postcards);
        } else if (trendingMode) {
          const postcards = await fetchTrendingPostcards(50);
          setAllPostcards(postcards);
        } else {
          // 先取得該區域的整體 bounding box（例如：台灣全境 or 日本全境）
          let minLat: number | undefined, maxLat: number | undefined, minLng: number | undefined, maxLng: number | undefined;

          if (selectedSubRegion) {
            // 已選子區域 → 使用子區域 bbox
            const bbox = getSubRegionBoundingBox(region, selectedSubRegion);
            if (bbox) {
              minLat = bbox.minLat; maxLat = bbox.maxLat;
              minLng = bbox.minLng; maxLng = bbox.maxLng;
            }
          } else {
            // 未選子區域 → 使用整個區域的 bbox（確保日本區域不會撈到台灣資料）
            const regionBbox = getRegionBoundingBox(region);
            if (regionBbox) {
              minLat = regionBbox.minLat; maxLat = regionBbox.maxLat;
              minLng = regionBbox.minLng; maxLng = regionBbox.maxLng;
            }
          }

          const postcards = await fetchRandomPostcards({
            limit: 50,
            tag: selectedTag,
            minLat, maxLat, minLng, maxLng,
          });
          setAllPostcards(postcards);
        }
      } catch (err) {
        console.error('Failed to load explore data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [selectedTag, selectedSubRegion, shuffleSeed, trendingMode, paramsReady, debouncedSearch, region]);

  const postcardSubRegionMap = useMemo(() => {
    const map = new Map<string, string>();
    allPostcards.forEach((p) => {
      map.set(p.guid, getSubRegionFromCoords(region, p.lat, p.lng));
    });
    return map;
  }, [allPostcards, region]);

  const handleSearchChange = (val: string) => {
    setSearchInput(val);
    if (val) {
      setSelectedTag(null);
      setSelectedSubRegion(null);
      setTrendingMode(false);
    }
  };

  const handleShuffle = () => {
    setShuffleSeed((s) => s + 1);
  };

  const handleOpenDetail = (postcard: Postcard) => {
    setSelectedPostcard(postcard);
    setModalOpen(true);
  };

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1200, mx: 'auto', overflow: 'hidden' }}>
      {/* Header */}
      <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <PhotoLibraryOutlinedIcon sx={{ fontSize: 32, color: '#C17B50' }} />
            <Typography
              variant="h4"
              sx={{ fontWeight: 700, color: '#C17B50' }}
            >
              {t('explore.title')}
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {t('explore.subtitle')}
          </Typography>
        </Box>
        <Chip
          icon={<ShuffleIcon />}
          label={t('explore.shuffle')}
          onClick={handleShuffle}
          variant="outlined"
          sx={{ flexShrink: 0 }}
        />
      </Box>

      {/* 區域選擇器 (Region Picker) */}
      <Box
        sx={{
          display: 'flex',
          gap: 0.75,
          mb: 1.5,
          pb: 0.5,
          alignItems: 'center',
        }}
      >
        <PublicIcon sx={{ fontSize: 20, color: 'text.secondary', mr: 0.5 }} />
        {allRegions.filter(r => r.subRegions.length > 0).map((r) => (
          <Chip
            key={r.code}
            label={`${r.flag} ${t(r.nameKey as any)}`}
            onClick={() => setRegion(r.code)}
            color={region === r.code ? 'primary' : 'default'}
            variant={region === r.code ? 'filled' : 'outlined'}
            size="small"
            sx={{ fontWeight: region === r.code ? 700 : 400 }}
          />
        ))}
        {/* 預留的區域顯示為 disabled */}
        {allRegions.filter(r => r.subRegions.length === 0).map((r) => (
          <Chip
            key={r.code}
            label={`${r.flag} ${t(r.nameKey as any)}`}
            size="small"
            variant="outlined"
            disabled
            sx={{ opacity: 0.5 }}
          />
        ))}
      </Box>

      {/* 搜尋列 */}
      <Box sx={{ mb: 2 }}>
        <TextField
          fullWidth
          placeholder={t('explore.search_placeholder')}
          value={searchInput}
          onChange={(e) => handleSearchChange(e.target.value)}
          variant="outlined"
          size="small"
          sx={{
            '& .MuiOutlinedInput-root': {
              borderRadius: 3,
              bgcolor: 'background.paper',
            }
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon color="action" />
              </InputAdornment>
            ),
            endAdornment: searchInput ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => handleSearchChange('')} edge="end">
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          }}
        />
      </Box>

      {/* 第一行：標籤篩選 */}
      <Box
        ref={setScrollRef}
        className="tag-chips-scroll"
        sx={{
          display: 'flex',
          flexWrap: 'nowrap',
          gap: 0.75,
          mb: 1.5,
          pb: 1,
          overflowX: 'auto',
          maxWidth: '100%',
        }}
      >
        <Chip
          icon={<WhatshotIcon />}
          label={t('explore.trending')}
          onClick={() => {
            setTrendingMode(true);
            setSelectedTag(null);
            setSelectedSubRegion(null);
            setSearchInput('');
            setDebouncedSearch('');
          }}
          color={trendingMode ? 'error' : 'default'}
          variant={trendingMode ? 'filled' : 'outlined'}
          sx={{ flexShrink: 0 }}
        />
        <Chip
          label={t('explore.all')}
          onClick={() => {
            setTrendingMode(false);
            setSelectedTag(null);
            setSelectedSubRegion(null);
          }}
          color={!trendingMode && selectedTag === null && selectedSubRegion === null ? 'primary' : 'default'}
          variant={!trendingMode && selectedTag === null && selectedSubRegion === null ? 'filled' : 'outlined'}
          sx={{ flexShrink: 0 }}
        />
        {allTags.map((tag: string) => (
          <Chip
            key={tag}
            label={`#${tag}`}
            onClick={() => {
              setTrendingMode(false);
              setSelectedTag(selectedTag === tag ? null : tag);
            }}
            color={!trendingMode && selectedTag === tag ? 'primary' : 'default'}
            variant={!trendingMode && selectedTag === tag ? 'filled' : 'outlined'}
            sx={{ flexShrink: 0 }}
          />
        ))}
      </Box>

      {/* 第二行：子區域篩選 (縣市 / 都道府縣) */}
      {availableSubRegions.length > 0 && (
        <Box
          ref={setScrollRef}
          className="tag-chips-scroll"
          sx={{
            display: 'flex',
            flexWrap: 'nowrap',
            gap: 0.75,
            mb: 3,
            pb: 1,
            overflowX: 'auto',
            maxWidth: '100%',
          }}
        >
          <Chip
            icon={<PlaceOutlinedIcon />}
            label={t('explore.all_subregions')}
            onClick={() => setSelectedSubRegion(null)}
            color={selectedSubRegion === null ? 'secondary' : 'default'}
            variant={selectedSubRegion === null ? 'filled' : 'outlined'}
            sx={{ flexShrink: 0 }}
          />
          {availableSubRegions.map((name) => (
            <Chip
              key={name}
              label={name}
              onClick={() => {
                setSelectedSubRegion(selectedSubRegion === name ? null : name);
                setTrendingMode(false);
              }}
              color={selectedSubRegion === name ? 'secondary' : 'default'}
              variant={selectedSubRegion === name ? 'filled' : 'outlined'}
              sx={{ flexShrink: 0 }}
            />
          ))}
        </Box>
      )}

      {/* 筆數提示 */}
      {!loading && (
        <Typography variant="caption" color="text.secondary" sx={{ mb: 2, display: 'block' }}>
          {trendingMode ? t('explore.showing_trending') : t('explore.showing')} {allPostcards.length} {trendingMode ? t('explore.trending_postcards') : t('explore.postcards')}
          {selectedSubRegion && ` · ${selectedSubRegion}`}
          {selectedTag && ` · #${selectedTag}`}
        </Typography>
      )}

      {/* Masonry Grid */}
      {loading ? (
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Skeleton
              key={i}
              variant="rounded"
              width={280}
              height={CARD_HEIGHTS[(i - 1) % CARD_HEIGHTS.length]}
              sx={{ borderRadius: '12px', flex: '1 1 280px' }}
            />
          ))}
        </Box>
      ) : (
      <Masonry
        breakpointCols={MASONRY_BREAKPOINTS}
        className="masonry-grid"
        columnClassName="masonry-grid-column"
      >
        {allPostcards.map((postcard, idx) => (
          <Card
            key={postcard.guid}
            className="animate-fade-in-up"
            sx={{
              borderRadius: '12px',
              overflow: 'hidden',
              cursor: 'pointer',
              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              animationDelay: `${Math.min(idx, 20) * 40}ms`,
              animationFillMode: 'backwards',
              '&:hover': {
                transform: 'translateY(-4px) scale(1.02)',
                boxShadow: '0 8px 24px rgba(74, 124, 89, 0.18)',
              },
            }}
          >
            <CardActionArea onClick={() => handleOpenDetail(postcard)}>
              <CardMedia
                component="img"
                image={postcard.image_url}
                alt={postcard.name}
                sx={{
                  height: CARD_HEIGHTS[idx % CARD_HEIGHTS.length],
                  objectFit: 'cover',
                }}
              />
              <CardContent sx={{ px: 2, py: 1.5 }}>
                <Typography
                  variant="body2"
                  fontWeight={600}
                  noWrap
                  sx={{ mb: 0.5 }}
                >
                  {postcard.name}
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Chip
                    label={postcardSubRegionMap.get(postcard.guid) || ''}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.6rem',
                      bgcolor: 'secondary.main',
                      color: 'secondary.contrastText',
                    }}
                  />
                  {postcard.tags.slice(0, 1).map((tag) => (
                    <Chip
                      key={tag}
                      label={tag}
                      size="small"
                      sx={{
                        height: 20,
                        fontSize: '0.6rem',
                        bgcolor: 'action.hover',
                      }}
                    />
                  ))}
                </Box>
              </CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Masonry>
      )}

      {!loading && allPostcards.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>
            {t('explore.no_results_title')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('explore.no_results_subtitle')}
          </Typography>
        </Box>
      )}

      {/* Detail Modal */}
      <PostcardDetailModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        postcard={selectedPostcard}
      />
    </Box>
  );
}
