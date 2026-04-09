'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { detectLocaleFromBrowser } from '@/lib/i18n/detectLocale';

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    const locale = detectLocaleFromBrowser();
    router.replace(`/${locale}/radar`);
  }, [router]);
  return null;
}
