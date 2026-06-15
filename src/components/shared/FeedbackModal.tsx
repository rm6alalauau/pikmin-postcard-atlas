'use client';

import React, { useState, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  Box,
  Typography,
  TextField,
  Button,
  IconButton,
  MenuItem,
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
import type { TranslationKeys } from '@/lib/i18n';
import dynamic from 'next/dynamic';

const ContributeModal = dynamic(() => import('@/components/contribute/ContributeModal'), { ssr: false });

const SlideTransition = React.forwardRef(function Transition(
  props: TransitionProps & { children: React.ReactElement },
  ref: React.Ref<unknown>,
) {
  return <Slide direction="up" ref={ref} {...props} />;
});

// Feedback type keys for translation
const FEEDBACK_TYPE_KEYS: { value: string; labelKey: TranslationKeys }[] = [
  { value: 'missing_postcard', labelKey: 'feedback.type_missing' },
  { value: 'bug_report', labelKey: 'feedback.type_bug' },
  { value: 'feature_request', labelKey: 'feedback.type_feature' },
  { value: 'other', labelKey: 'feedback.type_other' },
];

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

export default function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const { session } = useAuth();
  const { t } = useLocale();
  const [type, setType] = useState(FEEDBACK_TYPE_KEYS[0].value);
  const [content, setContent] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, msg: '', severity: 'success' as 'success' | 'error' });
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isContributeOpen, setIsContributeOpen] = useState(false);

  const resetForm = () => {
    setType(FEEDBACK_TYPE_KEYS[0].value);
    setContent('');
    setContactEmail('');
    setFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  const handleClose = (event?: {}, reason?: 'backdropClick' | 'escapeKeyDown') => {
    if (reason === 'backdropClick') return; // 防止誤觸背景關閉
    onClose();
    // 給動畫一點時間再清空，避免畫面閃爍
    setTimeout(resetForm, 300);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedInfo = e.target.files[0];
      // 限制 5MB
      if (selectedInfo.size > 5 * 1024 * 1024) {
        setSnackbar({ open: true, msg: t('feedback.file_too_large'), severity: 'error' });
        return;
      }
      setFile(selectedInfo);
      setPreviewUrl(URL.createObjectURL(selectedInfo));
    }
  };

  const removeFile = () => {
    setFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async () => {
    if (!content.trim()) {
      setSnackbar({ open: true, msg: '請填寫內容描述', severity: 'error' });
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('type', type);
      formData.append('content', content);
      if (contactEmail) formData.append('contactEmail', contactEmail);
      if (file) formData.append('file', file);

      const headers: HeadersInit = {};
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSnackbar({ open: true, msg: t('feedback.success'), severity: 'success' });
        setTimeout(() => {
          handleClose();
        }, 1500);
      } else {
        setSnackbar({ open: true, msg: data.error || t('feedback.error'), severity: 'error' });
      }
    } catch (err) {
      console.error(err);
      setSnackbar({ open: true, msg: t('feedback.network_error'), severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Dialog
        open={open && !isContributeOpen}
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
          },
        }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1 }}>
          <Typography component="div" variant="h6" fontWeight={800}>{t('feedback.title')}</Typography>
          <IconButton disabled={loading} onClick={handleClose} size="small" sx={{ bgcolor: 'action.hover' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ pb: 3, pt: 1 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {t('feedback.subtitle')}
          </Typography>

          {/* 表單區塊 */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            <TextField
              select
              label={t('feedback.type_label')}
              value={type}
              onChange={(e) => setType(e.target.value)}
              fullWidth
              size="small"
              disabled={loading}
            >
              {FEEDBACK_TYPE_KEYS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </MenuItem>
              ))}
            </TextField>

            {type === 'missing_postcard' ? (
              <Box sx={{ textAlign: 'center', py: 4, bgcolor: 'action.hover', borderRadius: 3, mt: 1 }}>
                <Typography variant="h6" color="text.primary" fontWeight={700} gutterBottom>
                  {t('feedback.redirect_contribute_title')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3, px: 2, lineHeight: 1.6 }} dangerouslySetInnerHTML={{ __html: t('feedback.redirect_contribute_desc') }} />
                <Button 
                  variant="contained" 
                  size="large" 
                  onClick={() => setIsContributeOpen(true)} 
                  sx={{ borderRadius: 3, px: 4, fontWeight: 700 }}
                  startIcon={<CloudUploadOutlinedIcon />}
                >
                  {t('feedback.redirect_contribute_btn')}
                </Button>
              </Box>
            ) : (
              <>
                <TextField
                  label={t('feedback.content_label')}
              placeholder={t('feedback.content_placeholder')}
              multiline
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              fullWidth
              required
              disabled={loading}
              helperText={t('feedback.helper_text')}
            />

            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                {t('feedback.upload_label')}
              </Typography>
              {!previewUrl ? (
                <Button
                  component="label"
                  variant="outlined"
                  startIcon={<CloudUploadOutlinedIcon />}
                  fullWidth
                  disabled={loading}
                  sx={{
                    height: 80,
                    borderStyle: 'dashed',
                    borderWidth: 2,
                    color: 'text.secondary',
                    borderColor: 'divider',
                    '&:hover': {
                      borderStyle: 'dashed',
                      borderWidth: 2,
                      borderColor: 'primary.main',
                      bgcolor: 'action.hover'
                    }
                  }}
                >
                  <Typography variant="body2">
                    {t('feedback.upload_hint')}
                  </Typography>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleFileChange}
                    ref={fileInputRef}
                  />
                </Button>
              ) : (
                <Box
                  sx={{
                    position: 'relative',
                    width: '100%',
                    height: 160,
                    borderRadius: 2,
                    overflow: 'hidden',
                    border: '1px solid',
                    borderColor: 'divider'
                  }}
                >
                  <Box
                    component="img"
                    src={previewUrl}
                    alt="預覽圖"
                    sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <IconButton
                    onClick={removeFile}
                    disabled={loading}
                    sx={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      bgcolor: 'rgba(0,0,0,0.6)',
                      color: '#fff',
                      backdropFilter: 'blur(4px)',
                      '&:hover': { bgcolor: 'rgba(255,0,0,0.8)' }
                    }}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Box>
              )}
            </Box>

                <TextField
                  label={t('feedback.email_label')}
                  placeholder={t('feedback.email_placeholder')}
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  fullWidth
                  size="small"
                  disabled={loading}
                />

                <Button
                  variant="contained"
                  size="large"
                  fullWidth
                  onClick={handleSubmit}
                  disabled={loading || !content.trim()}
                  sx={{ mt: 1, borderRadius: 3, fontWeight: 700, py: 1.5 }}
                >
                  {loading ? <CircularProgress size={24} color="inherit" /> : t('feedback.submit')}
                </Button>
              </>
            )}
          </Box>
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

      {isContributeOpen && (
        <ContributeModal
          open={isContributeOpen}
          onClose={() => {
            setIsContributeOpen(false);
            handleClose();
          }}
        />
      )}
    </>
  );
}
