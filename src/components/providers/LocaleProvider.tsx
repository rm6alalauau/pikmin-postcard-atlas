'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { type Locale, type TranslationKeys, getTranslation, detectBrowserLocale } from '@/lib/i18n';

interface LocaleContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKeys, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextType>({
  locale: 'zh-TW',
  setLocale: () => {},
  t: (key) => key,
});

export const useLocale = () => useContext(LocaleContext);

const STORAGE_KEY = 'pikmin-locale';
const VALID_LOCALES: Locale[] = ['zh-TW', 'ja', 'en'];

/**
 * 從 URL pathname 中提取 locale (e.g. /ja/explore → 'ja')
 */
function extractLocaleFromPath(pathname: string): Locale | null {
  const segments = pathname.split('/');
  if (segments.length >= 2 && VALID_LOCALES.includes(segments[1] as Locale)) {
    return segments[1] as Locale;
  }
  return null;
}

export default function LocaleProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  // 初始化：優先從 URL 提取語系
  const [locale, setLocaleState] = useState<Locale>(() => {
    return extractLocaleFromPath(pathname) || 'zh-TW';
  });

  // 當 pathname 改變時（例如用戶透過瀏覽器前進/後退），同步 locale
  useEffect(() => {
    const urlLocale = extractLocaleFromPath(pathname);
    if (urlLocale && urlLocale !== locale) {
      setLocaleState(urlLocale);
      localStorage.setItem(STORAGE_KEY, urlLocale);
    }
  }, [pathname, locale]);

  // 首次掛載時，如果 URL 沒有 locale（舊版路由），從 storage/browser 偵測
  useEffect(() => {
    const urlLocale = extractLocaleFromPath(pathname);
    if (!urlLocale) {
      const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
      if (saved && VALID_LOCALES.includes(saved)) {
        setLocaleState(saved);
      } else {
        setLocaleState(detectBrowserLocale());
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * 切換語系：更新 state、localStorage，並導航到對應 URL
   */
  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem(STORAGE_KEY, newLocale);

    // 如果 URL 有 locale 前綴，替換為新語系
    const segments = pathname.split('/');
    if (segments.length >= 2 && VALID_LOCALES.includes(segments[1] as Locale)) {
      segments[1] = newLocale;
      router.push(segments.join('/'));
    }
  }, [pathname, router]);

  const t = useCallback((key: TranslationKeys, params?: Record<string, string | number>) => {
    return getTranslation(locale, key, params);
  }, [locale]);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LocaleContext.Provider>
  );
}
