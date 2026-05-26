import { MetadataRoute } from 'next';

export const dynamic = 'force-static';

const BASE_URL = 'https://pikmin-atlas.com';
const LOCALES = ['zh-TW', 'ja', 'en', 'ko'] as const;
const PAGES = ['', '/radar', '/explore', '/profile'];

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];

  for (const page of PAGES) {
    for (const locale of LOCALES) {
      entries.push({
        url: `${BASE_URL}/${locale}${page}`,
        lastModified: new Date(),
        changeFrequency: page === '/explore' ? 'hourly' : page === '' ? 'daily' : 'monthly',
        priority: page === '' ? 1.0 : page === '/explore' ? 0.8 : page === '/radar' ? 0.5 : 0.3,
        alternates: {
          languages: {
            'zh-TW': `${BASE_URL}/zh-TW${page}`,
            'ja': `${BASE_URL}/ja${page}`,
            'en': `${BASE_URL}/en${page}`,
            'ko': `${BASE_URL}/ko${page}`,
          },
        },
      });
    }
  }

  return entries;
}
