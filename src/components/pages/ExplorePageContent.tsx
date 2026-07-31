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
  Button,
  Stack,
} from '@mui/material';
import Masonry from 'react-masonry-css';
import WhatshotIcon from '@mui/icons-material/Whatshot';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PhotoLibraryOutlinedIcon from '@mui/icons-material/PhotoLibraryOutlined';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import PublicIcon from '@mui/icons-material/Public';
import StorageOutlinedIcon from '@mui/icons-material/StorageOutlined';
import { fetchTrendingPostcards } from '@/lib/supabase/api';
import { fetchRandomPostcards, fetchAllTags, fetchPostcardByGuid, searchPostcards } from '@/lib/localPostcardAPI';
import {
  fetchManifest,
  getDownloadedCountries,
  getManifestUrl,
  LOCAL_DATA_CHANGED_EVENT,
  type PostcardDataManifest,
} from '@/lib/dataSyncManager';
import { cardUrl } from '@/lib/imageUtils';
import { getSubRegionFromCoords, getSubRegionBoundingBox, getSubRegionNames, getSubRegionNameKey, REGION_GROUPS } from '@/lib/regions';
import { useRegion } from '@/components/providers/RegionProvider';
import { useLocale } from '@/components/providers/LocaleProvider';
import PostcardDetailModal from '@/components/shared/PostcardDetailModal';
import type { Postcard } from '@/types';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import DataDownloadModal from '@/components/shared/DataDownloadModal';
import type { TranslationKeys } from '@/lib/i18n';
import { decodePostcardSnapshot } from '@/lib/sharedPostcard';
import { fetchPostcardFromLookup } from '@/lib/postcardLookup';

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

const CARD_HEIGHTS = [220, 250, 200, 240, 210, 230, 260, 205, 235, 245, 215, 225];

export default function ExplorePage() {
  return (
    <React.Suspense fallback={<Box sx={{ p: 4, textAlign: 'center' }}><Skeleton variant="rectangular" height={300} /></Box>}>
      <ExplorePageContent />
    </React.Suspense>
  );
}

