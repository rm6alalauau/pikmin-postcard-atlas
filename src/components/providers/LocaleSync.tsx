'use client';

import { useEffect } from 'react';
import { useLocale } from '@/components/providers/LocaleProvider';
import type { Locale } from '@/lib/i18n';

/**
 * 同步 URL 的 locale 到 LocaleProvider 和 <html lang>
 * 放在 [locale]/layout.tsx 中使用
 */
export default function LocaleSync({ locale }: { locale: Locale }) {
  const { locale: currentLocale, setLocale } = useLocale();

  useEffect(() => {
    // Update <html lang> attribute
    document.documentElement.lang = locale;

    // Sync to LocaleProvider (without triggering navigation)
    if (currentLocale !== locale) {
      // Directly update localStorage without navigation (since we're already on the right URL)
      localStorage.setItem('pikmin-locale', locale);
    }
  }, [locale, currentLocale]);

  return null;
}
