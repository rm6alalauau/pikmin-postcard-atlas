import zhTW, { type TranslationKeys } from './locales/zh-TW';
import ja from './locales/ja';
import en from './locales/en';
import ko from './locales/ko';

export type Locale = 'zh-TW' | 'ja' | 'en' | 'ko';

export const LOCALES: { code: Locale; label: string; flag: string }[] = [
  { code: 'zh-TW', label: '繁體中文', flag: '🇹🇼' },
  { code: 'ja', label: '日本語', flag: '🇯🇵' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'ko', label: '한국어', flag: '🇰🇷' },
];

const translations: Record<Locale, Record<string, string>> = {
  'zh-TW': zhTW,
  'ja': ja,
  'en': en,
  'ko': ko,
};

/**
 * 取得翻譯字串，支援 {key} 模板變數替換
 */
export function getTranslation(locale: Locale, key: TranslationKeys, params?: Record<string, string | number>): string {
  let text = translations[locale]?.[key] ?? translations['zh-TW'][key] ?? key;
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      text = text.replace(`{${k}}`, String(v));
    });
  }
  return text;
}

/**
 * 偵測瀏覽器語言並對應到支援的 locale
 */
export function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return 'zh-TW';
  const lang = navigator.language || '';
  if (lang.startsWith('ja')) return 'ja';
  if (lang.startsWith('en')) return 'en';
  if (lang.startsWith('ko')) return 'ko';
  return 'zh-TW';
}

export type { TranslationKeys };