function ExplorePageContent() {
  const { t } = useLocale();
  const { region, setRegion, allRegions } = useRegion();
  const { user } = useAuth();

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
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [localDataRevision, setLocalDataRevision] = useState(0);
  const [downloadedCountryCodes, setDownloadedCountryCodes] = useState<Set<string> | null>(null);
  const [dataManifest, setDataManifest] = useState<PostcardDataManifest | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [exactMatch, setExactMatch] = useState(false);

  const searchParams = useSearchParams();

  // 切換區域時清空子區域篩選
  useEffect(() => {
    setSelectedSubRegion(null);
  }, [region]);

  // 動態取得可用子區域名稱
  const availableSubRegions = useMemo(() => getSubRegionNames(region), [region]);
  const subRegionParts = dataManifest?.countries[region]?.parts;

  // 翻譯子區域名稱（如果有對應的 i18n key 就翻譯，否則用原文）
  const translateSR = (name: string, countryCode = region) => {
    const key = getSubRegionNameKey(countryCode, name);
    if (!key) return name;
    const translated = t(key as TranslationKeys);
    return translated === key ? name : translated; // 如果翻譯結果等於 key 本身，表示沒有翻譯，用原文
  };

  // 1. Initial Data Fetch (Tags)
  useEffect(() => {
    async function loadInitialData() {
      try {
        const tags = await fetchAllTags(region);
        setAllTags(tags);
      } catch (err) {
        console.error('Failed to load tags:', err);
      }
    }
    loadInitialData();
  }, [region, localDataRevision]);

  useEffect(() => {
    const handleDataChange = () => setLocalDataRevision((revision) => revision + 1);
    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleDataChange);
    return () => window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleDataChange);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getDownloadedCountries(), fetchManifest()])
      .then(([countries, manifest]) => {
        if (active) {
          setDownloadedCountryCodes(new Set(countries.map((country) => country.key.split(':', 1)[0])));
          setDataManifest(manifest);
        }
      })
      .catch((error) => {
        console.error('Failed to read downloaded countries:', error);
        if (active) setDownloadedCountryCodes(new Set());
      });
    return () => {
      active = false;
    };
  }, [localDataRevision]);

  // Check URL parameters
  useEffect(() => {
    let active = true;
    const pGuid = searchParams.get('p');
    if (pGuid) {
      const snapshot = searchParams.get('s');
      void (async () => {
        let resolvedCard: Postcard | null = null;
        try {
          resolvedCard = await fetchPostcardByGuid(pGuid);
        } catch (error) {
          console.error('Failed to read the shared postcard from local data:', error);
        }
        resolvedCard ??= decodePostcardSnapshot(snapshot, pGuid);
        if (!resolvedCard) {
          try {
            resolvedCard = await fetchPostcardFromLookup(pGuid, getManifestUrl());
          } catch (error) {
            console.error('Failed to read the shared postcard lookup index:', error);
          }
        }
        if (!active || !resolvedCard) return;
        setSelectedPostcard(resolvedCard);
        setModalOpen(true);
      })();
    }
    const tagParam = searchParams.get('tag');
    if (tagParam) {
      setSelectedTag(tagParam);
      setTrendingMode(false);
    }
    setParamsReady(true);
    return () => {
      active = false;
    };
  }, [searchParams]);

  const [submittedSearch, setSubmittedSearch] = useState('');
  const [searchError, setSearchError] = useState('');

  // 2. Refresh Postcards
  useEffect(() => {
    if (!paramsReady) return;
    
    let active = true; // Use active flag to prevent race conditions

    async function loadData() {
      setLoading(true);
      try {
        const countryCode: string = region;
        // 當有選子區域時，使用 DB 端的 sub_region 欄位精確查詢（不再依賴前端 bbox 過濾）
        const subRegion = selectedSubRegion || undefined;

        let postcards: Postcard[] = [];
        const DISPLAY_LIMIT = selectedSubRegion ? 100 : 50;
        if (submittedSearch) {
          // 搜尋模式仍使用 bbox（搜尋是全文匹配，不需要 sub_region 過濾）
          let minLat: number | undefined, maxLat: number | undefined, minLng: number | undefined, maxLng: number | undefined;
          if (selectedSubRegion) {
            const bbox = getSubRegionBoundingBox(region, selectedSubRegion);
            if (bbox) {
              const queryBox = bbox.fetchBox || bbox;
              minLat = queryBox.minLat; maxLat = queryBox.maxLat;
              minLng = queryBox.minLng; maxLng = queryBox.maxLng;
            }
          }
          postcards = await searchPostcards({
            keyword: submittedSearch,
            limit: user ? 5000 : 200,
            exactMatch,
            minLat, maxLat, minLng, maxLng, countryCode
          });
        } else if (trendingMode) {
          // 熱門模式：全球統一排行榜，不受地區篩選影響
          postcards = await fetchTrendingPostcards({ limit: DISPLAY_LIMIT });
        } else {
          postcards = await fetchRandomPostcards({
            limit: DISPLAY_LIMIT,
            tag: selectedTag,
            countryCode,
            subRegion,
          });
        }

        if (active) setAllPostcards(postcards);
      } catch (err) {
        console.error('Failed to load explore data:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadData();
    
    return () => {
      active = false;
    };
  }, [selectedTag, selectedSubRegion, shuffleSeed, trendingMode, paramsReady, submittedSearch, exactMatch, region, localDataRevision, user]);

  const postcardSubRegionMap = useMemo(() => {
    const map = new Map<string, string>();
    allPostcards.forEach((p) => {
      // 優先使用 DB 回傳的 sub_region（最精確），若無則用前端計算 fallback
      map.set(p.guid, p.sub_region || getSubRegionFromCoords(region, p.lat, p.lng));
    });
    return map;
  }, [allPostcards, region]);

  const handleSearchChange = (val: string) => {
    setSearchInput(val);
    setSearchError(''); // Clear error on typing
  };

  const handleSearchSubmit = () => {
    const trimmed = searchInput.trim();
    if (trimmed.length === 1 && !exactMatch) {
      setSearchError('請至少輸入2個字，或啟用「完全符合」來搜尋單字 (Enter 2+ chars, or enable "Exact match" for single char)');
      return;
    }
    
    // 進入搜尋模式，重置其他過濾器
    if (trimmed) {
      setSelectedTag(null);
      setSelectedSubRegion(null);
      setTrendingMode(false);
    }
    setSearchError('');
    setSubmittedSearch(trimmed);
  };
  
  const handleClearSearch = () => {
    setSearchInput('');
    setSearchError('');
    setSubmittedSearch('');
  };

  const [shuffleCooldown, setShuffleCooldown] = useState(false);

  const handleShuffle = () => {
    if (shuffleCooldown) return;
    setShuffleSeed((s) => s + 1);
    setShuffleCooldown(true);
    setTimeout(() => setShuffleCooldown(false), 2000);
  };

  const handleOpenDetail = (postcard: Postcard) => {
    setSelectedPostcard(postcard);
    setModalOpen(true);
  };

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1200, mx: 'auto', overflow: 'hidden' }}>
      {/* Header */}
      <Box
        sx={{
          mb: 2,
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'stretch', sm: 'center' },
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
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
        <Stack
          direction={{ xs: 'row', sm: 'column' }}
          spacing={0.75}
          sx={{
            flexShrink: 0,
            width: { xs: 'auto', sm: 124 },
            alignSelf: { xs: 'flex-start', sm: 'center' },
          }}
        >
          <Chip
            icon={<ShuffleIcon />}
            label={t('explore.shuffle')}
            onClick={handleShuffle}
            disabled={loading || shuffleCooldown}
            variant="outlined"
            sx={{ width: { xs: 'auto', sm: '100%' } }}
          />
          <Chip
            icon={<StorageOutlinedIcon />}
            label={t('data.manage')}
            onClick={() => setDataModalOpen(true)}
            color="primary"
            variant="outlined"
            sx={{ width: { xs: 'auto', sm: '100%' } }}
          />
        </Stack>
      </Box>

      {/* 區域選擇器 (Region Picker) */}
      <Box
        className="tag-chips-scroll"
        sx={{
          display: 'flex',
          flexWrap: 'nowrap',
          gap: 0.75,
          mb: 1.5,
          pb: 0.5,
          overflowX: 'auto',
          maxWidth: '100%',
          alignItems: 'center',
        }}
      >
        <PublicIcon sx={{ fontSize: 20, color: 'text.secondary', mr: 0.5, flexShrink: 0 }} />
        {REGION_GROUPS.map((group, gi) => {
          const groupRegions = group.codes
            .map(code => allRegions.find(r => r.code === code))
            .filter(r => r && r.subRegions.length > 0 && !r.disabled);
          
          if (groupRegions.length === 0) return null;

          return (
            <React.Fragment key={gi}>
              {gi > 0 && (
                <Divider orientation="vertical" flexItem sx={{ mx: 0.5, height: 20, alignSelf: 'center' }} />
              )}
              {groupRegions.map((r) => (
                <Chip
                  key={r!.code}
                  label={t(r!.nameKey as TranslationKeys)}
                  onClick={() => setRegion(r!.code)}
                  color={region === r!.code ? 'primary' : 'default'}
                  variant={region === r!.code ? 'filled' : 'outlined'}
                  size="small"
                  sx={{ fontWeight: region === r!.code ? 700 : 400, flexShrink: 0 }}
                />
              ))}
            </React.Fragment>
          );
        })}
        {/* 預留的區域顯示為 disabled */}
        {allRegions.filter(r => r.subRegions.length === 0 || r.disabled).length > 0 && (
          <>
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5, height: 20, alignSelf: 'center' }} />
            {allRegions.filter(r => r.subRegions.length === 0 || r.disabled).map((r) => (
              <Chip
                key={r.code}
                label={t(r.nameKey as TranslationKeys)}
                size="small"
                variant="outlined"
                disabled
                sx={{ opacity: 0.5, flexShrink: 0 }}
              />
            ))}
          </>
        )}
      </Box>

      {/* 搜尋列 */}
      <Box sx={{ mb: 2 }}>
        <TextField
          fullWidth
          placeholder={t('explore.search_placeholder')}
          value={searchInput}
          onChange={(e) => handleSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSearchSubmit();
            }
          }}
          disabled={loading}
          variant="outlined"
          size="small"
          error={!!searchError}
          helperText={searchError}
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
            endAdornment: (
              <InputAdornment position="end">
                {searchInput ? (
                  <IconButton size="small" onClick={handleClearSearch} edge="end" disabled={loading} sx={{ mr: 0.5 }}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                ) : null}
                <IconButton 
                  size="small" 
                  onClick={handleSearchSubmit} 
                  edge="end" 
                  disabled={loading || !searchInput.trim()}
                  color="primary"
                >
                  <SearchIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
      </Box>

      {/* 搜尋模式選項：完全符合 */}
      {searchInput.trim() && (
        <Box sx={{ mb: 1.5, display: 'flex', gap: 1, alignItems: 'center' }}>
          <Chip
            label={t('explore.exact_match')}
            onClick={() => {
              setExactMatch(!exactMatch);
              if (submittedSearch) {
                setSubmittedSearch(searchInput.trim());
              }
            }}
            color={exactMatch ? 'primary' : 'default'}
            variant={exactMatch ? 'filled' : 'outlined'}
            size="small"
            sx={{ fontWeight: exactMatch ? 700 : 400 }}
          />
        </Box>
      )}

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
            setSubmittedSearch('');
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
          {availableSubRegions.map((name) => {
            const part = subRegionParts
              ? Object.values(subRegionParts).find((candidate) => candidate.name === name)
              : undefined;
            const disabled = Boolean(part && part.status !== 'available');
            const statusLabel = part?.status === 'in_progress'
              ? t('data.in_progress')
              : part?.status === 'unavailable'
                ? t('data.unavailable')
                : '';
            return (
              <Chip
                key={name}
                label={translateSR(name)}
                title={statusLabel}
                disabled={disabled}
                onClick={() => {
                  setSelectedSubRegion(selectedSubRegion === name ? null : name);
                  setTrendingMode(false);
                }}
                color={selectedSubRegion === name ? 'secondary' : 'default'}
                variant={selectedSubRegion === name ? 'filled' : 'outlined'}
                sx={{ flexShrink: 0 }}
              />
            );
          })}
        </Box>
      )}

      {/* 筆數提示 */}
      {!loading && (
        <Typography variant="caption" color="text.secondary" sx={{ mb: 2, display: 'block' }}>
          {submittedSearch
            ? `🔍 "${submittedSearch}" — ${allPostcards.length}${allPostcards.length >= 200 ? '+' : ''} ${t('explore.postcards')}`
            : trendingMode ? t('explore.showing_trending') : t('explore.showing')
          }
          {!submittedSearch && ` ${allPostcards.length} ${trendingMode ? t('explore.trending_postcards') : t('explore.postcards')}`}
          {selectedSubRegion && ` · ${translateSR(selectedSubRegion)}`}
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
                image={cardUrl(postcard.image_url)}
                alt={postcard.name}
                loading="lazy"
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
                    label={translateSR(postcardSubRegionMap.get(postcard.guid) || '')}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.6rem',
                      bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(168, 213, 176, 0.15)' : 'rgba(74, 124, 89, 0.1)',
                      color: 'primary.main',
                      fontWeight: 600,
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
            {downloadedCountryCodes && !downloadedCountryCodes.has(region) && !trendingMode
              ? t('explore.no_local_data_title')
              : t('explore.no_results_title')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {downloadedCountryCodes && !downloadedCountryCodes.has(region) && !trendingMode
              ? t('explore.no_local_data_subtitle')
              : t('explore.no_results_subtitle')}
          </Typography>
          <Button
            variant="outlined"
            size="small"
            startIcon={<StorageOutlinedIcon />}
            onClick={() => setDataModalOpen(true)}
            sx={{ borderRadius: 4 }}
          >
            {t('data.manage')}
          </Button>
        </Box>
      )}

      {/* Detail Modal */}
      <PostcardDetailModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        postcard={selectedPostcard}
        subRegionLabel={selectedPostcard ? translateSR(
          postcardSubRegionMap.get(selectedPostcard.guid) || selectedPostcard.sub_region || '',
          selectedPostcard.country_code || region,
        ) : undefined}
      />
      <DataDownloadModal open={dataModalOpen} onClose={() => setDataModalOpen(false)} />
    </Box>
  );
}
