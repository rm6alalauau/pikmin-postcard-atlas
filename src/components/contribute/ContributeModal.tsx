'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  Box,
  Typography,
  TextField,
  Button,
  IconButton,
  CircularProgress,
  Snackbar,
  Alert,
  Slide,
  Card,
  CardContent,
  CardMedia,
  Collapse,
  InputAdornment,
  Divider,
  Popover,
  Tooltip,
} from '@mui/material';
import { TransitionProps } from '@mui/material/transitions';
import CloseIcon from '@mui/icons-material/Close';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import AddLocationAltIcon from '@mui/icons-material/AddLocationAlt';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLocale } from '@/components/providers/LocaleProvider';

// Leaflet for map picking
import { MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const SlideTransition = React.forwardRef(function Transition(
  props: TransitionProps & { children: React.ReactElement },
  ref: React.Ref<unknown>,
) {
  return <Slide direction="up" ref={ref} {...props} />;
});

function MapCenterTracker({ onCenterChange }: { onCenterChange: (lat: number, lng: number) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const center = map.getCenter();
      onCenterChange(center.lat, center.lng);
    },
  });
  return null;
}

interface ContributeModalProps {
  open: boolean;
  onClose: () => void;
}

interface ContributionItem {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  description: string;
  lat: number | null;
  lng: number | null;
}

