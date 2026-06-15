'use client';

import React, { useState } from 'react';
import { Fab, Tooltip } from '@mui/material';
import AddLocationAltIcon from '@mui/icons-material/AddLocationAlt';
import { useLocale } from '@/components/providers/LocaleProvider';
import dynamic from 'next/dynamic';

const ContributeModal = dynamic(() => import('./ContributeModal'), {
  ssr: false,
});

export default function ContributeButton() {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Tooltip title={t('contribute.title')} placement="left">
        <Fab
          color="primary"
          aria-label="contribute"
          onClick={() => setOpen(true)}
          sx={{
            position: 'fixed',
            bottom: { xs: 80, sm: 24 }, // 在手機版要避開 bottom nav
            right: 16,
            zIndex: 1000,
            bgcolor: '#4A7C59',
            '&:hover': { bgcolor: '#336B42' },
            boxShadow: '0 4px 12px rgba(74, 124, 89, 0.4)',
          }}
        >
          <AddLocationAltIcon />
        </Fab>
      </Tooltip>

      <ContributeModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
