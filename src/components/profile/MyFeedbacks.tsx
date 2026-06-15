import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Divider,
  List,
  ListItem,
  ListItemText,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  IconButton,
  Tooltip,
  DialogTitle,
  DialogActions,
  Button,
  Snackbar,
  Alert
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CloseIcon from '@mui/icons-material/Close';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import ReplyIcon from '@mui/icons-material/Reply';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { fetchUserFeedbacks, deleteUserFeedback, Feedback } from '@/lib/supabase/api';
import { formatDistanceToNow } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { ja as jaLocale } from 'date-fns/locale';
import { enUS } from 'date-fns/locale';
import { useLocale } from '@/components/providers/LocaleProvider';

export default function MyFeedbacks() {
  const { t, locale } = useLocale();
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const dateFnsLocale = locale === 'ja' ? jaLocale : locale === 'en' ? enUS : zhTW;

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const data = await fetchUserFeedbacks();
      setFeedbacks(data);
      setLoading(false);
    }
    loadData();
  }, []);

  const [deleteDialog, setDeleteDialog] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState({ open: false, msg: '', severity: 'success' as 'success' | 'error' });

  const handleDelete = async () => {
    if (!deleteDialog) return;
    setLoading(true);
    const { success, error } = await deleteUserFeedback(deleteDialog);
    if (success) {
      setFeedbacks(prev => prev.filter(f => f.id !== deleteDialog));
      setSnackbar({ open: true, msg: t('my_feedbacks.delete_success'), severity: 'success' });
    } else {
      setSnackbar({ open: true, msg: error || t('my_feedbacks.delete_error'), severity: 'error' });
    }
    setLoading(false);
    setDeleteDialog(null);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case '處理中': return 'warning';
      case '已回覆': return 'info';
      case '已完成': return 'success';
      case '關閉': return 'default';
      default: return 'default';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case '錯誤回報': return 'error';
      case '缺漏明信片': return 'warning';
      case '功能建議': return 'primary';
      default: return 'default';
    }
  };

  return (
    <>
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
        <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <ReportProblemOutlinedIcon fontSize="small" color="action" />
            <Typography variant="subtitle1" fontWeight={700}>
              {t('my_feedbacks.title')}
            </Typography>
          </Box>
          <Chip
            label={t('my_feedbacks.count', { count: feedbacks.length })}
            size="small"
            color="primary"
            variant="outlined"
          />
        </Box>

        <Divider />

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
            <CircularProgress />
          </Box>
        ) : feedbacks.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {t('my_feedbacks.empty')}
            </Typography>
          </Box>
        ) : (
          <List sx={{ p: 0 }}>
            {feedbacks.map((item, idx) => (
              <React.Fragment key={item.id}>
                <ListItem
                  className="animate-fade-in-up"
                  sx={{
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    py: 2,
                    px: 2,
                    animationDelay: `${idx * 50}ms`,
                    animationFillMode: 'backwards',
                  }}
                >
                  {/* 頭部資訊、狀態 */}
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', mb: 1 }}>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <Chip label={item.type} size="small" color={getTypeColor(item.type) as any} />
                      <Typography variant="caption" color="text.secondary">
                        {formatDistanceToNow(new Date(item.created_at), { addSuffix: true, locale: dateFnsLocale })}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Chip label={item.status} size="small" variant="outlined" color={getStatusColor(item.status) as any} />
                      {item.status === '處理中' && (
                        <Tooltip title={t('my_feedbacks.delete_tooltip')}>
                          <IconButton
                            size="small"
                            onClick={() => setDeleteDialog(item.id)}
                            sx={{ color: 'text.secondary', '&:hover': { color: 'error.main', bgcolor: 'error.lighter' } }}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </Box>

                  {/* 內容與圖片 */}
                  <Box sx={{ display: 'flex', width: '100%', gap: 1.5, mt: 0.5 }}>
                    {item.discord_image_url && (
                      <Box
                        component="img"
                        src={item.discord_image_url}
                        alt="截圖"
                        onClick={() => setSelectedImage(item.discord_image_url)}
                        sx={{
                          width: 60,
                          height: 60,
                          objectFit: 'cover',
                          borderRadius: 2,
                          cursor: 'pointer',
                          flexShrink: 0,
                          border: 1,
                          borderColor: 'divider'
                        }}
                      />
                    )}
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'text.primary' }}>
                      {item.content}
                    </Typography>
                  </Box>

                  {/* 管理員回覆 */}
                  {item.admin_reply && (
                    <Box
                      sx={{
                        mt: 1.5,
                        p: 1.5,
                        bgcolor: 'action.hover',
                        borderRadius: 2,
                        width: '100%',
                        borderLeft: '4px solid',
                        borderColor: 'primary.main'
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                        <ReplyIcon fontSize="small" color="primary" sx={{ transform: 'scaleX(-1)' }} />
                        <Typography variant="caption" fontWeight={700} color="primary.main">
                          {t('my_feedbacks.reply')}
                        </Typography>
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
                        {item.admin_reply}
                      </Typography>
                    </Box>
                  )}
                </ListItem>
                {idx < feedbacks.length - 1 && <Divider variant="inset" />}
              </React.Fragment>
            ))}
          </List>
        )}
      </Paper>

      {/* 看大圖的 Dialog */}
      <Dialog
        open={!!selectedImage}
        onClose={() => setSelectedImage(null)}
        maxWidth="lg"
      >
        <Box sx={{ position: 'relative' }}>
          <IconButton
            onClick={() => setSelectedImage(null)}
            sx={{ position: 'absolute', top: 8, right: 8, bgcolor: 'rgba(0,0,0,0.5)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,0.7)' } }}
          >
            <CloseIcon />
          </IconButton>
          {selectedImage && (
            <Box
              component="img"
              src={selectedImage}
              alt="全螢幕截圖"
              sx={{ width: '100%', maxHeight: '90vh', objectFit: 'contain', display: 'block' }}
            />
          )}
        </Box>
      </Dialog>

      {/* 刪除確認 Dialog */}
      <Dialog open={!!deleteDialog} onClose={() => setDeleteDialog(null)}>
        <DialogTitle>{t('my_feedbacks.delete_confirm_title')}</DialogTitle>
        <DialogContent>
          <Typography>{t('my_feedbacks.delete_confirm_text')}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialog(null)} color="inherit">{t('common.cancel')}</Button>
          <Button onClick={handleDelete} color="error" variant="contained">{t('profile.delete')}</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.msg}
        </Alert>
      </Snackbar>
    </>
  );
}
