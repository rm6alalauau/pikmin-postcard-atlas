'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import CloudDownloadOutlinedIcon from '@mui/icons-material/CloudDownloadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import RefreshIcon from '@mui/icons-material/Refresh';
import { ALL_REGIONS } from '@/lib/regions';
import {
  downloadCountry,
  downloadCountryPart,
  dataPartKey,
  fetchManifest,
  getDownloadedCountries,
  hasUpdate,
  removeCountry,
  removeCountryPart,
  type DownloadProgress,
  type PostcardDataManifest,
} from '@/lib/dataSyncManager';
import type { SyncMeta } from '@/lib/localDB';
import { useLocale } from '@/components/providers/LocaleProvider';
import type { TranslationKeys } from '@/lib/i18n';

interface DataDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}

export default function DataDownloadModal({ open, onClose }: DataDownloadModalProps) {
  const { t } = useLocale();
  const [manifest, setManifest] = useState<PostcardDataManifest | null>(null);
  const [downloaded, setDownloaded] = useState<SyncMeta[]>([]);
  const [busyCountry, setBusyCountry] = useState<string | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState('');

  const downloadedMap = useMemo(
    () => new Map(downloaded.map((meta) => [meta.key, meta])),
    [downloaded],
  );

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [nextManifest, nextDownloaded] = await Promise.all([
        fetchManifest(),
        getDownloadedCountries(),
      ]);
      setManifest(nextManifest);
      setDownloaded(nextDownloaded);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '無法載入本地資料設定');
    }
  }, []);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  const handleDownload = async (countryCode: string, partCode?: string) => {
    if (!manifest) return;
    const key = partCode ? dataPartKey(countryCode, partCode) : countryCode;
    setBusyCountry(key);
    setProgress(null);
    setError('');
    try {
      if (partCode) await downloadCountryPart(manifest, countryCode, partCode, setProgress);
      else await downloadCountry(manifest, countryCode, setProgress);
      setDownloaded(await getDownloadedCountries());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '下載失敗');
    } finally {
      setBusyCountry(null);
    }
  };

  const handleRemove = async (countryCode: string, partCode?: string) => {
    const key = partCode ? dataPartKey(countryCode, partCode) : countryCode;
    setBusyCountry(key);
    setError('');
    try {
      if (partCode) {
        const part = manifest?.countries[countryCode]?.parts?.[partCode];
        if (!part) throw new Error(`找不到 ${key} 的資料設定`);
        await removeCountryPart(countryCode, partCode, part.name);
      } else {
        await removeCountry(countryCode);
      }
      setDownloaded(await getDownloadedCountries());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '刪除失敗');
    } finally {
      setBusyCountry(null);
    }
  };

  return (
    <Dialog open={open} onClose={busyCountry ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('data.title')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Alert severity="info">{t('data.description')}</Alert>
          {error && <Alert severity="error">{error}</Alert>}
          {busyCountry && progress && (
            <Box>
              <Typography variant="body2" sx={{ mb: 0.75 }}>
                {busyCountry} · {progress.importedCount.toLocaleString()} · {t('data.attempt')} {progress.attempt}/3
              </Typography>
              <LinearProgress
                variant={progress.totalBytes > 0 ? 'determinate' : 'indeterminate'}
                value={progress.totalBytes > 0 ? Math.min(100, (progress.loadedBytes / progress.totalBytes) * 100) : undefined}
              />
            </Box>
          )}
          <List disablePadding>
            {ALL_REGIONS.filter((region) => manifest?.countries[region.code]).map((region) => {
              const entry = manifest!.countries[region.code];
              if (entry.parts) {
                return (
                  <React.Fragment key={region.code}>
                    <ListItem disableGutters sx={{ pt: 2, pb: 0.5 }}>
                      <ListItemText
                        primary={`${region.flag} ${t(region.nameKey as TranslationKeys)}`}
                        secondary={`${entry.count.toLocaleString()} · ${formatBytes(entry.sizeBytes)} · ${t('data.download_by_region')}`}
                      />
                    </ListItem>
                    {Object.entries(entry.parts).map(([partCode, part]) => {
                      const key = dataPartKey(region.code, partCode);
                      const meta = downloadedMap.get(key);
                      const updateAvailable = hasUpdate(meta, manifest!);
                      const available = part.status === 'available' && Boolean(part.url);
                      const statusLabel = part.status === 'in_progress'
                        ? t('data.in_progress')
                        : part.status === 'unavailable'
                          ? t('data.unavailable')
                          : null;
                      return (
                        <ListItem
                          key={key}
                          divider
                          disableGutters
                          sx={{ pl: 2 }}
                          secondaryAction={
                            available ? (
                              <Stack direction="row" spacing={0.5}>
                                <Button
                                  size="small"
                                  startIcon={meta ? <RefreshIcon /> : <CloudDownloadOutlinedIcon />}
                                  disabled={Boolean(busyCountry)}
                                  onClick={() => void handleDownload(region.code, partCode)}
                                >
                                  {meta ? (updateAvailable ? t('data.update') : t('data.redownload')) : t('data.download')}
                                </Button>
                                {meta && (
                                  <Button
                                    size="small"
                                    color="error"
                                    aria-label={`${t('data.delete')} ${key}`}
                                    disabled={Boolean(busyCountry)}
                                    onClick={() => void handleRemove(region.code, partCode)}
                                  >
                                    <DeleteOutlineIcon fontSize="small" />
                                  </Button>
                                )}
                              </Stack>
                            ) : (
                              <Chip size="small" label={statusLabel} disabled />
                            )
                          }
                        >
                          <ListItemText
                            primary={t((part.nameKey ?? `subregion.us.${partCode.toLowerCase()}`) as TranslationKeys)}
                            secondary={
                              meta
                                ? `${meta.count.toLocaleString()} · ${formatBytes(meta.sizeBytes)}${updateAvailable ? ` · ${t('data.update_available')}` : ''}`
                                : `${part.count.toLocaleString()} · ${formatBytes(part.sizeBytes)}`
                            }
                            sx={{ pr: 20 }}
                          />
                        </ListItem>
                      );
                    })}
                  </React.Fragment>
                );
              }
              const meta = downloadedMap.get(region.code);
              const updateAvailable = hasUpdate(meta, manifest!);
              return (
                <ListItem
                  key={region.code}
                  divider
                  disableGutters
                  secondaryAction={
                    <Stack direction="row" spacing={0.5}>
                      <Button
                        size="small"
                        startIcon={meta ? <RefreshIcon /> : <CloudDownloadOutlinedIcon />}
                        disabled={Boolean(busyCountry)}
                        onClick={() => void handleDownload(region.code)}
                      >
                        {meta ? (updateAvailable ? t('data.update') : t('data.redownload')) : t('data.download')}
                      </Button>
                      {meta && (
                        <Button
                          size="small"
                          color="error"
                          aria-label={`${t('data.delete')} ${region.code}`}
                          disabled={Boolean(busyCountry)}
                          onClick={() => void handleRemove(region.code)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </Button>
                      )}
                    </Stack>
                  }
                >
                  <ListItemText
                    primary={`${region.flag} ${t(region.nameKey as TranslationKeys)}`}
                    secondary={
                      meta
                        ? `${meta.count.toLocaleString()} · ${formatBytes(meta.sizeBytes)}${updateAvailable ? ` · ${t('data.update_available')}` : ''}`
                        : `${entry.count.toLocaleString()} · ${formatBytes(entry.sizeBytes)}`
                    }
                    sx={{ pr: 20 }}
                  />
                </ListItem>
              );
            })}
          </List>
          {manifest && Object.keys(manifest.countries).length === 0 && (
            <Typography color="text.secondary">{t('data.no_countries')}</Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => void refresh()} disabled={Boolean(busyCountry)}>{t('data.refresh')}</Button>
        <Button onClick={onClose} disabled={Boolean(busyCountry)}>{t('common.close')}</Button>
      </DialogActions>
    </Dialog>
  );
}
