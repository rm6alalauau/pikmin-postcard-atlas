'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import CloudDownloadOutlinedIcon from '@mui/icons-material/CloudDownloadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
  downloadCountry,
  downloadCountryPart,
  dataPartKey,
  fetchManifest,
  getDownloadedCountries,
  hasUpdate,
  LOCAL_DATA_CHANGED_EVENT,
  removeCountry,
  removeCountryPart,
  type DownloadProgress,
  type PostcardDataManifest,
} from '@/lib/dataSyncManager';
import type { SyncMeta } from '@/lib/localDB';
import { ALL_REGIONS } from '@/lib/regions';
import { useLocale } from '@/components/providers/LocaleProvider';
import type { TranslationKeys } from '@/lib/i18n';

interface CountryDataControlsProps {
  countryCode: string;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}

export default function CountryDataControls({ countryCode }: CountryDataControlsProps) {
  const { t } = useLocale();
  const [manifest, setManifest] = useState<PostcardDataManifest | null>(null);
  const [downloaded, setDownloaded] = useState<SyncMeta[]>([]);
  const [selectedPartCode, setSelectedPartCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState('');

  const region = useMemo(
    () => ALL_REGIONS.find((candidate) => candidate.code === countryCode),
    [countryCode],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [nextManifest, downloaded] = await Promise.all([
        fetchManifest(),
        getDownloadedCountries(),
      ]);
      setManifest(nextManifest);
      setDownloaded(downloaded);
      const parts = nextManifest.countries[countryCode]?.parts;
      if (parts) {
        setSelectedPartCode((current) => (
          current && parts[current]
            ? current
            : Object.entries(parts).find(([, part]) => part.status === 'available')?.[0] ?? Object.keys(parts)[0] ?? ''
        ));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  }, [countryCode, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const handleDataChange = (event: Event) => {
      const changedCountry = (event as CustomEvent<{ countryCode?: string }>).detail?.countryCode;
      if (!changedCountry || changedCountry === countryCode) void refresh();
    };
    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleDataChange);
    return () => window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleDataChange);
  }, [countryCode, refresh]);

  const entry = manifest?.countries[countryCode];
  const selectedPart = selectedPartCode ? entry?.parts?.[selectedPartCode] : undefined;
  const selectedKey = selectedPart ? dataPartKey(countryCode, selectedPartCode) : countryCode;
  const meta = downloaded.find((candidate) => candidate.key === selectedKey);
  const updateAvailable = manifest ? hasUpdate(meta, manifest) : false;

  const handleDownload = async () => {
    if (!manifest || !entry) return;
    setBusy(true);
    setProgress(null);
    setError('');
    try {
      if (selectedPart) {
        await downloadCountryPart(manifest, countryCode, selectedPartCode, setProgress);
      } else {
        await downloadCountry(manifest, countryCode, setProgress);
      }
      setDownloaded(await getDownloadedCountries());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      if (selectedPart) {
        await removeCountryPart(countryCode, selectedPartCode, selectedPart.name);
      } else {
        await removeCountry(countryCode);
      }
      setDownloaded(await getDownloadedCountries());
      setProgress(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ mt: 2, p: 1.5, borderRadius: 3, bgcolor: 'action.hover' }}>
      {entry?.parts && (
        <FormControl fullWidth size="small" sx={{ mb: 1.5 }}>
          <InputLabel id="offline-data-part-label">{t('data.select_region')}</InputLabel>
          <Select
            labelId="offline-data-part-label"
            value={selectedPartCode}
            label={t('data.select_region')}
            disabled={loading || busy}
            onChange={(event) => setSelectedPartCode(event.target.value)}
          >
            {Object.entries(entry.parts).map(([partCode, part]) => (
              <MenuItem
                key={partCode}
                value={partCode}
                disabled={part.status !== 'available'}
              >
                {t((part.nameKey ?? `subregion.us.${partCode.toLowerCase()}`) as TranslationKeys)}
                {part.status === 'in_progress' ? ` · ${t('data.in_progress')}` : ''}
                {part.status === 'unavailable' ? ` · ${t('data.unavailable')}` : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}
      <Box
        sx={{
          display: 'flex',
          alignItems: { xs: 'stretch', sm: 'center' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 1.25,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" fontWeight={700}>
            {region ? `${region.flag} ${t(region.nameKey as TranslationKeys)}` : countryCode}
            {selectedPart ? ` · ${t((selectedPart.nameKey ?? `subregion.us.${selectedPartCode.toLowerCase()}`) as TranslationKeys)}` : ''}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {meta ? t('data.downloaded') : t('data.available')}
            {' · '}
            {(meta?.count ?? selectedPart?.count ?? entry?.count ?? 0).toLocaleString()}
            {' · '}
            {formatBytes(meta?.sizeBytes ?? selectedPart?.sizeBytes ?? entry?.sizeBytes ?? 0)}
            {updateAvailable ? ` · ${t('data.update_available')}` : ''}
          </Typography>
        </Box>
        <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0 }}>
          <Button
            size="small"
            variant="contained"
            disableElevation
            startIcon={meta ? <RefreshIcon /> : <CloudDownloadOutlinedIcon />}
            disabled={loading || busy || !entry || Boolean(entry.parts && (!selectedPart || selectedPart.status !== 'available' || !selectedPart.url))}
            onClick={() => void handleDownload()}
            sx={{ borderRadius: 3, flex: { xs: 1, sm: 'initial' } }}
          >
            {meta ? (updateAvailable ? t('data.update') : t('data.redownload')) : t('data.download')}
          </Button>
          {meta && (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<DeleteOutlineIcon />}
              disabled={busy}
              onClick={() => void handleDelete()}
              sx={{ borderRadius: 3, flex: { xs: 1, sm: 'initial' } }}
            >
              {t('data.delete')}
            </Button>
          )}
        </Stack>
      </Box>

      {busy && progress && (
        <Box sx={{ mt: 1.25 }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
            {progress.importedCount.toLocaleString()} · {t('data.attempt')} {progress.attempt}/3
          </Typography>
          <LinearProgress
            variant={progress.totalBytes > 0 ? 'determinate' : 'indeterminate'}
            value={progress.totalBytes > 0 ? Math.min(100, (progress.loadedBytes / progress.totalBytes) * 100) : undefined}
          />
        </Box>
      )}
      {error && <Alert severity="error" sx={{ mt: 1.25 }}>{error}</Alert>}
    </Box>
  );
}