export default function ContributeModal({ open, onClose }: ContributeModalProps) {
  const { session } = useAuth();
  const { t } = useLocale();

  const [items, setItems] = useState<ContributionItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  
  // Map Picker State
  const [mapOpen, setMapOpen] = useState(false);
  const [mapTargetId, setMapTargetId] = useState<string | null>(null);
  const [tempLat, setTempLat] = useState<number>(25.0339); // Default Taipei 101
  const [tempLng, setTempLng] = useState<number>(121.5645);

  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, msg: '', severity: 'success' as 'success' | 'error' | 'warning' });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Coord Help Popover State
  const [coordHelpAnchorEl, setCoordHelpAnchorEl] = useState<HTMLElement | null>(null);
  const handleCoordHelpOpen = (event: React.MouseEvent<HTMLElement>) => {
    setCoordHelpAnchorEl(event.currentTarget);
  };
  const handleCoordHelpClose = () => {
    setCoordHelpAnchorEl(null);
  };

  useEffect(() => {
    if (mapOpen && !tempLat && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setTempLat(pos.coords.latitude);
          setTempLng(pos.coords.longitude);
        },
        () => {}
      );
    }
  }, [mapOpen, tempLat]);

  const handleClose = () => {
    onClose();
  };

  const resetForm = () => {
    items.forEach(item => URL.revokeObjectURL(item.previewUrl));
    setItems([]);
    setExpandedId(null);
  };

  useEffect(() => {
    if (!open) {
      resetForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      const remainingSlots = 10 - items.length;
      if (newFiles.length > remainingSlots) {
        setSnackbar({ open: true, msg: `最多只能再選 ${remainingSlots} 張圖片`, severity: 'warning' });
      }

      const allowedFiles = newFiles.slice(0, remainingSlots);
      const newItems: ContributionItem[] = allowedFiles.map(file => ({
        id: Math.random().toString(36).substring(7),
        file,
        previewUrl: URL.createObjectURL(file),
        name: '',
        description: '',
        lat: null,
        lng: null,
      }));

      setItems(prev => [...prev, ...newItems]);
      
      if (allowedFiles.length > 0 && !expandedId) {
        setExpandedId(newItems[0].id);
      }
    }
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeItem = (id: string) => {
    const item = items.find(i => i.id === id);
    if (item) URL.revokeObjectURL(item.previewUrl);
    setItems(prev => prev.filter(i => i.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const updateItem = (id: string, field: keyof ContributionItem, value: any) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const updateItemCoords = (id: string, lat: number | null, lng: number | null) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, lat, lng } : item));
  };

  const handleOpenMap = (item: ContributionItem) => {
    setMapTargetId(item.id);
    if (item.lat && item.lng) {
      setTempLat(item.lat);
      setTempLng(item.lng);
    } else {
      setTempLat(25.0339);
      setTempLng(121.5645);
    }
    setMapOpen(true);
  };

  const handleConfirmMap = () => {
    if (mapTargetId) {
      updateItemCoords(mapTargetId, tempLat, tempLng);
    }
    setMapOpen(false);
  };

  const handleSkipMap = () => {
    if (mapTargetId) {
      updateItemCoords(mapTargetId, null, null);
    }
    setMapOpen(false);
  };

  const handleSubmit = async () => {
    if (items.length === 0) {
      setSnackbar({ open: true, msg: '請至少上傳一張截圖', severity: 'error' });
      return;
    }

    const missingNames = items.findIndex(i => !i.name.trim());
    if (missingNames !== -1) {
      setExpandedId(items[missingNames].id);
      setSnackbar({ open: true, msg: '請為所有明信片填寫名稱', severity: 'error' });
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      const itemsData = items.map(i => ({
        name: i.name,
        description: i.description,
        latitude: i.lat,
        longitude: i.lng,
      }));
      
      formData.append('items', JSON.stringify(itemsData));
      items.forEach((i, idx) => {
        formData.append(`file_${idx}`, i.file);
      });

      const headers: HeadersInit = {};
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch('/api/contributions/submit', {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSnackbar({ open: true, msg: data.message || t('contribute.submit_success'), severity: 'success' });
        setTimeout(() => handleClose(), 2000);
      } else {
        setSnackbar({ open: true, msg: data.error || t('contribute.submit_error'), severity: 'error' });
      }
    } catch (err) {
      console.error(err);
      setSnackbar({ open: true, msg: '網路錯誤', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={(event, reason) => {
          if (reason !== 'backdropClick' && !loading) {
            handleClose();
          }
        }}
        fullWidth
        maxWidth="sm"
        TransitionComponent={SlideTransition}
        sx={{
          '& .MuiDialog-paper': {
            borderRadius: { xs: '24px 24px 0 0', sm: '24px' },
            m: { xs: 0, sm: 2 },
            position: { xs: 'absolute', sm: 'relative' },
            bottom: { xs: 0, sm: 'auto' },
            width: '100%',
            height: { xs: '90vh', sm: 'auto' },
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            bgcolor: 'background.default'
          },
        }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1, flexShrink: 0, bgcolor: 'background.paper' }}>
          <Typography component="div" variant="h6" fontWeight={800}>{t('contribute.title')}</Typography>
          <IconButton disabled={loading} onClick={handleClose} size="small" sx={{ bgcolor: 'action.hover' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', p: 0 }}>
          <Box sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="body2" color="text.secondary">
                {t('contribute.upload_hint')}
              </Typography>
              {items.length < 10 && (
                <Tooltip title={t('contribute.add_image')}>
                  <IconButton
                    component="label"
                    color="primary"
                    size="small"
                    sx={{ border: 1, borderColor: 'primary.main', borderRadius: 2 }}
                  >
                    <AddPhotoAlternateOutlinedIcon fontSize="small" />
                    <input type="file" accept="image/*" multiple hidden onChange={handleFileChange} ref={fileInputRef} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {items.map((item, index) => (
                <Card key={item.id} elevation={0} sx={{ border: 1, borderColor: 'divider', borderRadius: 3, overflow: 'visible' }}>
                  <Box sx={{ display: 'flex', p: 1.5, alignItems: 'center', gap: 2 }}>
                    <CardMedia
                      component="img"
                      image={item.previewUrl}
                      sx={{ width: 60, height: 60, borderRadius: 2, objectFit: 'cover' }}
                    />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="subtitle2" noWrap sx={{ color: item.name ? 'text.primary' : 'text.secondary' }}>
                        {item.name || t('contribute.image_unnamed', { index: index + 1 })}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">
                        {item.lat && item.lng ? `📍 ${t('contribute.coords_set')}` : `⚪ ${t('contribute.coords_none')}`}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      <IconButton
                        size="small"
                        onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                        color={expandedId === item.id ? 'primary' : 'default'}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" onClick={() => removeItem(item.id)} color="error">
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </Box>

                  <Collapse in={expandedId === item.id}>
                    <Divider />
                    <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, bgcolor: 'action.hover', p: 2 }}>
                      <TextField
                        label={t('contribute.name_label')}
                        size="small"
                        placeholder={t('contribute.name_placeholder')}
                        value={item.name}
                        onChange={(e) => updateItem(item.id, 'name', e.target.value)}
                        fullWidth
                        autoFocus
                        InputLabelProps={{ shrink: true }}
                      />
                      
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                        <TextField
                          label={t('contribute.lat_label')}
                          size="small"
                          type="number"
                          value={item.lat ?? ''}
                          onChange={(e) => updateItem(item.id, 'lat', e.target.value ? parseFloat(e.target.value) : null)}
                          fullWidth
                          InputLabelProps={{ shrink: true }}
                        />
                        <TextField
                          label={t('contribute.lng_label')}
                          size="small"
                          type="number"
                          value={item.lng ?? ''}
                          onChange={(e) => updateItem(item.id, 'lng', e.target.value ? parseFloat(e.target.value) : null)}
                          fullWidth
                          InputLabelProps={{ shrink: true }}
                        />
                        <Button
                          variant="outlined"
                          size="small"
                          onClick={() => handleOpenMap(item)}
                          sx={{ height: 40, minWidth: 'auto', px: 1.5 }}
                        >
                          <AddLocationAltIcon fontSize="small" />
                        </Button>
                        <IconButton
                          size="small"
                          onClick={handleCoordHelpOpen}
                          sx={{ height: 40, width: 40 }}
                        >
                          <HelpOutlineIcon fontSize="small" color="action" />
                        </IconButton>
                      </Box>

                      <TextField
                        label={t('contribute.desc_label')}
                        size="small"
                        placeholder={t('contribute.desc_placeholder')}
                        multiline
                        rows={2}
                        value={item.description}
                        onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                      />
                    </CardContent>
                  </Collapse>
                </Card>
              ))}

              {items.length === 0 && (
                <Box
                  sx={{
                    py: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    border: '2px dashed',
                    borderColor: 'divider',
                    borderRadius: 3,
                    bgcolor: 'background.paper'
                  }}
                >
                  <CloudUploadOutlinedIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1 }} />
                  <Typography color="text.secondary">{t('contribute.empty_title')}</Typography>
                  <Button
                    component="label"
                    variant="contained"
                    sx={{ mt: 2, borderRadius: 2 }}
                  >
                    {t('contribute.select_images')}
                    <input type="file" accept="image/*" multiple hidden onChange={handleFileChange} ref={fileInputRef} />
                  </Button>
                </Box>
              )}
            </Box>
          </Box>
        </DialogContent>

        {items.length > 0 && (
          <Box sx={{ p: 2, bgcolor: 'background.paper', borderTop: 1, borderColor: 'divider', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {snackbar.open && snackbar.severity === 'error' && (
              <Alert severity="error" sx={{ borderRadius: 2 }}>
                {snackbar.msg}
              </Alert>
            )}
            <Button variant="contained" onClick={handleSubmit} disabled={loading} fullWidth size="large" sx={{ borderRadius: 2 }}>
              {loading ? <CircularProgress size={24} color="inherit" /> : t('contribute.submit_all', { count: items.length })}
            </Button>
          </Box>
        )}
      </Dialog>

      {/* Map Picker Dialog */}
      <Dialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        fullWidth
        maxWidth="sm"
        sx={{ zIndex: 1400 }}
      >
        <DialogTitle sx={{ pb: 1 }}>{t('contribute.map_title')}</DialogTitle>
        <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column' }}>
          <Box sx={{ position: 'relative', width: '100%', height: 350, bgcolor: '#e0e0e0' }}>
            {mapOpen && (
              <MapContainer
                center={[tempLat, tempLng]}
                zoom={16}
                style={{ width: '100%', height: '100%' }}
                zoomControl={false}
              >
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <MapCenterTracker onCenterChange={(lat, lng) => { setTempLat(lat); setTempLng(lng); }} />
              </MapContainer>
            )}
            {/* 固定在中央的圖釘 */}
            <Box sx={{
              position: 'absolute', top: '50%', left: '50%',
              transform: 'translate(-50%, -100%)', zIndex: 1000,
              fontSize: '32px', filter: 'drop-shadow(0 4px 4px rgba(0,0,0,0.3))',
              pointerEvents: 'none'
            }}>
              📍
            </Box>
          </Box>
          <Box sx={{ p: 2, display: 'flex', gap: 2 }}>
            <Button variant="outlined" onClick={handleSkipMap} fullWidth>{t('contribute.map_clear')}</Button>
            <Button variant="contained" onClick={handleConfirmMap} fullWidth>{t('contribute.map_confirm')}</Button>
          </Box>
        </DialogContent>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ zIndex: 1500 }}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.msg}
        </Alert>
      </Snackbar>

      <Popover
        open={Boolean(coordHelpAnchorEl)}
        anchorEl={coordHelpAnchorEl}
        onClose={handleCoordHelpClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
        sx={{ zIndex: 1500 }}
      >
        <Box sx={{ p: 2, maxWidth: 320 }}>
          <Typography variant="subtitle2" fontWeight={700} gutterBottom>
            📍 {t('contribute.coord_help_title')}
          </Typography>
          <Typography variant="body2" component="ol" sx={{ m: 0, pl: 2, color: 'text.secondary', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <li>{t('contribute.coord_help_step1')}</li>
            <li>{t('contribute.coord_help_step2')}</li>
            <li>{t('contribute.coord_help_step3')}</li>
            <li>{t('contribute.coord_help_step4')}</li>
            <li>{t('contribute.coord_help_step5')}</li>
            <li>{t('contribute.coord_help_step6')}</li>
          </Typography>
          <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: 'primary.main', fontWeight: 600 }}>
            {t('contribute.coord_help_tip')}
          </Typography>
        </Box>
      </Popover>
    </>
  );
}
