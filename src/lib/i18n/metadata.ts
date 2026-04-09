// Server-side SEO metadata per locale (used in generateMetadata)
import type { Locale } from '@/lib/i18n';

export interface PageMeta {
  title: string;
  description: string;
}

// 各語系的網站層級 metadata
const SITE_META: Record<Locale, PageMeta> = {
  'zh-TW': {
    title: 'Pikmin 明信片圖鑑 | Postcard Atlas',
    description: '探索全球的 Pikmin Bloom 明信片地標，點亮你的收藏圖鑑，與玩家社群一起發現新景點！',
  },
  ja: {
    title: 'Pikmin ポストカード図鑑 | Postcard Atlas',
    description: 'Pikmin Bloom のポストカードスポットを世界中で探索！コレクション図鑑を完成させよう！',
  },
  en: {
    title: 'Pikmin Postcard Atlas',
    description: 'Explore Pikmin Bloom postcard landmarks worldwide. Complete your collection and discover new spots with the community!',
  },
};

// 各頁面的標題（會附加網站名作為後綴）
const PAGE_TITLES: Record<string, Record<Locale, string>> = {
  radar: {
    'zh-TW': '周邊雷達',
    ja: '周辺レーダー',
    en: 'Nearby Radar',
  },
  explore: {
    'zh-TW': '探索畫廊',
    ja: '探索ギャラリー',
    en: 'Explore Gallery',
  },
  profile: {
    'zh-TW': '我的背包',
    ja: 'マイバッグ',
    en: 'My Bag',
  },
};

const SITE_NAME: Record<Locale, string> = {
  'zh-TW': 'Pikmin 明信片圖鑑',
  ja: 'Pikmin ポストカード図鑑',
  en: 'Pikmin Postcard Atlas',
};

export const SUPPORTED_LOCALES: Locale[] = ['zh-TW', 'ja', 'en'];

export function getSiteMeta(locale: Locale): PageMeta {
  return SITE_META[locale] ?? SITE_META['zh-TW'];
}

export function getPageTitle(locale: Locale, page?: string): string {
  if (!page || !PAGE_TITLES[page]) {
    return SITE_META[locale]?.title ?? SITE_META['zh-TW'].title;
  }
  // 只回傳頁面名稱，siteName 由 layout 的 title.template 附加
  return PAGE_TITLES[page][locale] ?? PAGE_TITLES[page]['zh-TW'];
}

export function getPageDescription(locale: Locale): string {
  return SITE_META[locale]?.description ?? SITE_META['zh-TW'].description;
}

/**
 * 產生 hreflang alternates 給 generateMetadata 使用
 */
export function getAlternates(path: string) {
  const base = 'https://pikmin-atlas.com';
  return {
    canonical: `${base}/zh-TW${path}`,
    languages: {
      'zh-TW': `${base}/zh-TW${path}`,
      'ja': `${base}/ja${path}`,
      'en': `${base}/en${path}`,
      'x-default': `${base}/zh-TW${path}`,
    },
  };
}
