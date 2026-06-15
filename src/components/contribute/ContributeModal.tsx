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
  Stepper,
  Step,
  StepLabel,
  CircularProgress,
  Snackbar,
  Alert,
  Slide,
} from '@mui/material';
import { TransitionProps } from '@mui/material/transitions';
import CloseIcon from '@mui/icons-material/Close';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLocale } from '@/components/providers/LocaleProvider';

// Leaflet for map picking
import { MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const SlideTransition = React.forwardRef(function Transition(
  props: TransitionProps & { children: React.ReactElement },
  ref: React.Ref<unknown>,
) {
  return <Slide direction="up" ref={ref} {...props} />;
});

// A component to catch map center on move end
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

export default function ContributeModal({ open, onClose }: ContributeModalProps) {
  const { session, signInWithGoogle } = useAuth();
  const { t } = useLocale();

  const [activeStep, setActiveStep] = useState(0);

  // Form State
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);

  // System State
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, msg: '', severity: 'success' as 'success' | 'error' });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Map state
  const [tempLat, setTempLat] = useState<number>(25.0339); // Default Taipei 101
  const [tempLng, setTempLng] = useState<number>(121.5645);

  useEffect(() => {
    // Try to get user's current location once opened
    if (open && activeStep === 0 && !lat) {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setTempLat(pos.coords.latitude);
            setTempLng(pos.coords.longitude);
          },
          () => {} // ignore error
        );
      }
    }
  }, [open, activeStep, lat]);

  const resetForm = () => {
    setActiveStep(0);
    setLat(null);
    setLng(null);
    setName('');
    setDescription('');
    setFiles([]);
    previewUrls.forEach(url => URL.revokeObjectURL(url));
    setPreviewUrls([]);
  };

  const handleClose = (event?: {}, reason?: 'backdropClick' | 'escapeKeyDown') => {
    if (reason === 'backdropClick') return;
    onClose();
    setTimeout(resetForm, 300);
  };

  const handleNext = () => {
    if (activeStep === 0) {
      setLat(tempLat);
      setLng(tempLng);
    }
    setActiveStep((prev) => prev + 1);
  };

  const handleSkipLocation = () => {
    setLat(null);
    setLng(null);
    setActiveStep((prev) => prev + 1);
  };

  const handleBack = () => {
    setActiveStep((prev) => prev - 1);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      const validFiles = newFiles.filter(f => f.size <= 5 * 1024 * 1024);
      
      if (validFiles.length < newFiles.length) {
        setSnackbar({ open: true, msg: '部分檔案超過 5MB 限制被忽略', severity: 'error' });
      }

      if (files.length + validFiles.length > 5) {
        setSnackbar({ open: true, msg: '最多只能上傳 5 張圖片', severity: 'error' });
        return;
      }

      const mergedFiles = [...files, ...validFiles];
      setFiles(mergedFiles);
      setPreviewUrls(mergedFiles.map(f => URL.createObjectURL(f)));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFile = (index: number) => {
    const newFiles = [...files];
    const newUrls = [...previewUrls];
    newFiles.splice(index, 1);
    URL.revokeObjectURL(newUrls[index]);
    newUrls.splice(index, 1);
    setFiles(newFiles);
    setPreviewUrls(newUrls);
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setSnackbar({ open: true, msg: '請填寫明信片名稱', severity: 'error' });
      return;
    }
    if (files.length === 0) {
      setSnackbar({ open: true, msg: '請至少上傳一張截圖', severity: 'error' });
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('description', description);
      if (lat !== null) formData.append('latitude', String(lat));
      if (lng !== null) formData.append('longitude', String(lng));
      
      files.forEach(f => formData.append('files', f));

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
        setSnackbar({ open: true, msg: data.message || '貢獻成功！', severity: 'success' });
        setTimeout(() => handleClose(), 2000);
      } else {
        setSnackbar({ open: true, msg: data.error || '發生錯誤', severity: 'error' });
      }
    } catch (err) {
      console.error(err);
      setSnackbar({ open: true, msg: '網路錯誤', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  /* 
  if (!session) {
    return (
      <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
        <DialogTitle>需要登入</DialogTitle>
        <DialogContent>
          <Typography mb={2}>貢獻明信片功能需要登入後才能使用，並累積您的積分！</Typography>
          <Button variant="contained" fullWidth onClick={signInWithGoogle}>使用 Google 登入</Button>
        </DialogContent>
      </Dialog>
    );
  }
  */

  const steps = ['選取地點', '明信片資訊', '上傳截圖'];

  return (
    <>
      <Dialog
        open={open}
        onClose={!loading ? handleClose : undefined}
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
            flexDirection: 'column'
          },
        }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1, flexShrink: 0 }}>
          <Typography component="div" variant="h6" fontWeight={800}>貢獻明信片</Typography>
          <IconButton disabled={loading} onClick={handleClose} size="small" sx={{ bgcolor: 'action.hover' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <Box sx={{ px: 3, pt: 1, pb: 2, flexShrink: 0 }}>
          <Stepper activeStep={activeStep} alternativeLabel>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>
        </Box>

        <DialogContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto', px: 3, pb: 3 }}>
          {activeStep === 0 && (
            <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', height: '100%', minHeight: 300 }}>
              <Typography variant="body2" color="text.secondary" mb={2}>
                拖曳地圖，將中央對準明信片的實際位置。（提供座標可獲得額外 2 分！）
              </Typography>
              <Box sx={{ position: 'relative', flexGrow: 1, borderRadius: 2, overflow: 'hidden', border: '2px solid', borderColor: 'primary.main' }}>
                {open && (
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
              <Box sx={{ display: 'flex', gap: 2, mt: 3 }}>
                <Button variant="outlined" onClick={handleSkipLocation} fullWidth>跳過座標</Button>
                <Button variant="contained" onClick={handleNext} fullWidth>使用此位置</Button>
              </Box>
            </Box>
          )}

          {activeStep === 1 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <TextField
                label="明信片名稱 *"
                placeholder="例如：鴨子與糕餅壁畫"
                value={name}
                onChange={(e) => setName(e.target.value)}
                fullWidth
                autoFocus
              />
              <TextField
                label="補充說明 (選填)"
                placeholder="例如：在XX公園的入口處"
                multiline
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                fullWidth
              />
              <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
                <Button variant="outlined" onClick={handleBack} fullWidth>上一步</Button>
                <Button variant="contained" onClick={handleNext} disabled={!name.trim()} fullWidth>下一步</Button>
              </Box>
            </Box>
          )}

          {activeStep === 2 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant="body2" color="text.secondary">
                請上傳明信片的截圖（最多 5 張）。審核通過後會加入地圖。
              </Typography>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {previewUrls.map((url, index) => (
                  <Box key={index} sx={{ position: 'relative', width: 80, height: 80, borderRadius: 1, overflow: 'hidden', border: '1px solid #ccc' }}>
                    <Box component="img" src={url} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <IconButton
                      size="small"
                      onClick={() => removeFile(index)}
                      sx={{ position: 'absolute', top: 2, right: 2, bgcolor: 'rgba(0,0,0,0.5)', color: 'white', p: 0.5, '&:hover': { bgcolor: 'red' } }}
                    >
                      <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Box>
                ))}
                
                {files.length < 5 && (
                  <Button
                    component="label"
                    sx={{ width: 80, height: 80, border: '1px dashed #999', borderRadius: 1, display: 'flex', flexDirection: 'column', color: 'text.secondary' }}
                  >
                    <CloudUploadOutlinedIcon />
                    <Typography variant="caption">上傳</Typography>
                    <input type="file" accept="image/*" multiple hidden onChange={handleFileChange} ref={fileInputRef} />
                  </Button>
                )}
              </Box>

              <Box sx={{ display: 'flex', gap: 2, mt: 4 }}>
                <Button variant="outlined" onClick={handleBack} disabled={loading} fullWidth>上一步</Button>
                <Button variant="contained" onClick={handleSubmit} disabled={loading || files.length === 0} fullWidth>
                  {loading ? <CircularProgress size={24} color="inherit" /> : '🚀 送出貢獻'}
                </Button>
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ zIndex: 1400 }}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.msg}
        </Alert>
      </Snackbar>
    </>
  );
}
